/* eslint-disable max-len */

const { isPlainObject } = require('lodash');
const { MongoError, ObjectId } = require('mongodb');
const { isObjectIdOrHexString } = require('mongoose');
const config = require('./config');
const { CompaniDate } = require('../dates/companiDates');
const { containsPattern } = require('./contains');
const { decryptValue } = require('./decryption');
const { restrictFields } = require('./fieldsProjection');
const { monthBounds } = require('./month');
const { assertReadOnlyPipeline } = require('./pipelineGuard');
const { assertNoSecretReference, removeSecrets, secretPaths } = require('./secrets');
const { ToolInputError } = require('./tools');

const MAX_STAGES = 40;
const MAX_ROWS = 5000;
const MAX_TIME_MS = 15000;
const COUNT_CAP = 10000;
const MAX_SAMPLE_DEPTH = 2;
const MONTH_FORMAT = /^\d{4}-(0[1-9]|1[0-2])$/;

const isHexId = value => typeof value === 'string' && isObjectIdOrHexString(value);

const convertExtensions = (node, allowedIds) => {
  if (Array.isArray(node)) return node.map(item => convertExtensions(item, allowedIds));
  if (isHexId(node)) {
    throw new ToolInputError('Identifiant écrit comme une chaîne : écris {"$oid": "<24 caractères>"}.');
  }
  if (node === null || typeof node !== 'object') return node;

  const keys = Object.keys(node);
  if (keys.includes('$regex') || keys.includes('$options')) {
    throw new ToolInputError('$regex est interdit : utilise {"$contains": "mots"} (insensible à la casse et aux accents).');
  }
  if (keys.length === 1) {
    const [key] = keys;
    const value = node[key];
    if (key === '$date') {
      try {
        return CompaniDate(value).toDate();
      } catch {
        throw new ToolInputError(`Date invalide : ${value}`);
      }
    }
    if (key === '$oid') {
      if (!isHexId(value)) throw new ToolInputError(`Identifiant invalide : ${value}`);
      if (!allowedIds.has(value.toLowerCase())) {
        throw new ToolInputError('Identifiant absent de la demande : n\'invente jamais d\'identifiant. Cherche par nom.');
      }

      return new ObjectId(value);
    }
    if (key === '$contains') return { $regex: containsPattern(String(value)), $options: 'i' };
    if (key === '$month' && typeof value === 'string' && !value.startsWith('$')) {
      if (!MONTH_FORMAT.test(value)) throw new ToolInputError(`Mois invalide : ${value} (attendu AAAA-MM).`);
      const { start, end } = monthBounds(value);

      return { $gte: start, $lt: end };
    }
  }

  return Object.fromEntries(keys.map(key => [key, convertExtensions(node[key], allowedIds)]));
};

exports.idsIn = text => new Set(text.split(/\W+/).filter(isHexId).map(id => id.toLowerCase()));

exports.isPipelineError = e => e instanceof ToolInputError || e instanceof MongoError;

const preview = (value, max) => String(JSON.stringify(value)).slice(0, max);

exports.preparePipeline = (collection, pipeline, allowedIds) => {
  if (!config.collections[collection]) throw new ToolInputError(`Collection hors liste : ${collection}`);

  if (!Array.isArray(pipeline) || !pipeline.length) {
    throw new ToolInputError(
      'pipeline doit être un tableau JSON non vide d\'étapes, par exemple [{"$match": {...}}, {"$lookup": {...}}]. '
      + `Reçu : ${preview(pipeline, 120)}`
    );
  }
  if (pipeline.length > MAX_STAGES) throw new ToolInputError(`Pipeline trop long (${MAX_STAGES} étapes maximum).`);
  pipeline.forEach((stage, index) => {
    if (!stage || typeof stage !== 'object' || Object.keys(stage).length !== 1) {
      throw new ToolInputError(
        `Étape ${index + 1} invalide : chaque étape est un objet à UNE seule clé ($match, $lookup...). `
        + `Reçu : ${preview(stage, 160)}`
      );
    }
  });

  assertNoSecretReference(pipeline, secretPaths());
  const converted = convertExtensions(pipeline, allowedIds);
  assertReadOnlyPipeline(converted, Object.keys(config.collections));

  return converted;
};

const fieldNames = (node, prefix = '', depth = 0, names = new Set()) => {
  for (const [key, value] of Object.entries(node || {})) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (Array.isArray(value)) {
      names.add(`${path}[]`);
      if (isPlainObject(value[0]) && depth < MAX_SAMPLE_DEPTH) fieldNames(value[0], `${path}[]`, depth + 1, names);
    } else if (isPlainObject(value) && depth < MAX_SAMPLE_DEPTH) {
      fieldNames(value, path, depth + 1, names);
    } else {
      names.add(path);
    }
  }

  return names;
};

const COUNTED_STAGES = new Set(['$match', '$unwind', '$group', '$count', '$limit', '$skip', '$facet', '$sortByCount']);
const MAX_PARALLEL_QUERIES = 4;

const runWithLimit = async (tasks, limit) => {
  const results = new Array(tasks.length);
  let next = 0;
  let failed = false;
  const worker = async () => {
    while (!failed && next < tasks.length) {
      const index = next;
      next += 1;
      try {
        results[index] = { value: await tasks[index]() };
      } catch (error) {
        results[index] = { error };
        failed = true;
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, tasks.length) }, worker));

  return results;
};

exports.testPipeline = async (db, collection, rawPipeline, allowedIds) => {
  const pipeline = exports.preparePipeline(collection, rawPipeline, allowedIds);
  const target = db.collection(collection);

  const countedStages = pipeline
    .map((stage, index) => ({ stage: index + 1, operator: Object.keys(stage)[0] }))
    .filter(({ stage, operator }) => COUNTED_STAGES.has(operator) || stage === pipeline.length);
  const countTasks = countedStages.map(({ stage }) => async () => {
    const rows = await target
      .aggregate([...restrictFields(collection, pipeline.slice(0, stage)), { $limit: COUNT_CAP }, { $count: 'n' }], { maxTimeMS: MAX_TIME_MS })
      .toArray();

    return rows[0] ? rows[0].n : 0;
  });
  const sampleTask = () => target.aggregate([...restrictFields(collection, pipeline), { $limit: 5 }], { maxTimeMS: MAX_TIME_MS }).toArray();

  const results = await runWithLimit([...countTasks, sampleTask], MAX_PARALLEL_QUERIES);

  const failure = results.find(result => result && result.error);
  if (failure) throw failure.error;

  const stageCounts = countedStages.map((counted, index) => ({ ...counted, rows: results[index].value }));
  const names = new Set();
  results[countedStages.length].value.forEach(doc => fieldNames(doc, '', 0, names));

  return { rowCount: stageCounts[stageCounts.length - 1].rows, stageCounts, outputFields: [...names].sort() };
};

const decryptValues = (node) => {
  if (Array.isArray(node)) return node.map(decryptValues);
  if (isPlainObject(node)) return Object.fromEntries(Object.entries(node).map(([key, value]) => [key, decryptValues(value)]));
  if (typeof node !== 'string') return node;

  const plain = decryptValue(node, 'text');
  if (plain === node || typeof plain !== 'string') return plain;
  if (/^["{[]/.test(plain)) {
    try { return JSON.parse(plain); } catch { return plain; }
  }

  return plain;
};

exports.runPipeline = async (db, collection, rawPipeline, allowedIds) => {
  const pipeline = exports.preparePipeline(collection, rawPipeline, allowedIds);
  const docs = await db.collection(collection)
    .aggregate([...restrictFields(collection, pipeline), { $limit: MAX_ROWS + 1 }], { maxTimeMS: MAX_TIME_MS })
    .toArray();
  const paths = secretPaths();

  return {
    documents: docs.slice(0, MAX_ROWS).map(doc => decryptValues(removeSecrets(doc, paths))),
    truncated: docs.length > MAX_ROWS,
  };
};

exports.MAX_ROWS = MAX_ROWS;
