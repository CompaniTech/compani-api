const { ToolInputError } = require('./tools');

class PipelineGuardError extends ToolInputError {}

const ALLOWED_STAGES = new Set([
  '$match', '$lookup', '$unwind', '$project', '$group', '$replaceRoot', '$count', '$sort', '$limit',
  '$addFields', '$set', '$unset', '$skip', '$sortByCount', '$facet',
]);
const LOOKUP_KEYS = new Set(['from', 'localField', 'foreignField', 'as', 'let', 'pipeline']);
const FORBIDDEN_KEYS = new Set([
  '$where', '$function', '$accumulator', '$out', '$merge', '$unionWith', '$graphLookup', '$jsonSchema',
  '$arrayToObject', '$setField',
]);

const assertNoForbiddenKeys = (node) => {
  if (Array.isArray(node)) {
    node.forEach(assertNoForbiddenKeys);
  } else if (node !== null && typeof node === 'object') {
    for (const [key, value] of Object.entries(node)) {
      if (FORBIDDEN_KEYS.has(key)) throw new PipelineGuardError(`Opérateur interdit : ${key}`);
      assertNoForbiddenKeys(value);
    }
  }
};

const assertReadOnlyPipeline = (pipeline, allowedCollections) => {
  if (!Array.isArray(pipeline)) throw new PipelineGuardError('Un pipeline est un tableau d\'étapes.');

  for (const stage of pipeline) {
    const stageNames = Object.keys(stage);
    if (stageNames.length !== 1 || !ALLOWED_STAGES.has(stageNames[0])) {
      throw new PipelineGuardError(`Étape de pipeline interdite : ${stageNames.join(', ')}`);
    }

    if (stageNames[0] === '$lookup') {
      const lookup = stage.$lookup;
      if (!Object.keys(lookup).every(key => LOOKUP_KEYS.has(key))) {
        throw new PipelineGuardError(`$lookup : seules les clés ${[...LOOKUP_KEYS].join(', ')} sont autorisées.`);
      }
      if (!allowedCollections.includes(lookup.from)) {
        throw new PipelineGuardError(`$lookup vers une collection hors liste blanche : ${lookup.from}`);
      }
      if (lookup.pipeline) assertReadOnlyPipeline(lookup.pipeline, allowedCollections);
    }

    if (stageNames[0] === '$facet') {
      for (const subPipeline of Object.values(stage.$facet)) assertReadOnlyPipeline(subPipeline, allowedCollections);
    }

    assertNoForbiddenKeys(stage);
  }
};

module.exports = { PipelineGuardError, assertReadOnlyPipeline };
