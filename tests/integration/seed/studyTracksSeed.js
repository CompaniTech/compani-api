const { ObjectId } = require('mongodb');
const Step = require('../../../src/models/Step');
const SubProgram = require('../../../src/models/SubProgram');
const StudyTrack = require('../../../src/models/StudyTrack');
const Course = require('../../../src/models/Course');
const { deleteNonAuthenticationSeeds } = require('../helpers/db');
const {
  PUBLISHED,
  DRAFT,
  ON_SITE,
  REMOTE,
  E_LEARNING,
  INTRA,
  GLOBAL,
  TRAINEE,
} = require('../../../src/helpers/constants');
const { authCompany } = require('../../seed/authCompaniesSeed');
const { trainer, vendorAdmin } = require('../../seed/authUsersSeed');

const stepsList = [
  { _id: new ObjectId(), name: 'step présentiel', type: ON_SITE, theoreticalDuration: 9000, status: PUBLISHED },
  { _id: new ObjectId(), name: 'step distanciel', type: REMOTE, theoreticalDuration: 3600, status: PUBLISHED },
  { _id: new ObjectId(), name: 'step e-learning', type: E_LEARNING, theoreticalDuration: 1800, status: PUBLISHED },
  { _id: new ObjectId(), name: 'step autre sous-programme', type: ON_SITE, theoreticalDuration: 9000 },
];

const subProgramsList = [
  { // 0 - published, with e-learning, no study track
    _id: new ObjectId(),
    name: 'subProgram 0',
    status: PUBLISHED,
    steps: [stepsList[0]._id, stepsList[1]._id, stepsList[2]._id],
  },
  { // 1 - published, without e-learning, with a default study track
    _id: new ObjectId(),
    name: 'subProgram 1',
    status: PUBLISHED,
    steps: [stepsList[3]._id],
  },
  { _id: new ObjectId(), name: 'subProgram 2', status: DRAFT, steps: [stepsList[0]._id] },
  { _id: new ObjectId(), name: 'subProgram 3', status: PUBLISHED, steps: [stepsList[0]._id] },
  { // 4 - published and archived, with a default study track
    _id: new ObjectId(),
    name: 'subProgram 4',
    status: PUBLISHED,
    archivedAt: '2021-01-01T00:00:00.000Z',
    steps: [stepsList[3]._id],
  },
];

const studyTracksList = [
  {
    _id: new ObjectId(),
    name: 'Parcours type',
    subProgram: subProgramsList[1]._id,
    isDefault: true,
    detailsPerStep: [{ step: stepsList[3]._id, durations: [3600, 7200] }],
    milestones: [{ month: 0, label: 'Lancement', targets: [TRAINEE] }],
  },
  { // 1 - reusable
    _id: new ObjectId(),
    name: 'Parcours réutilisable',
    subProgram: subProgramsList[0]._id,
    isReusable: true,
    detailsPerStep: [
      { step: stepsList[0]._id, durations: [3600, 7200] },
      { step: stepsList[1]._id, durations: [1800, 1800] },
    ],
    eLearningDurations: [1800, 1800],
  },
  { // 2 - copy of a course, neither default nor reusable
    _id: new ObjectId(),
    subProgram: subProgramsList[0]._id,
    detailsPerStep: [
      { step: stepsList[0]._id, durations: [3600, 7200] },
      { step: stepsList[1]._id, durations: [1800, 1800] },
    ],
    eLearningDurations: [1800, 1800],
  },
  { // 3 - default study track of an archived sub-program
    _id: new ObjectId(),
    name: 'Parcours type archivé',
    subProgram: subProgramsList[4]._id,
    isDefault: true,
    detailsPerStep: [{ step: stepsList[3]._id, durations: [3600, 7200] }],
  },
];

const coursesList = [
  { // 0 - without study track
    _id: new ObjectId(),
    type: INTRA,
    maxTrainees: 8,
    subProgram: subProgramsList[0]._id,
    misc: 'group intra',
    trainers: [trainer._id],
    operationsRepresentative: vendorAdmin._id,
    contact: vendorAdmin._id,
    companies: [authCompany._id],
    expectedBillsCount: 1,
    certificateGenerationMode: GLOBAL,
    tradeName: 'nom',
  },
  { // 1 - other sub-program
    _id: new ObjectId(),
    type: INTRA,
    maxTrainees: 8,
    subProgram: subProgramsList[1]._id,
    misc: 'group intra',
    trainers: [trainer._id],
    operationsRepresentative: vendorAdmin._id,
    contact: vendorAdmin._id,
    companies: [authCompany._id],
    expectedBillsCount: 1,
    certificateGenerationMode: GLOBAL,
    tradeName: 'nom',
  },
  { // 2 - already has a study track
    _id: new ObjectId(),
    type: INTRA,
    maxTrainees: 8,
    subProgram: subProgramsList[0]._id,
    studyTrack: studyTracksList[2]._id,
    misc: 'group intra',
    trainers: [trainer._id],
    operationsRepresentative: vendorAdmin._id,
    contact: vendorAdmin._id,
    companies: [authCompany._id],
    expectedBillsCount: 1,
    certificateGenerationMode: GLOBAL,
    tradeName: 'nom',
  },
];

const populateDB = async () => {
  await deleteNonAuthenticationSeeds();

  await Promise.all([
    Step.create(stepsList),
    SubProgram.create(subProgramsList),
    StudyTrack.create(studyTracksList),
    Course.create(coursesList),
  ]);
};

module.exports = { populateDB, stepsList, subProgramsList, coursesList, studyTracksList };
