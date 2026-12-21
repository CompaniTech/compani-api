'use-strict';

const Joi = require('joi');
const { ask, getAnswer } = require('../controllers/assistantController');

const QUESTION_MAX_LENGTH = 500;

exports.plugin = {
  name: 'routes-assistant',
  register: async (server) => {
    server.route({
      method: 'POST',
      path: '/ask',
      options: {
        auth: { scope: ['assistant:edit'] },
        validate: {
          payload: Joi.object({
            question: Joi.string().trim().min(3).max(QUESTION_MAX_LENGTH)
              .required(),
          }),
        },
      },
      handler: ask,
    });

    server.route({
      method: 'GET',
      path: '/ask/{taskId}',
      options: {
        auth: { scope: ['assistant:edit'] },
        validate: { params: Joi.object({ taskId: Joi.string().uuid().required() }) },
      },
      handler: getAnswer,
    });
  },
};
