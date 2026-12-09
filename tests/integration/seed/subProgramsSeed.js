const { ObjectId } = require('mongodb');
const { v4: uuidv4 } = require('uuid');
const Program = require('../../../src/models/Program');
const SubProgram = require('../../../src/models/SubProgram');
const Step = require('../../../src/models/Step');
const Activity = require('../../../src/models/Activity');
const Course = require('../../../src/models/Course');
const CourseBill = require('../../../src/models/CourseBill');
const Card = require('../../../src/models/Card');
const CourseSlot = require('../../../src/models/CourseSlot');
const TrainerBill = require('../../../src/models/TrainerBill');
const User = require('../../../src/models/User');
const UserCompany = require('../../../src/models/UserCompany');
const { vendorAdmin, trainer } = require('../../seed/authUsersSeed');
const { deleteNonAuthenticationSeeds } = require('../helpers/db');
const {
  WEBAPP,
  INTRA,
  PUBLISHED,
  DRAFT,
  GLOBAL,
  PAID,
  MONTHLY,
  GROUP,
} = require('../../../src/helpers/constants');
const { authCompany } = require('../../seed/authCompaniesSeed');

const tester = {
  _id: new ObjectId(),
  identity: { firstname: 'tester', lastname: 'without role' },
  refreshToken: uuidv4(),
  local: { email: 'tester.withoutrole@compani.fr', password: 'zxcvbnm1' },
  contact: { phone: '0798640728', countryCode: '+33' },
  origin: WEBAPP,
};

const userFromAuthCompany = {
  _id: new ObjectId(),
  identity: { firstname: 'user', lastname: 'fromAuth' },
  refreshToken: uuidv4(),
  local: { email: 'user.fromAuth@authuserseed.fr', password: 'fdsf5P56D' },
  origin: WEBAPP,
  formationExpoTokenList: ['ExponentPushToken[1234]'],
};

const userCompany = {
  _id: new ObjectId(),
  user: userFromAuthCompany._id,
  company: authCompany._id,
  startDate: '2025-01-31T09:00:00.000Z',
};

const cardsList = [
  { _id: new ObjectId(), template: 'transition', title: 'ceci est un titre' },
  { _id: new ObjectId(), template: 'transition', title: 'ceci est un titre' },
  { _id: new ObjectId(), template: 'transition', title: 'ceci est un titre' },
];

const activitiesList = [
  {
    _id: new ObjectId(),
    type: 'sharing_experience',
    name: 'activite',
    cards: [cardsList[0]._id, cardsList[1]._id, cardsList[2]._id],
    status: PUBLISHED,
  },
  {
    _id: new ObjectId(),
    type: 'sharing_experience',
    name: 'activite',
    cards: [],
  },
];

const stepsList = [
  { _id: new ObjectId(), name: 'step 0', type: 'on_site', theoreticalDuration: 9000, status: PUBLISHED },
  {
    _id: new ObjectId(),
    name: 'step 1',
    type: 'e_learning',
    activities: [activitiesList[0]._id],
    theoreticalDuration: 9000,
  },
  {
    _id: new ObjectId(),
    name: 'step 2',
    type: 'e_learning',
    activities: [activitiesList[0]._id],
    theoreticalDuration: 9000,
    status: PUBLISHED,
  },
  { _id: new ObjectId(), name: 'step 3', type: 'e_learning', theoreticalDuration: 9000 },
  {
    _id: new ObjectId(),
    name: 'step 4',
    type: 'e_learning',
    activities: [activitiesList[1]._id],
    theoreticalDuration: 9000,
  },
  { _id: new ObjectId(), name: 'step 5 - linked to courseSlot', type: 'on_site', theoreticalDuration: 9000 },
  { // 6 - on site without theoreticalDuration
    _id: new ObjectId(),
    name: 'step 6',
    type: 'on_site',
  },
  { // 7 - elearning without theoreticalDuration
    _id: new ObjectId(),
    name: 'step 7',
    type: 'e_learning',
    activities: [activitiesList[0]._id],
  },
];

const paymentPlanId = new ObjectId();
const hourlyPaymentPlanId = new ObjectId();

const subProgramsList = [
  { _id: new ObjectId(), name: 'subProgram 0', status: DRAFT, steps: [stepsList[0]._id, stepsList[1]._id] },
  { _id: new ObjectId(), name: 'subProgram 1', status: DRAFT, steps: [stepsList[1]._id] },
  {
    _id: new ObjectId(),
    name: 'subProgram 2',
    status: PUBLISHED,
    steps: [stepsList[0]._id, stepsList[2]._id],
    trainerPriceVersions: [
      { prices: [{ step: stepsList[0]._id, hourlyAmount: 50 }], effectiveDate: '2026-02-01T09:00:00.000Z' },
    ],
    paymentPlans: [{ _id: paymentPlanId, prices: [100, 200] }],
  },
  { _id: new ObjectId(), name: 'subProgram 3', status: DRAFT, steps: [stepsList[1]._id] },
  { _id: new ObjectId(), name: 'subProgram 4', status: PUBLISHED, steps: [stepsList[2]._id] },
  { _id: new ObjectId(), name: 'subProgram 5', status: DRAFT, steps: [stepsList[3]._id] },
  { _id: new ObjectId(), name: 'subProgram 6', status: DRAFT, steps: [stepsList[4]._id, stepsList[5]._id] },
  { _id: new ObjectId(), name: 'subProgram 7', status: DRAFT, steps: [stepsList[0]._id, stepsList[5]._id] },
  { // 8 on site without theoreticalDuration
    _id: new ObjectId(),
    name: 'subProgram 8',
    status: DRAFT,
    steps: [stepsList[6]._id],
  },
  { // 9 eLearning without theoreticalDuration
    _id: new ObjectId(),
    name: 'subProgram 9',
    status: DRAFT,
    steps: [stepsList[7]._id],
  },
  { // 10 archived, draft
    _id: new ObjectId(),
    name: 'subProgram 10',
    status: DRAFT,
    steps: [stepsList[1]._id],
    archivedAt: '2026-08-01T09:00:00.000Z',
  },
  { // 11 archived, published
    _id: new ObjectId(),
    name: 'subProgram 11',
    status: PUBLISHED,
    steps: [stepsList[2]._id],
    archivedAt: '2026-08-01T09:00:00.000Z',
  },
  { // 12 draft, its program is archived
    _id: new ObjectId(),
    name: 'subProgram 12',
    status: DRAFT,
    steps: [stepsList[0]._id],
    archivedAt: '2026-08-01T09:00:00.000Z',
  },
  { // 13 published, on site step, no price version yet
    _id: new ObjectId(),
    name: 'subProgram 13',
    status: PUBLISHED,
    steps: [stepsList[0]._id],
    hourlyPaymentPlans: [
      { _id: hourlyPaymentPlanId, name: 'Plan A', prices: [{ step: stepsList[0]._id, hourlyAmount: 40 }] },
    ],
  },
  { // 14 draft, e-learning - to be published on program 3, where subProgram 11 is already archived+published
    _id: new ObjectId(),
    name: 'subProgram 14',
    status: DRAFT,
    steps: [stepsList[1]._id],
  },
  { // 15 archived, published, e-learning - the previously active e-learning subProgram of program 5
    _id: new ObjectId(),
    name: 'subProgram 15',
    status: PUBLISHED,
    steps: [stepsList[2]._id],
    archivedAt: '2026-08-01T09:00:00.000Z',
  },
  { // 16 published, non-archived, e-learning - the currently active e-learning subProgram of program 5
    _id: new ObjectId(),
    name: 'subProgram 16',
    status: PUBLISHED,
    steps: [stepsList[2]._id],
  },
  { // 17 published, on site step and e-learning step
    _id: new ObjectId(),
    name: 'subProgram 17',
    status: PUBLISHED,
    steps: [stepsList[0]._id, stepsList[2]._id],
  },
];

const programsList = [
  { _id: new ObjectId(), name: 'program 1', subPrograms: [subProgramsList[0]._id, subProgramsList[1]._id] },
  {
    _id: new ObjectId(),
    name: 'program 2',
    subPrograms: [subProgramsList[3]._id, subProgramsList[4]._id],
    image: { publicId: '234', link: 'link' },
    testers: [tester._id],
  },
  {
    _id: new ObjectId(),
    name: 'program 3',
    subPrograms: [subProgramsList[10]._id, subProgramsList[11]._id, subProgramsList[14]._id],
  },
  {
    _id: new ObjectId(),
    name: 'program 4',
    subPrograms: [subProgramsList[12]._id],
    archivedAt: '2026-08-01T09:00:00.000Z',
  },
  {
    _id: new ObjectId(),
    name: 'program 5',
    subPrograms: [subProgramsList[15]._id, subProgramsList[16]._id],
  },
];

const coursesList = [
  {
    _id: new ObjectId(),
    format: 'blended',
    subProgram: subProgramsList[2]._id,
    type: INTRA,
    maxTrainees: 8,
    trainees: [],
    companies: [authCompany._id],
    operationsRepresentative: vendorAdmin._id,
    certificateGenerationMode: GLOBAL,
    trainers: [trainer._id],
    tradeName: 'nom',
  },
  { // e-learning course of program 3, currently pointing to the archived subProgram 11
    _id: new ObjectId(),
    format: 'strictly_e_learning',
    subProgram: subProgramsList[11]._id,
    type: 'inter_b2c',
    trainees: [],
    accessRules: [],
    tradeName: 'program 3',
  },
  { // e-learning course of program 5, currently pointing to the active subProgram 16
    _id: new ObjectId(),
    format: 'strictly_e_learning',
    subProgram: subProgramsList[16]._id,
    type: 'inter_b2c',
    trainees: [],
    accessRules: [],
    tradeName: 'program 5',
  },
  { // course using the hourly payment plan of subProgram 13
    _id: new ObjectId(),
    format: 'blended',
    subProgram: subProgramsList[13]._id,
    type: INTRA,
    trainees: [],
    accessRules: [],
    companies: [authCompany._id],
    operationsRepresentative: vendorAdmin._id,
    tradeName: 'hourly plan',
    expectedBillsCount: 1,
    certificateGenerationMode: MONTHLY,
    maxTrainees: 3,
  },
];

const courseBillsList = [
  {
    _id: new ObjectId(),
    course: coursesList[3]._id,
    companies: [authCompany._id],
    payer: { company: authCompany._id },
    mainFee: { price: 0, count: 1, countUnit: GROUP },
    hourlyPaymentPlan: hourlyPaymentPlanId,
  },
];

const trainerBillId = new ObjectId();

const courseSlotsList = [
  {
    _id: new ObjectId(),
    startDate: '2020-03-10T09:00:00.000Z',
    endDate: '2020-03-10T12:00:00.000Z',
    course: coursesList[0]._id,
    step: stepsList[0]._id,
    trainers: [trainer._id],
  },
  {
    _id: new ObjectId(),
    startDate: '2026-02-26T09:00:00.000Z',
    endDate: '2026-02-26T12:00:00.000Z',
    course: coursesList[0]._id,
    step: stepsList[0]._id,
    trainers: [trainer._id],
    trainerBillings: [{ trainer: trainer._id, trainerBill: trainerBillId }],
  },
];

const trainerBillList = [
  {
    _id: trainerBillId,
    trainer: trainer._id,
    number: '1245',
    status: PAID,
    courseSlots: [courseSlotsList[1]._id],
    amount: 150,
    submittedAt: '2026-03-01T10:00:00.000Z',
  },
];

const populateDB = async () => {
  await deleteNonAuthenticationSeeds();

  await Promise.all([
    Activity.create(activitiesList),
    Card.create(cardsList),
    Course.create(coursesList),
    CourseBill.create(courseBillsList),
    CourseSlot.create(courseSlotsList),
    Program.create(programsList),
    Step.create(stepsList),
    SubProgram.create(subProgramsList),
    User.create([tester, userFromAuthCompany]),
    UserCompany.create(userCompany),
    TrainerBill.create(trainerBillList),
  ]);
};

module.exports = {
  populateDB,
  subProgramsList,
  stepsList,
  activitiesList,
  cardsList,
  tester,
  paymentPlanId,
  hourlyPaymentPlanId,
};
