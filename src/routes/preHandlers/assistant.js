const Boom = require('@hapi/boom');
const { containsPersonalData } = require('../../helpers/assistant/masking');
const Parameters = require('../../helpers/assistant/parameters');
const Pipeline = require('../../helpers/assistant/pipeline');
const AssistantQuery = require('../../models/AssistantQuery');
const translate = require('../../helpers/translate');

const { language } = translate;

exports.authorizeQuerySave = async (req) => {
  const { title, question, collection, pipeline, scope, params = [] } = req.payload;

  const titleAlreadyExists = await AssistantQuery
    .countDocuments({ title }, { limit: 1 })
    .collation({ locale: 'fr', strength: 1 });
  if (titleAlreadyExists) throw Boom.conflict(translate[language].assistantQueryTitleExists);

  if (containsPersonalData([title, question, pipeline, scope])) {
    throw Boom.badRequest(translate[language].assistantQueryContainsPersonalData);
  }

  try {
    Pipeline.preparePipeline(collection, pipeline, Pipeline.idsIn(question));
  } catch (e) {
    throw Pipeline.isPipelineError(e) ? Boom.badRequest(e.message) : e;
  }

  return Parameters.select(pipeline, params);
};

exports.authorizeQueryRun = async (req) => {
  const dbQuery = await AssistantQuery.findOne({ _id: req.params._id }).lean();
  if (!dbQuery) throw Boom.notFound(translate[language].assistantQueryNotFound);

  const query = { ...dbQuery, params: dbQuery.params || [] };

  const values = req.payload?.values;
  const unknown = Object.keys(values || {}).find(label => !query.params.some(param => param.label === label));
  if (unknown) throw Boom.badRequest(translate[language].assistantQueryUnknownParam.replace('{PARAM}', unknown));

  const pipeline = Parameters.apply(JSON.parse(query.pipeline), query.params, values);

  return { query, pipeline };
};
