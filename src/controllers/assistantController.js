const Boom = require('@hapi/boom');
const translate = require('../helpers/translate');
const AssistantHelper = require('../helpers/assistant');

const { language } = translate;

const ask = async (req) => {
  try {
    const data = await AssistantHelper.ask(req.payload.question);

    return { message: translate[language].assistantQueryReceived, data };
  } catch (e) {
    req.log('error', e);
    return Boom.isBoom(e) ? e : Boom.badImplementation(e);
  }
};

module.exports = { ask };
