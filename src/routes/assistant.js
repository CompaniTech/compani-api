'use-strict';

const Joi = require('joi');
const {
  ask,
  getAnswer,
  saveQuery,
  listQueries,
  runQuery,
  removeQuery,
} = require('../controllers/assistantController');
const { authorizeQuerySave, authorizeQueryRun } = require('./preHandlers/assistant');

const QUESTION_MAX_LENGTH = 500;
const TITLE_MAX_LENGTH = 100;
const SCOPE_MAX_LENGTH = 1000;
const PARAM_LABEL_MAX_LENGTH = 50;
const PARAMS_MAX_COUNT = 10;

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

    server.route({
      method: 'POST',
      path: '/queries',
      options: {
        auth: { scope: ['assistant:edit'] },
        validate: {
          payload: Joi.object({
            title: Joi.string().trim().min(3).max(TITLE_MAX_LENGTH)
              .required(),
            question: Joi.string().trim().min(3).max(QUESTION_MAX_LENGTH)
              .required(),
            collection: Joi.string().required(),
            pipeline: Joi.array().items(Joi.object().unknown()).min(1).required(),
            scope: Joi.string().trim().max(SCOPE_MAX_LENGTH).allow(''),
            params: Joi.array().items(Joi.object({
              kind: Joi.string().valid('month', 'date', 'text').required(),
              value: Joi.string().required(),
              label: Joi.string().trim().max(PARAM_LABEL_MAX_LENGTH).required(),
            })).max(PARAMS_MAX_COUNT),
          }),
        },
        pre: [{ method: authorizeQuerySave, assign: 'params' }],
      },
      handler: saveQuery,
    });

    server.route({
      method: 'GET',
      path: '/queries',
      options: { auth: { scope: ['assistant:read'] } },
      handler: listQueries,
    });

    server.route({
      method: 'POST',
      path: '/queries/{_id}/run',
      options: {
        auth: { scope: ['assistant:read'] },
        validate: {
          params: Joi.object({ _id: Joi.objectId().required() }),
          payload: Joi.object({ values: Joi.object().pattern(Joi.string(), Joi.string()) }).allow(null),
        },
        pre: [{ method: authorizeQueryRun, assign: 'run' }],
      },
      handler: runQuery,
    });

    server.route({
      method: 'DELETE',
      path: '/queries/{_id}',
      options: {
        auth: { scope: ['assistant:edit'] },
        validate: { params: Joi.object({ _id: Joi.objectId().required() }) },
      },
      handler: removeQuery,
    });
  },
};
