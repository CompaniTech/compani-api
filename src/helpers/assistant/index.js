const Boom = require('@hapi/boom');
const llm = require('./llm');
const { askWithAgent } = require('./agent');
const { getAssistantDb } = require('./connection');

exports.ask = async (question) => {
  const response = await askWithAgent({ question, deps: { llm, db: await getAssistantDb() } });

  if (!response.ok) throw Boom.badRequest(response.error);

  const { spec, result } = response;
  return { spec, result };
};
