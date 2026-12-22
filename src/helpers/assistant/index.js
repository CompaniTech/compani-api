const Boom = require('@hapi/boom');
const llm = require('./llm');
const { askWithAgent } = require('./agent');
const RunningTasks = require('./runningTasks');
const { getAssistantDb } = require('./connection');

const answer = async (question) => {
  const response = await askWithAgent({ question, deps: { llm, db: await getAssistantDb() } });

  if (!response.ok) throw Boom.badRequest(response.error);

  const { spec, result } = response;
  return { spec, result };
};

exports.ask = (question, credentials) => RunningTasks.start(credentials, () => answer(question));

exports.getAnswer = (taskId, credentials) => RunningTasks.get(taskId, credentials);
