const Boom = require('@hapi/boom');
const { containsPersonalData } = require('../../helpers/assistant/masking');
const Parameters = require('../../helpers/assistant/parameters');
const Pipeline = require('../../helpers/assistant/pipeline');
const AssistantQuery = require('../../models/AssistantQuery');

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

exports.authorizeQueryRun = async (req) => {
  const found = await AssistantQuery.findOne({ _id: req.params._id }).lean();
  if (!found) throw Boom.notFound('Requête enregistrée introuvable.');

  const query = { ...found, params: found.params || [] };

  const values = req.payload?.values;
  const unknown = Object.keys(values || {}).find(label => !query.params.some(param => param.label === label));
  if (unknown) throw Boom.badRequest(`Paramètre inconnu : ${unknown}.`);

  const pipeline = Parameters.apply(JSON.parse(query.pipeline), query.params, values);

  return { query, pipeline };
};
