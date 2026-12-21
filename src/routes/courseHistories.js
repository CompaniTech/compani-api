'use-strict';

const Joi = require('joi');
Joi.objectId = require('joi-objectid')(Joi);

const { list } = require('../controllers/courseHistoryController');
const { authorizeGetCourseHistories } = require('./preHandlers/courseHistories');
const { COURSE_INTERRUPTION_DELETION } = require('../helpers/constants');

exports.plugin = {
  name: 'routes-course-histories',
  register: async (server) => {
    server.route({
      method: 'GET',
      path: '/',
      options: {
        auth: { scope: ['courses:edit'] },
        validate: {
          query: Joi.object({
            course: Joi.objectId().required(),
            createdAt: Joi.date(),
            action: Joi.string().valid(COURSE_INTERRUPTION_DELETION),
          }),
        },
        pre: [{ method: authorizeGetCourseHistories }],
      },
      handler: list,
    });
  },
};
