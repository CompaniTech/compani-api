const Boom = require('@hapi/boom');
const { containsPersonalData } = require('../../helpers/assistant/masking');
const Parameters = require('../../helpers/assistant/parameters');
const Pipeline = require('../../helpers/assistant/pipeline');

exports.authorizeQuerySave = (req) => {
  const { title, question, collection, pipeline, scope, params = [] } = req.payload;

  if (containsPersonalData([title, question, pipeline, scope])) {
    throw Boom.badRequest('Requête refusée : elle contient une donnée personnelle (email, IBAN ou téléphone).');
  }

  try {
    Pipeline.preparePipeline(collection, pipeline, Pipeline.idsIn(question));
  } catch (e) {
    throw Pipeline.isPipelineError(e) ? Boom.badRequest(e.message) : e;
  }

  return Parameters.select(pipeline, params);
};
