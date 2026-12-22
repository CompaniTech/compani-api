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

module.exports = { ask, getAnswer };
