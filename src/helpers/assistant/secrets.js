const { isPlainObject, unset } = require('lodash');
const config = require('./config');
const { ToolInputError } = require('./tools');

exports.secretPaths = () => Object.values(config.collections)
  .flatMap(col => Object.entries(col.fields || {}).filter(([, def]) => def.secret).map(([name]) => name));

const isSecretName = (text, paths) => {
  const bare = text.replace(/^\$+/, '');

  return paths.some(name => bare === name || bare.endsWith(`.${name}`) || bare.startsWith(`${name}.`));
};

const parentsOf = paths => paths.flatMap((path) => {
  const parts = path.split('.');

  return parts.slice(0, -1).map((part, index) => parts.slice(0, index + 1).join('.'));
});

const isSecretParent = (text, paths) => {
  const bare = text.replace(/^\$+/, '');

  return parentsOf(paths).some(parent => bare === parent || bare.endsWith(`.${parent}`));
};

const isWholeDocument = text => /^\$\$(ROOT|CURRENT)(\.|$)/.test(text);

const refuse = name => new ToolInputError(
  `Le champ ${name} est secret : seul le test d'existence ({"$exists": true}) est possible.`
);

const refuseWhole = name => new ToolInputError(
  `${name} contient des champs secrets : sélectionne les champs voulus un par un.`
);

exports.assertNoSecretReference = (node, paths) => {
  if (Array.isArray(node)) {
    node.forEach(item => exports.assertNoSecretReference(item, paths));
  } else if (node && typeof node === 'object') {
    for (const [key, value] of Object.entries(node)) {
      const onlyExists = value && typeof value === 'object' && Object.keys(value).join() === '$exists';
      if (isSecretName(key, paths) && !onlyExists) throw refuse(key);
      if (isSecretParent(key, paths)) throw refuseWhole(key);
      exports.assertNoSecretReference(value, paths);
    }
  } else if (typeof node === 'string') {
    if (isSecretName(node, paths)) throw refuse(node);
    if (isSecretParent(node, paths) || isWholeDocument(node)) throw refuseWhole(node);
  }
};

exports.removeSecrets = (node, paths) => {
  const names = new Set(paths.map(path => path.split('.').pop()));

  const strip = (value) => {
    if (Array.isArray(value)) {
      value.forEach(strip);
    } else if (isPlainObject(value)) {
      Object.keys(value).forEach((key) => {
        if (names.has(key)) unset(value, [key]);
        else strip(value[key]);
      });
    }

    return value;
  };

  return strip(node);
};
