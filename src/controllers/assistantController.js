const Boom = require('@hapi/boom');
const translate = require('../helpers/translate');
const AssistantHelper = require('../helpers/assistant');

const { language } = translate;

const ask = async (req, h) => {
  try {
    const taskId = AssistantHelper.ask(req.payload.question, req.auth.credentials);

    return h.response({ message: translate[language].assistantQueryStarted, data: { taskId } }).code(202);
  } catch (e) {
    req.log('error', e);
    return Boom.isBoom(e) ? e : Boom.badImplementation(e);
  }
};

const getAnswer = async (req) => {
  try {
    const data = AssistantHelper.getAnswer(req.params.taskId, req.auth.credentials);

    return { message: translate[language].assistantAnswerFound, data };
  } catch (e) {
    req.log('error', e);
    return Boom.isBoom(e) ? e : Boom.badImplementation(e);
  }
};

const saveQuery = async (req) => {
  try {
    await AssistantHelper.saveQuery(req.payload, req.pre.params, req.auth.credentials);

    return { message: translate[language].assistantQuerySaved };
  } catch (e) {
    req.log('error', e);
    return Boom.isBoom(e) ? e : Boom.badImplementation(e);
  }
};

const listQueries = async (req) => {
  try {
    const queries = await AssistantHelper.listQueries();

    return { message: translate[language].assistantQueriesFound, data: { queries } };
  } catch (e) {
    req.log('error', e);
    return Boom.isBoom(e) ? e : Boom.badImplementation(e);
  }
};

const runQuery = async (req) => {
  try {
    const data = await AssistantHelper.runQuery(req.pre.run);

    return { message: translate[language].assistantQueryReceived, data };
  } catch (e) {
    req.log('error', e);
    return Boom.isBoom(e) ? e : Boom.badImplementation(e);
  }
};

const removeQuery = async (req) => {
  try {
    await AssistantHelper.removeQuery(req.params._id);

    return { message: translate[language].assistantQueryRemoved };
  } catch (e) {
    req.log('error', e);
    return Boom.isBoom(e) ? e : Boom.badImplementation(e);
  }
};

module.exports = { ask, getAnswer, saveQuery, listQueries, runQuery, removeQuery };
