const Boom = require('@hapi/boom');
const cloneDeep = require('lodash/cloneDeep');
const get = require('lodash/get');
const isPlainObject = require('lodash/isPlainObject');
const set = require('lodash/set');
const { CompaniDate } = require('../dates/companiDates');
const { MONTH_FORMAT } = require('./month');

const MAX_TEXT_LENGTH = 200;
const KINDS = { $month: 'month', $date: 'date', $contains: 'text' };

const isParameterValue = (kind, value) => typeof value === 'string' &&
  !!value &&
  (kind !== 'month' || MONTH_FORMAT.test(value));

const findValues = (node, path = []) => {
  if (Array.isArray(node)) return node.flatMap((item, index) => findValues(item, [...path, String(index)]));
  if (!isPlainObject(node)) return [];

  const keys = Object.keys(node);
  const kind = KINDS[keys[0]];
  if (keys.length === 1 && kind && isParameterValue(kind, node[keys[0]])) {
    return [{ kind, value: node[keys[0]], path: [...path, keys[0]] }];
  }

  return keys.flatMap(key => findValues(node[key], [...path, key]));
};

const findCandidates = (pipeline) => {
  const candidates = [];
  for (const { kind, value, path } of findValues(pipeline)) {
    const candidate = candidates.find(c => c.kind === kind && c.value === value);
    if (candidate) candidate.paths.push(path);
    else candidates.push({ kind, value, paths: [path] });
  }

  return candidates;
};

exports.detect = pipeline => findCandidates(pipeline).map(({ kind, value }) => ({ kind, value }));

exports.select = (pipeline, chosen) => {
  const candidates = findCandidates(pipeline);

  if (new Set(chosen.map(param => param.label.toLowerCase())).size !== chosen.length) {
    throw Boom.badRequest('Deux paramètres ne peuvent pas avoir le même nom.');
  }
  if (new Set(chosen.map(({ kind, value }) => `${kind}|${value}`)).size !== chosen.length) {
    throw Boom.badRequest('Une même valeur ne peut être choisie qu\'une fois.');
  }

  return chosen.map(({ kind, value, label }) => {
    const candidate = candidates.find(c => c.kind === kind && c.value === value);
    if (!candidate) throw Boom.badRequest(`Paramètre introuvable dans la requête : ${label}.`);

    return { label, kind, paths: candidate.paths };
  });
};

exports.withDefaults = (params, pipeline) => params
  .map(({ label, kind, paths }) => ({ label, kind, defaultValue: get(pipeline, paths[0]) }));

const isValidValue = (kind, value) => {
  if (typeof value !== 'string' || !value.trim()) return false;
  if (kind === 'month') return MONTH_FORMAT.test(value);
  if (kind === 'date') {
    try {
      CompaniDate(value);
    } catch {
      return false;
    }

    return true;
  }

  return value.length <= MAX_TEXT_LENGTH;
};

exports.apply = (pipeline, params, values = {}) => {
  const labels = Object.keys(values);
  const applied = cloneDeep(pipeline);
  for (const { label, kind, paths } of params) {
    if (!labels.includes(label)) continue;
    if (!isValidValue(kind, values[label])) throw Boom.badRequest(`Valeur invalide pour le paramètre : ${label}.`);
    paths.forEach(path => set(applied, path, values[label]));
  }

  return applied;
};
