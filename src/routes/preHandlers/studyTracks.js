const Boom = require('@hapi/boom');
const SubProgram = require('../../models/SubProgram');
const StudyTrack = require('../../models/StudyTrack');
const Course = require('../../models/Course');
const { PUBLISHED, E_LEARNING } = require('../../helpers/constants');
const UtilsHelper = require('../../helpers/utils');
const translate = require('../../helpers/translate');

const { language } = translate;

const checkStudyTrackContent = async (subProgram, payload, isNameRequired, studyTrackId) => {
  const { name, detailsPerStep, eLearningDurations, milestones } = payload;

  if (!name && isNameRequired) throw Boom.badRequest();

  if (name) {
    const nameAlreadyExists = await StudyTrack
      .countDocuments({ name, subProgram: subProgram._id, _id: { $ne: studyTrackId } }, { limit: 1 })
      .collation({ locale: 'fr', strength: 1 });
    if (nameAlreadyExists) throw Boom.conflict(translate[language].studyTrackNameAlreadyExists);
  }

  const stepIds = (detailsPerStep || []).map(detail => detail.step);
  const nonELearningStepIds = subProgram.steps.filter(step => step.type !== E_LEARNING).map(step => step._id);
  const hasSameSteps = stepIds.length === nonELearningStepIds.length &&
    nonELearningStepIds.every(stepId => UtilsHelper.doesArrayIncludeId(stepIds, stepId));
  if (!hasSameSteps) throw Boom.forbidden(translate[language].studyTrackInconsistentSteps);

  const hasELearningStep = subProgram.steps.some(step => step.type === E_LEARNING);
  if (hasELearningStep !== !!eLearningDurations) {
    throw Boom.forbidden(translate[language].studyTrackInconsistentELearning);
  }

  const monthsCounts = [
    ...(detailsPerStep || []).map(detail => detail.durations.length),
    ...(eLearningDurations ? [eLearningDurations.length] : []),
  ];
  if (new Set(monthsCounts).size > 1) throw Boom.badRequest();

  const hasEmptyDurations = (detailsPerStep || []).some(detail => !detail.durations.some(duration => duration > 0)) ||
    (eLearningDurations && !eLearningDurations.some(duration => duration > 0));
  if (hasEmptyDurations) throw Boom.badRequest();

  if ((milestones || []).some(milestone => milestone.month >= monthsCounts[0])) throw Boom.badRequest();
};

exports.authorizeStudyTrackCreation = async (req) => {
  const { subProgram: subProgramId, course: courseId, isReusable } = req.payload;

  const subProgram = await SubProgram.findOne({ _id: subProgramId }).populate({ path: 'steps', select: 'type' }).lean();
  if (!subProgram) throw Boom.notFound();
  if (subProgram.status !== PUBLISHED || subProgram.archivedAt) throw Boom.forbidden();

  if (courseId) {
    const course = await Course.findOne({ _id: courseId }, { subProgram: 1, studyTrack: 1 }).lean();
    if (!course) throw Boom.notFound();
    if (!UtilsHelper.areObjectIdsEquals(course.subProgram, subProgramId)) throw Boom.forbidden();
    if (course.studyTrack) throw Boom.conflict(translate[language].courseAlreadyHasStudyTrack);
  } else {
    const defaultAlreadyExists = await StudyTrack
      .countDocuments({ subProgram: subProgramId, isDefault: true }, { limit: 1 });
    if (defaultAlreadyExists) throw Boom.conflict(translate[language].defaultStudyTrackAlreadyExists);
  }

  const isNameRequired = !courseId || isReusable;
  await checkStudyTrackContent(subProgram, req.payload, isNameRequired);

  return null;
};

exports.authorizeStudyTrackEdition = async (req) => {
  const studyTrack = await StudyTrack
    .findOne({ _id: req.params._id }, { subProgram: 1, isDefault: 1, isReusable: 1 })
    .populate({ path: 'subProgram', populate: { path: 'steps', select: 'type' } })
    .lean();
  if (!studyTrack) throw Boom.notFound();
  if (studyTrack.isDefault && studyTrack.subProgram.archivedAt) throw Boom.forbidden();

  const isNameRequired = studyTrack.isDefault || studyTrack.isReusable;
  await checkStudyTrackContent(studyTrack.subProgram, req.payload, isNameRequired, studyTrack._id);

  return null;
};

exports.authorizeStudyTrackList = async (req) => {
  const { subProgram } = req.query;
  if (!subProgram) return null;

  const subProgramExists = await SubProgram.countDocuments({ _id: subProgram }, { limit: 1 });
  if (!subProgramExists) throw Boom.notFound();

  return null;
};
