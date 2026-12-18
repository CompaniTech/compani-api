'use-strict';

const Joi = require('joi');
Joi.objectId = require('joi-objectid')(Joi);
const has = require('lodash/has');
const {
  list,
  create,
  getById,
  getFollowUp,
  getQuestionnaireAnswers,
  update,
  deleteCourse,
  addTrainee,
  registerToELearningCourse,
  removeTrainee,
  downloadAttendanceSheets,
  downloadCompletionCertificates,
  sendSMS,
  getSMSHistory,
  addAccessRule,
  generateConvocationPdf,
  deleteAccessRule,
  getQuestionnaires,
  addCompany,
  removeCompany,
  addBillingPurchase,
  updateBillingPurchase,
  deleteBillingPurchase,
  generateTrainingContract,
  addTrainer,
  removeTrainer,
  updateTrainerRoles,
  addInterruption,
  updateInterruption,
  deleteInterruption,
  addTutor,
  removeTutor,
  uploadTraineeCSV,
  uploadSingleCourseCSV,
  uploadCollectiveCourseCSV,
  downloadAllDocuments,
  listTrainersBilling,
} = require('../controllers/courseController');
const { MESSAGE_TYPE } = require('../models/CourseSmsHistory');
const { COURSE_TYPES, COURSE_FORMATS, CERTIFICATE_GENERATION_MODE } = require('../models/Course');
const {
  authorizeTraineeAddition,
  authorizeTraineeDeletion,
  authorizeCourseEdit,
  authorizeCourseDeletion,
  authorizeGetList,
  authorizeRegisterToELearning,
  authorizeGetConvocationPdf,
  authorizeAccessRuleAddition,
  authorizeAccessRuleDeletion,
  authorizeGetCourse,
  authorizeGetFollowUp,
  authorizeCourseCreation,
  authorizeGetQuestionnaires,
  authorizeGetAttendanceSheets,
  authorizeGetDocuments,
  authorizeSmsSending,
  authorizeSmsGet,
  authorizeCourseCompanyAddition,
  authorizeCourseCompanyDeletion,
  authorizeCourseBillingPurchaseAddition,
  authorizeCourseBillingPurchaseEdition,
  authorizeGenerateTrainingContract,
  authorizeGetCompletionCertificates,
  authorizeTrainerAddition,
  authorizeTrainerEdition,
  authorizeTutorAddition,
  authorizeTutorDeletion,
  authorizeUploadTraineeCSV,
  authorizeUploadSingleCourseCSV,
  authorizeUploadCollectiveCourseCSV,
  authorizeGetAllDocuments,
  authorizeTrainerBillsGet,
  authorizeInterruptionAddition,
  authorizeInterruptionEdition,
  authorizeInterruptionDeletion,
} = require('./preHandlers/courses');
const {
  INTRA,
  OPERATIONS,
  MOBILE,
  WEBAPP,
  PEDAGOGY,
  ORIGIN_OPTIONS,
  QUESTIONNAIRE,
  INTRA_HOLDING,
  FORMAT_OPTIONS,
  CUSTOM,
  TYPE_OPTIONS,
  SINGLE,
  STRICTLY_E_LEARNING,
  INTER_B2B,
  TRAINER_ROLES,
} = require('../helpers/constants');
const { dateToISOString, formDataPayload } = require('./validations/utils');

exports.plugin = {
  name: 'routes-courses',
  register: async (server) => {
    server.route({
      method: 'GET',
      path: '/',
      options: {
        auth: { mode: 'required' },
        validate: {
          query: Joi.object({
            action: Joi.string().required().valid(OPERATIONS, PEDAGOGY),
            origin: Joi.string().required().valid(...ORIGIN_OPTIONS),
            trainer: Joi.objectId().when(
              'action',
              {
                is: OPERATIONS,
                then: Joi.when('origin', { is: MOBILE, then: Joi.required() }),
                otherwise: Joi.forbidden(),
              }),
            trainee: Joi.objectId().when(
              'action',
              {
                is: PEDAGOGY,
                then: Joi.when('origin', { is: WEBAPP, then: Joi.required(), otherwise: Joi.forbidden() }),
                otherwise: Joi.forbidden(),
              }),
            company: Joi.objectId().when('origin', { is: MOBILE, then: Joi.forbidden() }),
            holding: Joi.objectId().when('origin', { is: MOBILE, then: Joi.forbidden() }),
            format: Joi.string().valid(...COURSE_FORMATS),
            isArchived: Joi.boolean(),
            type: Joi
              .alternatives()
              .try(Joi.array().items(Joi.string().valid(...COURSE_TYPES)), Joi.string().valid(...COURSE_TYPES))
              .when('action', { is: PEDAGOGY, then: Joi.forbidden() })
              .when('format', { is: STRICTLY_E_LEARNING, then: Joi.forbidden() }),
          }).oxor('company', 'holding'),
        },
        pre: [{ method: authorizeGetList }],
      },
      handler: list,
    });

    server.route({
      method: 'GET',
      path: '/trainers-billing',
      options: {
        auth: { scope: ['trainerbills:edit', 'user:read-{query.trainer}'] },
        validate: {
          query: Joi.object({
            trainer: Joi.objectId(),
            startDate: dateToISOString,
            endDate: Joi.when(
              'startDate',
              {
                is: Joi.exist(),
                then: dateToISOString && Joi.date().required().min(Joi.ref('startDate')),
                otherwise: Joi.forbidden(),
              }
            ),
          }),
        },
        pre: [{ method: authorizeTrainerBillsGet }],
      },
      handler: listTrainersBilling,
    });

    server.route({
      method: 'POST',
      path: '/',
      options: {
        validate: {
          payload: Joi.object({
            type: Joi.string().required().valid(...COURSE_TYPES),
            subProgram: Joi.objectId().required(),
            misc: Joi.string().allow('', null),
            company: Joi.objectId().when('type', { is: INTRA, then: Joi.required(), otherwise: Joi.forbidden() }),
            operationsRepresentative: Joi.objectId().required(),
            estimatedStartDate: dateToISOString,
            maxTrainees: Joi
              .number()
              .when(
                'type',
                { is: Joi.valid(INTRA, INTRA_HOLDING), then: Joi.required(), otherwise: Joi.forbidden() }
              ),
            expectedBillsCount: Joi
              .number()
              .integer()
              .min(0)
              .when('type', { is: Joi.valid(INTRA, SINGLE), then: Joi.required(), otherwise: Joi.forbidden() }),
            holding: Joi
              .objectId()
              .when('type', { is: INTRA_HOLDING, then: Joi.required(), otherwise: Joi.forbidden() }),
            hasCertifyingTest: Joi.boolean().required(),
            salesRepresentative: Joi.objectId(),
            certificateGenerationMode: Joi.string().required().valid(...CERTIFICATE_GENERATION_MODE),
            trainee: Joi.objectId().when('type', { is: SINGLE, then: Joi.required(), otherwise: Joi.forbidden() }),
            prices: Joi
              .object({
                global: Joi.number().positive().when('trainerFees', { is: Joi.exist(), then: Joi.required() }),
                trainerFees: Joi.number().positive(),
              })
              .when('type', { is: [INTER_B2B, INTRA_HOLDING], then: Joi.forbidden() }),
            tradeName: Joi.string().required(),
          }),
        },
        auth: { scope: ['courses:create'] },
        pre: [{ method: authorizeCourseCreation }],
      },
      handler: create,
    });

    server.route({
      method: 'POST',
      path: '/collective-courses-csv',
      options: {
        validate: {
          payload: Joi.object({ file: Joi.any().required() }),
        },
        payload: formDataPayload(),
        pre: [{ method: authorizeUploadCollectiveCourseCSV, assign: 'courseList' }],
        auth: { scope: ['courses:create'] },
      },
      handler: uploadCollectiveCourseCSV,
    });

    server.route({
      method: 'POST',
      path: '/single-courses-csv',
      options: {
        validate: {
          payload: Joi.object({ file: Joi.any().required() }),
        },
        payload: formDataPayload(),
        pre: [{ method: authorizeUploadSingleCourseCSV, assign: 'learnerList' }],
        auth: { scope: ['courses:create'] },
      },
      handler: uploadSingleCourseCSV,
    });

    server.route({
      method: 'GET',
      path: '/{_id}',
      options: {
        validate: {
          params: Joi.object({ _id: Joi.objectId().required() }),
          query: Joi.object({
            action: Joi.string().required().valid(OPERATIONS, PEDAGOGY, QUESTIONNAIRE),
            origin: Joi.string()
              .when('action', { is: OPERATIONS, then: Joi.required(), otherwise: Joi.forbidden() })
              .valid(...ORIGIN_OPTIONS),
          }),
        },
        auth: { mode: 'optional' },
        pre: [{ method: authorizeGetCourse }],
      },
      handler: getById,
    });

    server.route({
      method: 'GET',
      path: '/{_id}/follow-up',
      options: {
        validate: {
          params: Joi.object({ _id: Joi.objectId().required() }),
          query: Joi
            .object({ company: Joi.objectId(), holding: Joi.objectId(), trainee: Joi.objectId() })
            .oxor('company', 'holding', 'trainee'),
        },
        auth: { mode: 'required' },
        pre: [{ method: authorizeGetCourse }, { method: authorizeGetFollowUp }],
      },
      handler: getFollowUp,
    });

    server.route({
      method: 'GET',
      path: '/{_id}/activities',
      options: {
        validate: {
          params: Joi.object({ _id: Joi.objectId().required() }),
        },
        auth: { scope: ['courses:read'] },
        pre: [{ method: authorizeGetFollowUp }],
      },
      handler: getQuestionnaireAnswers,
    });

    server.route({
      method: 'GET',
      path: '/{_id}/questionnaires',
      options: {
        validate: {
          params: Joi.object({ _id: Joi.objectId().required() }),
        },
        auth: { scope: ['questionnaires:read'] },
        pre: [{ method: authorizeGetQuestionnaires }],
      },
      handler: getQuestionnaires,
    });

    server.route({
      method: 'PUT',
      path: '/{_id}',
      options: {
        validate: {
          params: Joi.object({ _id: Joi.objectId().required() }),
          payload: Joi.object({
            misc: Joi.string().allow('', null),
            contact: Joi.objectId().allow(''),
            operationsRepresentative: Joi.objectId(),
            companyRepresentative: Joi.objectId(),
            archivedAt: Joi.date().allow(''),
            isAbandoned: Joi.boolean()
              .when('archivedAt', { is: Joi.date().required(), then: Joi.boolean(), otherwise: Joi.forbidden() }),
            estimatedStartDate: dateToISOString,
            maxTrainees: Joi.number().positive().integer(),
            expectedBillsCount: Joi.number().min(0).integer(),
            hasCertifyingTest: Joi.boolean(),
            certifiedTrainees: Joi.array().items(Joi.objectId()),
            salesRepresentative: Joi.objectId().allow(''),
            prices: Joi.object({
              trainerFees: Joi.number().positive().allow(''),
              global: Joi.number().positive(),
              company: Joi.objectId(),
            })
              .with('trainerFees', 'company')
              .with('global', 'company')
              .custom((value, helpers) => {
                if (value.company && !has(value, 'trainerFees') && !has(value, 'global')) {
                  return helpers.error('any.invalid', { message: 'company must not be present alone' });
                }
                return value;
              }),
          }),
        },
        pre: [{ method: authorizeCourseEdit }],
        auth: { scope: ['courses:edit'] },
      },
      handler: update,
    });

    server.route({
      method: 'DELETE',
      path: '/{_id}',
      options: {
        validate: {
          params: Joi.object({ _id: Joi.objectId().required() }),
        },
        auth: { scope: ['courses:create'] },
        pre: [{ method: authorizeCourseDeletion }],
      },
      handler: deleteCourse,
    });

    server.route({
      method: 'POST',
      path: '/{_id}/sms',
      options: {
        auth: { scope: ['courses:edit'] },
        validate: {
          params: Joi.object({ _id: Joi.objectId().required() }),
          payload: Joi.object().keys({
            content: Joi.string().required(),
            type: Joi.string().required().valid(...MESSAGE_TYPE),
          }).required(),
        },
        pre: [{ method: authorizeSmsSending }],
      },
      handler: sendSMS,
    });

    server.route({
      method: 'GET',
      path: '/{_id}/sms',
      options: {
        auth: { scope: ['courses:edit'] },
        validate: {
          params: Joi.object({ _id: Joi.objectId().required() }),
        },
        pre: [{ method: authorizeSmsGet }],
      },
      handler: getSMSHistory,
    });

    server.route({
      method: 'PUT',
      path: '/{_id}/trainees',
      options: {
        validate: {
          params: Joi.object({ _id: Joi.objectId().required() }),
          payload: Joi.object({
            trainee: Joi.objectId().required(),
            company: Joi.objectId(),
            isCertified: Joi.boolean(),
          }),
        },
        pre: [{ method: authorizeCourseEdit }, { method: authorizeTraineeAddition }],
        auth: { scope: ['courses:edit'] },
      },
      handler: addTrainee,
    });

    server.route({
      method: 'PUT',
      path: '/{_id}/trainees-csv',
      options: {
        validate: {
          params: Joi.object({ _id: Joi.objectId().required() }),
          payload: Joi.object({ file: Joi.any().required() }),
        },
        payload: formDataPayload(),
        pre: [{ method: authorizeUploadTraineeCSV, assign: 'learnerList' }],
        auth: { scope: ['courses:create'] },
      },
      handler: uploadTraineeCSV,
    });

    server.route({
      method: 'POST',
      path: '/{_id}/register-e-learning',
      options: {
        validate: { params: Joi.object({ _id: Joi.objectId().required() }) },
        pre: [{ method: authorizeRegisterToELearning }],
        auth: { mode: 'required' },
      },
      handler: registerToELearningCourse,
    });

    server.route({
      method: 'DELETE',
      path: '/{_id}/trainees/{traineeId}',
      options: {
        auth: { scope: ['courses:edit'] },
        validate: {
          params: Joi.object({ _id: Joi.objectId().required(), traineeId: Joi.objectId().required() }),
        },
        pre: [{ method: authorizeCourseEdit }, { method: authorizeTraineeDeletion }],
      },
      handler: removeTrainee,
    });

    server.route({
      method: 'GET',
      path: '/{_id}/attendance-sheets',
      options: {
        auth: { scope: ['courses:edit'] },
        validate: {
          params: Joi.object({ _id: Joi.objectId().required() }),
          query: Joi.object({ isPreFilled: Joi.boolean() }),
        },
        pre: [{ method: authorizeGetAttendanceSheets }, { method: authorizeGetDocuments }],
      },
      handler: downloadAttendanceSheets,
    });

    server.route({
      method: 'GET',
      path: '/{_id}/completion-certificates',
      options: {
        auth: { mode: 'required' },
        validate: {
          params: Joi.object({ _id: Joi.objectId().required() }),
          query: Joi.object({
            format: Joi.string().valid(...FORMAT_OPTIONS).required(),
            type: Joi.string().valid(...TYPE_OPTIONS).default(CUSTOM),
            isClientInterface: Joi.boolean(),
          }),
        },
        pre: [{ method: authorizeGetDocuments }, { method: authorizeGetCompletionCertificates }],
      },
      handler: downloadCompletionCertificates,
    });

    server.route({
      method: 'POST',
      path: '/{_id}/accessrules',
      options: {
        validate: {
          payload: Joi.object({ companies: Joi.array().items(Joi.objectId()).required().min(1) }),
        },
        auth: { scope: ['programs:edit'] },
        pre: [{ method: authorizeAccessRuleAddition }],
      },
      handler: addAccessRule,
    });

    server.route({
      method: 'DELETE',
      path: '/{_id}/accessrules/{accessRuleId}',
      options: {
        auth: { scope: ['programs:edit'] },
        pre: [{ method: authorizeAccessRuleDeletion }],
      },
      handler: deleteAccessRule,
    });

    server.route({
      method: 'GET',
      path: '/{_id}/convocations',
      options: {
        validate: {
          params: Joi.object({ _id: Joi.objectId().required() }),
        },
        auth: { mode: 'optional' },
        pre: [{ method: authorizeGetConvocationPdf }],
      },
      handler: generateConvocationPdf,
    });

    server.route({
      method: 'PUT',
      path: '/{_id}/companies',
      options: {
        validate: {
          params: Joi.object({ _id: Joi.objectId().required() }),
          payload: Joi.object({ company: Joi.objectId().required() }),
        },
        pre: [{ method: authorizeCourseEdit }, { method: authorizeCourseCompanyAddition }],
        auth: { scope: ['courses:edit'] },
      },
      handler: addCompany,
    });

    server.route({
      method: 'DELETE',
      path: '/{_id}/companies/{companyId}',
      options: {
        auth: { scope: ['courses:edit'] },
        validate: {
          params: Joi.object({ _id: Joi.objectId().required(), companyId: Joi.objectId().required() }),
        },
        pre: [{ method: authorizeCourseEdit }, { method: authorizeCourseCompanyDeletion }],
      },
      handler: removeCompany,
    });

    server.route({
      method: 'POST',
      path: '/{_id}/billingpurchases',
      options: {
        auth: { scope: ['coursebills:edit'] },
        validate: {
          params: Joi.object({ _id: Joi.objectId().required() }),
          payload: Joi.object({
            billingItem: Joi.objectId().required(),
            price: Joi.number().positive().required(),
            count: Joi.number().positive().integer().required(),
            description: Joi.string().allow(''),
          }),
        },
        pre: [{ method: authorizeCourseBillingPurchaseAddition }],
      },
      handler: addBillingPurchase,
    });

    server.route({
      method: 'PUT',
      path: '/{_id}/billingpurchases/{billingPurchaseId}',
      options: {
        auth: { scope: ['coursebills:edit'] },
        validate: {
          params: Joi.object({ _id: Joi.objectId().required(), billingPurchaseId: Joi.objectId().required() }),
          payload: Joi.object({
            price: Joi.number().positive().required(),
            count: Joi.number().positive().integer().required(),
            description: Joi.string().allow(''),
          }),
        },
        pre: [{ method: authorizeCourseBillingPurchaseEdition }],
      },
      handler: updateBillingPurchase,
    });

    server.route({
      method: 'DELETE',
      path: '/{_id}/billingpurchases/{billingPurchaseId}',
      options: {
        auth: { scope: ['coursebills:edit'] },
        validate: {
          params: Joi.object({ _id: Joi.objectId().required(), billingPurchaseId: Joi.objectId().required() }),
        },
        pre: [{ method: authorizeCourseBillingPurchaseEdition }],
      },
      handler: deleteBillingPurchase,
    });

    server.route({
      method: 'POST',
      path: '/{_id}/trainingcontracts',
      options: {
        auth: { scope: ['courses:create'] },
        validate: {
          params: Joi.object({ _id: Joi.objectId().required() }),
          payload: Joi.object({ price: Joi.number().positive().required(), company: Joi.objectId().required() }),
        },
        pre: [{ method: authorizeGenerateTrainingContract }],
      },
      handler: generateTrainingContract,
    });

    server.route({
      method: 'PUT',
      path: '/{_id}/trainers',
      options: {
        auth: { scope: 'courses:create' },
        validate: {
          params: Joi.object({ _id: Joi.objectId().required() }),
          payload: Joi.object({
            trainer: Joi.objectId().required(),
            roles: Joi.array().items(Joi.string().valid(...TRAINER_ROLES)),
          }),
        },
        pre: [{ method: authorizeTrainerAddition }],
      },
      handler: addTrainer,
    });

    server.route({
      method: 'DELETE',
      path: '/{_id}/trainers/{trainerId}',
      options: {
        auth: { scope: 'courses:create' },
        validate: {
          params: Joi.object({ _id: Joi.objectId().required(), trainerId: Joi.objectId().required() }),
        },
        pre: [{ method: authorizeTrainerEdition }],
      },
      handler: removeTrainer,
    });

    server.route({
      method: 'PUT',
      path: '/{_id}/trainers/{trainerId}',
      options: {
        auth: { scope: 'courses:create' },
        validate: {
          params: Joi.object({ _id: Joi.objectId().required(), trainerId: Joi.objectId().required() }),
          payload: Joi.object({ roles: Joi.array().items(Joi.string().valid(...TRAINER_ROLES)).required() }),
        },
        pre: [{ method: authorizeTrainerEdition }],
      },
      handler: updateTrainerRoles,
    });

    server.route({
      method: 'PUT',
      path: '/{_id}/tutors',
      options: {
        auth: { scope: 'courses:create' },
        validate: {
          params: Joi.object({ _id: Joi.objectId().required() }),
          payload: Joi.object({ tutor: Joi.objectId().required() }),
        },
        pre: [{ method: authorizeTutorAddition }],
      },
      handler: addTutor,
    });

    server.route({
      method: 'DELETE',
      path: '/{_id}/tutors/{tutorId}',
      options: {
        auth: { scope: 'courses:create' },
        validate: {
          params: Joi.object({ _id: Joi.objectId().required(), tutorId: Joi.objectId().required() }),
        },
        pre: [{ method: authorizeTutorDeletion }],
      },
      handler: removeTutor,
    });

    server.route({
      method: 'GET',
      path: '/{_id}/all-documents',
      options: {
        validate: {
          params: Joi.object({ _id: Joi.objectId().required() }),
          query: Joi.object({ isClientInterface: Joi.boolean().default(false) }),
        },
        auth: { scope: 'coursebills:read' },
        pre: [{ method: authorizeGetAllDocuments }],
      },
      handler: downloadAllDocuments,
    });

    server.route({
      method: 'POST',
      path: '/{_id}/interruptions',
      options: {
        auth: { scope: ['courses:edit'] },
        validate: {
          params: Joi.object({ _id: Joi.objectId().required() }),
          payload: Joi.object({ startDate: Joi.date().required(), endDate: Joi.date() }),
        },
        pre: [{ method: authorizeInterruptionAddition }],
      },
      handler: addInterruption,
    });

    server.route({
      method: 'PUT',
      path: '/{_id}/interruptions/{interruptionId}',
      options: {
        auth: { scope: ['courses:edit'] },
        validate: {
          params: Joi.object({ _id: Joi.objectId().required(), interruptionId: Joi.objectId().required() }),
          payload: Joi.object({ startDate: Joi.date().required(), endDate: Joi.date() }),
        },
        pre: [{ method: authorizeInterruptionEdition }],
      },
      handler: updateInterruption,
    });

    server.route({
      method: 'DELETE',
      path: '/{_id}/interruptions/{interruptionId}',
      options: {
        auth: { scope: ['courses:edit'] },
        validate: {
          params: Joi.object({ _id: Joi.objectId().required(), interruptionId: Joi.objectId().required() }),
        },
        pre: [{ method: authorizeInterruptionDeletion }],
      },
      handler: deleteInterruption,
    });
  },
};
