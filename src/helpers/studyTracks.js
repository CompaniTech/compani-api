const omit = require('lodash/omit');
const StudyTrack = require('../models/StudyTrack');
const Course = require('../models/Course');

const createAndLinkToCourse = async (courseId, payload) => {
  const studyTrack = await StudyTrack.create(payload);

  await Course.updateOne({ _id: courseId }, { $set: { studyTrack: studyTrack._id } });
};

exports.create = async (payload) => {
  if (!payload.course) return StudyTrack.create({ ...payload, isDefault: true });

  return createAndLinkToCourse(payload.course, omit(payload, 'course'));
};

exports.createCourseStudyTrack = async (studyTrackId, courseId) => {
  const studyTrack = await StudyTrack
    .findOne({ _id: studyTrackId }, { subProgram: 1, detailsPerStep: 1, eLearningDurations: 1, milestones: 1 })
    .lean();

  return createAndLinkToCourse(courseId, omit(studyTrack, '_id'));
};

exports.list = async query => StudyTrack
  .find({ subProgram: query.subProgram, $or: [{ isDefault: true }, { isReusable: true }] })
  .populate({ path: 'detailsPerStep.step', select: 'name' })
  .lean();
