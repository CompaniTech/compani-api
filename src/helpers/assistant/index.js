const Boom = require('@hapi/boom');
const AssistantQuery = require('../../models/AssistantQuery');
const llm = require('./llm');
const { askWithAgent } = require('./agent');
const Connection = require('./connection');
const Parameters = require('./parameters');
const RunningTasks = require('./runningTasks');

const answer = async (question) => {
  const response = await askWithAgent({ question, deps: { llm, db: await Connection.getAssistantDb() } });

  if (!response.ok) throw Boom.badRequest(response.error);

  const { spec, result } = response;
  const parameterCandidates = Parameters.detect(spec.pipeline);

  return { spec, result, parameterCandidates };
};

exports.ask = (question, credentials) => RunningTasks.start(credentials, () => answer(question));

exports.getAnswer = (taskId, credentials) => RunningTasks.get(taskId, credentials);

exports.saveQuery = async (payload, params, credentials) => {
  const { title, question, collection, pipeline, scope } = payload;

  await AssistantQuery.create({
    title,
    question,
    startCollection: collection,
    pipeline: JSON.stringify(pipeline),
    scope,
    params,
    createdBy: credentials._id,
  });
};
