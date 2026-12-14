const { isPlainObject, unset } = require('lodash');
const config = require('./config');
const { ToolInputError } = require('./tools');

exports.secretPaths = () => Object.values(config.collections)
  .flatMap(col => Object.entries(col.fields || {}).filter(([, def]) => def.secret).map(([name]) => name));

const isSecretName = (text, paths) => {
  const bare = text.replace(/^\$+/, '');

  return paths.some(name => bare === name || bare.endsWith(`.${name}`) || bare.startsWith(`${name}.`));
};

const refuse = name => new ToolInputError(
  `Le champ ${name} est secret : seul le test d'existence ({"$exists": true}) est possible.`
);

exports.assertNoSecretReference = (node, paths) => {
  if (Array.isArray(node)) {
    node.forEach(item => exports.assertNoSecretReference(item, paths));
  } else if (node && typeof node === 'object') {
    for (const [key, value] of Object.entries(node)) {
      const onlyExists = value && typeof value === 'object' && Object.keys(value).join() === '$exists';
      if (isSecretName(key, paths) && !onlyExists) throw refuse(key);
      exports.assertNoSecretReference(value, paths);
    }
  } else if (typeof node === 'string' && isSecretName(node, paths)) {
    throw refuse(node);
  }
};

exports.removeSecrets = (node, paths) => {
  if (Array.isArray(node)) {
    node.forEach(item => exports.removeSecrets(item, paths));
  } else if (isPlainObject(node)) {
    paths.forEach(path => unset(node, path));
    Object.values(node).forEach(value => exports.removeSecrets(value, paths));
  }

  return node;
};
