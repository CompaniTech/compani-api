const Boom = require('@hapi/boom');
const isPlainObject = require('lodash/isPlainObject');
const { MONTH_FORMAT } = require('./month');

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
