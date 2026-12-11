'use-strict';

const Joi = require('joi');
Joi.objectId = require('joi-objectid')(Joi);
const { studyTracksDurationsValidation } = require('./validations/utils');
const { create, update, list } = require('../controllers/studyTrackController');
const { MILESTONE_TARGETS, STEP_TARGETS } = require('../helpers/constants');
const {
  authorizeStudyTrackCreation,
  authorizeStudyTrackEdition,
  authorizeStudyTrackList,
} = require('./preHandlers/studyTracks');

exports.plugin = {
  name: 'routes-study-tracks',
  register: async (server) => {
    server.route({
      method: 'POST',
      path: '/',
      options: {
        validate: {
          payload: Joi.object({
            name: Joi.string(),
            subProgram: Joi.objectId().required(),
            course: Joi.objectId(),
            isReusable: Joi.boolean().when('course', { is: Joi.exist(), otherwise: Joi.forbidden() }),
            detailsPerStep: Joi.array()
              .items(Joi.object({
                step: Joi.objectId().required(),
                durations: studyTracksDurationsValidation.required(),
                targets: Joi.array().items(Joi.string().valid(...STEP_TARGETS)).min(1),
              }))
              .min(1),
            eLearningDurations: studyTracksDurationsValidation,
            milestones: Joi.array()
              .items(Joi.object({
                month: Joi.number().integer().min(0).required(),
                label: Joi.string().required(),
                targets: Joi.array().items(Joi.string().valid(...MILESTONE_TARGETS)).min(1).required(),
              }))
              .unique('label')
              .min(1),
          }),
        },
        auth: { scope: ['programs:edit'] },
        pre: [{ method: authorizeStudyTrackCreation }],
      },
      handler: create,
    });

    server.route({
      method: 'PUT',
      path: '/{_id}',
      options: {
        validate: {
          params: Joi.object({ _id: Joi.objectId().required() }),
          payload: Joi.object({
            name: Joi.string(),
            detailsPerStep: Joi.array()
              .items(Joi.object({
                step: Joi.objectId().required(),
                durations: studyTracksDurationsValidation.required(),
                targets: Joi.array().items(Joi.string().valid(...STEP_TARGETS)).min(1),
              }))
              .min(1),
            eLearningDurations: studyTracksDurationsValidation,
            milestones: Joi.array()
              .items(Joi.object({
                month: Joi.number().integer().min(0).required(),
                label: Joi.string().required(),
                targets: Joi.array().items(Joi.string().valid(...MILESTONE_TARGETS)).min(1).required(),
              }))
              .unique('label')
              .min(1),
          }),
        },
        auth: { scope: ['programs:edit'] },
        pre: [{ method: authorizeStudyTrackEdition }],
      },
      handler: update,
    });

    server.route({
      method: 'GET',
      path: '/',
      options: {
        auth: { scope: ['courses:create'] },
        validate: { query: Joi.object({ subProgram: Joi.objectId() }) },
        pre: [{ method: authorizeStudyTrackList }],
      },
      handler: list,
    });
  },
};
