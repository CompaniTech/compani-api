const { expect } = require('expect');
const sinon = require('sinon');
const { ObjectId } = require('mongodb');
const StudyTrack = require('../../../src/models/StudyTrack');
const Course = require('../../../src/models/Course');
const StudyTrackHelper = require('../../../src/helpers/studyTracks');
const CourseHistoriesHelper = require('../../../src/helpers/courseHistories');
const { VAEI_COACH, STUDY_TRACK_EDITION } = require('../../../src/helpers/constants');
const SinonMongoose = require('../sinonMongoose');

describe('create', () => {
  let create;
  let courseUpdateOne;
  const payload = {
    name: 'Parcours type',
    subProgram: new ObjectId(),
    detailsPerStep: [
      { step: new ObjectId(), durations: [7200, 3600] },
      { step: new ObjectId(), durations: [3600, 1800] },
    ],
    milestones: [{ month: 0, label: 'Jalon 1', targets: [VAEI_COACH] }],
    eLearningDurations: [1800, 3600],
  };

  beforeEach(() => {
    create = sinon.stub(StudyTrack, 'create');
    courseUpdateOne = sinon.stub(Course, 'updateOne');
  });
  afterEach(() => {
    create.restore();
    courseUpdateOne.restore();
  });

  it('should create a default study track', async () => {
    await StudyTrackHelper.create(payload);

    sinon.assert.calledOnceWithExactly(create, { ...payload, isDefault: true });
    sinon.assert.notCalled(courseUpdateOne);
  });

  it('should create a study track and link it to the course', async () => {
    const courseId = new ObjectId();
    const studyTrackId = new ObjectId();
    create.returns({ _id: studyTrackId });

    await StudyTrackHelper.create({ ...payload, course: courseId, isReusable: true });

    sinon.assert.calledOnceWithExactly(create, { ...payload, isReusable: true });
    sinon.assert.calledOnceWithExactly(courseUpdateOne, { _id: courseId }, { $set: { studyTrack: studyTrackId } });
  });
});

describe('createCourseStudyTrack', () => {
  let findOne;
  let create;
  let courseUpdateOne;

  beforeEach(() => {
    findOne = sinon.stub(StudyTrack, 'findOne');
    create = sinon.stub(StudyTrack, 'create');
    courseUpdateOne = sinon.stub(Course, 'updateOne');
  });
  afterEach(() => {
    findOne.restore();
    create.restore();
    courseUpdateOne.restore();
  });

  it('should copy the study track and link the copy to the course', async () => {
    const studyTrackId = new ObjectId();
    const courseId = new ObjectId();
    const copyId = new ObjectId();
    const studyTrack = {
      _id: studyTrackId,
      subProgram: new ObjectId(),
      detailsPerStep: [{ step: new ObjectId(), durations: [7200, 3600] }],
      eLearningDurations: [1800, 3600],
      milestones: [{ month: 0, label: 'Jalon 1', targets: [VAEI_COACH] }],
    };
    findOne.returns(SinonMongoose.stubChainedQueries(studyTrack, ['lean']));
    create.returns({ _id: copyId });

    await StudyTrackHelper.createCourseStudyTrack(studyTrackId, courseId);

    SinonMongoose.calledOnceWithExactly(
      findOne,
      [
        {
          query: 'findOne',
          args: [{ _id: studyTrackId }, { subProgram: 1, detailsPerStep: 1, eLearningDurations: 1, milestones: 1 }],
        },
        { query: 'lean' },
      ]
    );
    sinon.assert.calledOnceWithExactly(
      create,
      {
        subProgram: studyTrack.subProgram,
        detailsPerStep: studyTrack.detailsPerStep,
        eLearningDurations: studyTrack.eLearningDurations,
        milestones: studyTrack.milestones,
      }
    );
    sinon.assert.calledOnceWithExactly(courseUpdateOne, { _id: courseId }, { $set: { studyTrack: copyId } });
  });
});

describe('update', () => {
  let updateOne;
  let courseFindOne;
  let createHistory;
  const credentials = { _id: new ObjectId() };
  beforeEach(() => {
    updateOne = sinon.stub(StudyTrack, 'updateOne');
    courseFindOne = sinon.stub(Course, 'findOne');
    createHistory = sinon.stub(CourseHistoriesHelper, 'createHistory');
  });
  afterEach(() => {
    updateOne.restore();
    courseFindOne.restore();
    createHistory.restore();
  });

  it('should update the study track', async () => {
    const studyTrackId = new ObjectId();
    const payload = {
      name: 'Parcours type',
      detailsPerStep: [{ step: new ObjectId(), durations: [7200, 3600] }],
      eLearningDurations: [1800, 3600],
      milestones: [{ month: 0, label: 'Jalon 1', targets: [VAEI_COACH] }],
    };

    const courseId = new ObjectId();
    courseFindOne.returns(SinonMongoose.stubChainedQueries({ _id: courseId }, ['lean']));

    await StudyTrackHelper.update(studyTrackId, payload, credentials);

    sinon.assert.calledOnceWithExactly(updateOne, { _id: studyTrackId }, { $set: payload });
    SinonMongoose.calledOnceWithExactly(
      courseFindOne,
      [{ query: 'findOne', args: [{ studyTrack: studyTrackId }, { _id: 1 }] }, { query: 'lean' }]
    );
    sinon.assert.calledOnceWithExactly(createHistory, courseId, credentials._id, STUDY_TRACK_EDITION);
  });

  it('should unset e-learning durations and milestones if missing in payload', async () => {
    const studyTrackId = new ObjectId();
    const payload = { name: 'Parcours type', detailsPerStep: [{ step: new ObjectId(), durations: [7200, 3600] }] };

    courseFindOne.returns(SinonMongoose.stubChainedQueries(null, ['lean']));

    await StudyTrackHelper.update(studyTrackId, payload, credentials);

    sinon.assert.calledOnceWithExactly(
      updateOne,
      { _id: studyTrackId },
      { $set: payload, $unset: { eLearningDurations: '', milestones: '' } }
    );
    sinon.assert.notCalled(createHistory);
  });
});

describe('list', () => {
  let find;
  beforeEach(() => {
    find = sinon.stub(StudyTrack, 'find');
  });
  afterEach(() => {
    find.restore();
  });

  it('should return default and reusable study tracks', async () => {
    const studyTracks = [{ _id: new ObjectId(), isDefault: true }, { _id: new ObjectId(), isReusable: true }];
    find.returns(SinonMongoose.stubChainedQueries(studyTracks));

    const result = await StudyTrackHelper.list({});

    expect(result).toEqual(studyTracks);
    SinonMongoose.calledOnceWithExactly(
      find,
      [
        { query: 'find', args: [{ $or: [{ isDefault: true }, { isReusable: true }] }] },
        { query: 'populate', args: [{ path: 'detailsPerStep.step', select: 'name' }] },
        { query: 'lean' },
      ]
    );
  });

  it('should return default and reusable study tracks for a subprogram', async () => {
    const studyTracks = [{ _id: new ObjectId(), isDefault: true }, { _id: new ObjectId(), isReusable: true }];
    find.returns(SinonMongoose.stubChainedQueries(studyTracks));

    const subProgramId = new ObjectId();

    const result = await StudyTrackHelper.list({ subProgram: subProgramId });

    expect(result).toEqual(studyTracks);
    SinonMongoose.calledOnceWithExactly(
      find,
      [
        { query: 'find', args: [{ $or: [{ isDefault: true }, { isReusable: true }], subProgram: subProgramId }] },
        { query: 'populate', args: [{ path: 'detailsPerStep.step', select: 'name' }] },
        { query: 'lean' },
      ]
    );
  });
});
