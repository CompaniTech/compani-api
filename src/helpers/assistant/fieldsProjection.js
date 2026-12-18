const { mapValues } = require('lodash');
const config = require('./config');

const arrayPaths = (arrays = {}, prefix = '') => Object.entries(arrays).flatMap(([name, definition]) => {
  const path = `${prefix}${name}`;

  return [
    ...Object.keys(definition.fields || {}).map(field => `${path}.${field}`),
    ...arrayPaths(definition.arrays, `${path}.`),
  ];
});

const projectionFor = (collection) => {
  const { fields, arrays } = config.collections[collection];

  return Object.fromEntries([...Object.keys(fields), ...arrayPaths(arrays)].map(path => [path, 1]));
};

const restrictLookups = pipeline => pipeline.map((stage) => {
  if (stage.$lookup) {
    const { from, pipeline: subPipeline = [] } = stage.$lookup;

    return {
      $lookup: { ...stage.$lookup, pipeline: [{ $project: projectionFor(from) }, ...restrictLookups(subPipeline)] },
    };
  }
  if (stage.$facet) return { $facet: mapValues(stage.$facet, restrictLookups) };

  return stage;
});

exports.restrictFields = (collection, pipeline) => [
  { $project: projectionFor(collection) },
  ...restrictLookups(pipeline),
];
