/* eslint-disable max-len */
const { ObjectId } = require('mongodb');
const has = require('lodash/has');
const get = require('lodash/get');
const { expect } = require('expect');
const sinon = require('sinon');
const SinonMongoose = require('../sinonMongoose');
const CourseHelper = require('../../../src/helpers/courses');
const ExportHelper = require('../../../src/helpers/vendorHistoryExport');
const UtilsHelper = require('../../../src/helpers/utils');
const {
  INTRA,
  INTER_B2B,
  ON_SITE,
  REMOTE,
  E_LEARNING,
  PUBLISHED,
  EXPECTATIONS,
  END_OF_COURSE,
  PAYMENT,
  TRAINING_ORGANISATION_MANAGER,
  VENDOR_ADMIN,
  NO_DATA,
  CHECK,
  DIRECT_DEBIT,
  REFUND,
  ESTIMATED_START_DATE_EDITION,
  WEBAPP,
  MOBILE,
  INTRA_HOLDING,
  SELF_POSITIONNING,
  SINGLE,
  RECEIVED,
  PENDING,
  PAID,
  CANCELLED,
  PRESENT,
  MISSING,
  DRAFT,
  ARCHIVED,
  OPEN_QUESTION,
  SURVEY,
  QUESTION_ANSWER,
  TRANSITION,
  VAEI_COACH,
  ARCHITECT,
  DRIVING,
} = require('../../../src/helpers/constants');
const { CompaniDate } = require('../../../src/helpers/dates/companiDates');
const CourseSlot = require('../../../src/models/CourseSlot');
const Course = require('../../../src/models/Course');
const CourseSmsHistory = require('../../../src/models/CourseSmsHistory');
const QuestionnaireHistory = require('../../../src/models/QuestionnaireHistory');
const Questionnaire = require('../../../src/models/Questionnaire');
const AttendanceSheet = require('../../../src/models/AttendanceSheet');
const CourseBill = require('../../../src/models/CourseBill');
const CourseCreditNote = require('../../../src/models/CourseCreditNote');
const CoursePayment = require('../../../src/models/CoursePayment');
const TrainerPayment = require('../../../src/models/TrainerPayment');
const CourseHistory = require('../../../src/models/CourseHistory');
const ActivityHistory = require('../../../src/models/ActivityHistory');
const DistanceMatrixHelper = require('../../../src/helpers/distanceMatrix');
const UtilsMock = require('../../utilsMock');

describe('exportCourseHistory', () => {
  const traineeList = [
    { _id: new ObjectId(), firstMobileConnectionDate: new Date() },
    { _id: new ObjectId(), firstMobileConnectionDate: new Date() },
    { _id: new ObjectId() },
    { _id: new ObjectId() },
    { _id: new ObjectId() },
  ];
  const activityListIds = [new ObjectId(), new ObjectId(), new ObjectId()];
  const activityHistoryList = [
    { _id: new ObjectId(), user: traineeList[3]._id, activity: activityListIds[0] },
    { _id: new ObjectId(), user: traineeList[3]._id, activity: activityListIds[1] },
    { _id: new ObjectId(), user: traineeList[3]._id, activity: activityListIds[2] },
    { _id: new ObjectId(), user: traineeList[4]._id, activity: activityListIds[2] },
  ];

  const stepList = [
    { _id: new ObjectId(), name: 'étape 1', type: ON_SITE, activities: [] },
    { _id: new ObjectId(), name: 'étape 2', type: REMOTE, activities: [] },
    { _id: new ObjectId(), name: 'étape 3', type: E_LEARNING, activities: activityListIds },
  ];

  const programIdList = [new ObjectId(), new ObjectId()];

  const subProgramList = [
    {
      _id: new ObjectId(),
      name: 'subProgram 1',
      program: { _id: programIdList[0], name: 'Program 1' },
      steps: [stepList[0], stepList[1]],
    },
    {
      _id: new ObjectId(),
      name: 'subProgram 2',
      program: { _id: programIdList[1], name: 'Program 2' },
      steps: [stepList[0], stepList[2]],
    },
  ];
  const trainersList = [
    { _id: new ObjectId(), identity: { firstname: 'Gilles', lastname: 'Formateur' } },
    { _id: new ObjectId(), identity: { firstname: 'Rihanna', lastname: 'Fenty' } },
  ];
  const operationsRepresentative = { _id: new ObjectId(), identity: { firstname: 'Aline', lastname: 'Contact-Com' } };

  const courseIdList = [new ObjectId(), new ObjectId(), new ObjectId(), new ObjectId(), new ObjectId(), new ObjectId()];

  const courseSlotList = [
    { // 0
      _id: new ObjectId(),
      course: courseIdList[0],
      startDate: '2021-05-01T08:00:00.000Z',
      endDate: '2021-05-01T10:00:00.000Z',
      attendances: [{ trainee: traineeList[0]._id, status: PRESENT }, { trainee: traineeList[1]._id, status: MISSING }],
      trainees: [traineeList[0]._id, traineeList[1]._id],
    },
    { // 1
      _id: new ObjectId(),
      course: courseIdList[0],
      startDate: '2021-05-01T14:00:00.000Z',
      endDate: '2021-05-01T16:00:00.000Z',
      attendances: [{ trainee: traineeList[0]._id, status: PRESENT }, { trainee: traineeList[1]._id, status: PRESENT }],
    },
    { // 2
      _id: new ObjectId(),
      course: courseIdList[1],
      startDate: '2021-02-01T08:00:00.000Z',
      endDate: '2021-02-01T10:00:00.000Z',
      attendances: [{ trainee: traineeList[1]._id, status: PRESENT }, { trainee: traineeList[3]._id, status: PRESENT }],
    },
    { // 3
      _id: new ObjectId(),
      course: courseIdList[1],
      startDate: '2021-02-02T08:00:00.000Z',
      endDate: '2021-02-02T10:00:00.000Z',
      attendances: [{ trainee: traineeList[1]._id, status: PRESENT }, { trainee: traineeList[3]._id, status: PRESENT }],
    },
    { // 4
      _id: new ObjectId(),
      course: courseIdList[1],
      step: new ObjectId(),
    },
    { // 5
      _id: new ObjectId(),
      course: courseIdList[4],
      startDate: '2021-02-09T08:00:00.000Z',
      endDate: '2021-02-09T10:00:00.000Z',
      attendances: [{ trainee: traineeList[0]._id, status: PRESENT }],
    },
  ];
  const singleCourseSlotList = [
    { // 0
      _id: new ObjectId(),
      course: courseIdList[5],
      startDate: '2021-02-09T08:00:00.000Z',
      endDate: '2021-02-09T10:00:00.000Z',
      attendances: [{ trainee: traineeList[0]._id, status: PRESENT }],
    },
  ];
  const company = { _id: new ObjectId(), name: 'Test SAS', holding: { name: 'Société mère' } };
  const otherCompany = { _id: new ObjectId(), name: 'Autre structure' };
  const holding = { _id: new ObjectId(), name: 'Société mère' };
  const courseList = [
    // 0
    {
      _id: courseIdList[0],
      type: INTRA,
      companies: [company],
      subProgram: subProgramList[0],
      tradeName: 'Program 1',
      misc: 'group 1',
      trainers: [trainersList[0]],
      operationsRepresentative,
      contact: operationsRepresentative,
      trainees: [traineeList[0], traineeList[1], traineeList[2]],
      slotsToPlan: [],
      slots: [courseSlotList[0], courseSlotList[1]],
      expectedBillsCount: 2,
      archivedAt: '2024-07-07T22:00:00.000Z',
      createdAt: '2018-01-07T17:33:55.000Z',
      prices: [{ global: 3000, company: company._id }],
      billingPurchaseList: [
        { billingItem: { name: 'Frais de formateur' }, price: 20, count: 1 },
        { billingItem: { name: 'Support pédagogique' }, price: 15, count: 2 },
        { billingItem: { name: 'Frais de formateur' }, price: 5, count: 2 },
      ],
      bills: [
        {
          course: courseIdList[0],
          mainFee: { price: 120, count: 1 },
          companies: [company],
          payer: { name: 'APA Paris' },
          billedAt: '2022-03-08T00:00:00.000Z',
          number: 'FACT-00001',
          courseCreditNote: { courseBill: new ObjectId() },
          coursePayments: [{ netInclTaxes: 10, nature: PAYMENT, status: RECEIVED }],
        },
        {
          course: courseIdList[0],
          mainFee: { price: 120, count: 1 },
          companies: [company],
          payer: { name: 'APA Paris' },
          billedAt: '2022-03-08T00:00:00.000Z',
          number: 'FACT-00002',
          courseCreditNote: null,
          vat: 10,
          coursePayments: [{ netInclTaxes: 110, nature: PAYMENT, status: RECEIVED }],
        },
      ],
    },
    // 1
    {
      _id: courseIdList[1],
      type: INTER_B2B,
      companies: [company, otherCompany],
      subProgram: subProgramList[1],
      tradeName: 'Program 2',
      misc: 'group 2',
      estimatedStartDate: '2019-01-01T08:00:00',
      trainers: [trainersList[0], trainersList[1]],
      operationsRepresentative,
      contact: operationsRepresentative,
      trainees: [traineeList[3], traineeList[4]],
      slotsToPlan: [courseSlotList[4]],
      slots: [courseSlotList[2], courseSlotList[3]],
      createdAt: '2018-01-07T17:33:55.000Z',
      prices: [{ global: 2500, trainerFees: 250, company: otherCompany._id }],
      bills: [
        {
          course: courseIdList[1],
          mainFee: { price: 1200, count: 1 },
          companies: [company],
          payer: { name: 'APA Paris' },
          billedAt: '2022-03-08T00:00:00.000Z',
          number: 'FACT-00003',
          courseCreditNote: { courseBill: new ObjectId() },
          coursePayments: [{ netInclTaxes: 10, nature: PAYMENT, status: RECEIVED }],
        },
        {
          course: courseIdList[1],
          mainFee: { price: 120, count: 1 },
          companies: [company],
          payer: { name: 'APA Paris' },
          billedAt: '2022-03-08T00:00:00.000Z',
          number: 'FACT-00004',
          courseCreditNote: null,
          coursePayments: [{ netInclTaxes: 10, nature: PAYMENT, status: RECEIVED }],
        },
        {
          course: courseIdList[1],
          mainFee: { price: 120, count: 1 },
          companies: [otherCompany],
          payer: { name: 'APA Paris' },
          billedAt: '2022-03-08T00:00:00.000Z',
          number: 'FACT-00005',
          courseCreditNote: null,
          coursePayments: [{ netInclTaxes: 110, nature: PAYMENT, status: PENDING }],
        },
      ],
    },
    // 2
    {
      _id: courseIdList[2],
      type: INTRA_HOLDING,
      holding,
      companies: [],
      subProgram: subProgramList[1],
      tradeName: 'Program 2',
      misc: 'group 3',
      estimatedStartDate: '2022-01-01T08:00:00',
      trainers: [trainersList[0]],
      operationsRepresentative,
      contact: operationsRepresentative,
      trainees: [],
      slotsToPlan: [],
      slots: [],
      bills: [],
      createdAt: '2018-01-07T17:33:55.000Z',
    },
    // 3
    {
      _id: courseIdList[3],
      type: INTRA,
      companies: [company],
      subProgram: subProgramList[0],
      tradeName: 'Program 1',
      misc: 'group 1',
      trainers: [trainersList[0]],
      operationsRepresentative,
      contact: operationsRepresentative,
      trainees: [traineeList[0], traineeList[1], traineeList[2]],
      slotsToPlan: [],
      slots: [],
      expectedBillsCount: 3,
      createdAt: '2018-01-07T17:33:55.000Z',
      bills: [
        {
          course: courseIdList[3],
          mainFee: { price: 120, count: 1 },
          companies: [company],
          payer: { name: 'APA Paris' },
          billedAt: '2022-03-08T00:00:00.000Z',
          number: 'FACT-00010',
          courseCreditNote: { courseBill: new ObjectId() },
          coursePayments: [{ netInclTaxes: 10, nature: PAYMENT, status: RECEIVED }],
        },
        {
          course: courseIdList[3],
          mainFee: { price: 120, count: 1 },
          companies: [company],
          payer: { name: 'APA Paris' },
          billedAt: '2022-03-08T00:00:00.000Z',
          number: 'FACT-00011',
          courseCreditNote: null,
          coursePayments: [{ netInclTaxes: 110, nature: PAYMENT, status: RECEIVED }],
        },
        {
          course: courseIdList[3],
          mainFee: { price: 200, count: 1 },
          companies: [company],
          payer: { name: 'Compani Test' },
          billedAt: '2022-03-08T00:00:00.000Z',
          number: 'FACT-00012',
          courseCreditNote: null,
        },
        {
          course: courseIdList[3],
          mainFee: { price: 120, count: 2 },
          companies: [company],
          payer: { name: 'Alenvi' },
          billedAt: '2022-03-08T00:00:00.000Z',
          number: 'FACT-00013',
          courseCreditNote: null,
          coursePayments: [{ netInclTaxes: 10, nature: PAYMENT, status: RECEIVED }],
        },
        { // non-validated invoice
          course: courseIdList[3],
          mainFee: { price: 120, count: 2 },
          companies: [company],
          payer: { name: 'Test' },
          courseCreditNote: null,
          coursePayments: [],
        },
      ],
    },
    // 4
    {
      _id: courseIdList[4],
      type: INTER_B2B,
      companies: [otherCompany],
      subProgram: subProgramList[0],
      tradeName: 'Program 1',
      misc: 'group 1',
      createdAt: '2018-01-07T17:33:55.000Z',
      trainers: [trainersList[0]],
      operationsRepresentative,
      contact: operationsRepresentative,
      trainees: [traineeList[0], traineeList[1]],
      slotsToPlan: [],
      slots: [courseSlotList[5]],
      expectedBillsCount: 2,
      bills: [
        {
          course: courseIdList[4],
          mainFee: { price: 120, count: 1 },
          companies: [company],
          payer: { name: 'APA Paris' },
          billedAt: '2022-03-08T00:00:00.000Z',
          number: 'FACT-00010',
          courseCreditNote: null,
          coursePayments: [{ netInclTaxes: 10, nature: PAYMENT, status: RECEIVED }],
        },
      ],
    },
  ];

  const singleCourseList = [
    { // 0
      _id: courseIdList[5],
      type: SINGLE,
      companies: [company],
      subProgram: subProgramList[0],
      tradeName: 'Program 1',
      misc: 'Trainee 1',
      trainers: [trainersList[0]],
      operationsRepresentative,
      contact: operationsRepresentative,
      trainees: [traineeList[0]],
      slotsToPlan: [],
      slots: [singleCourseSlotList[0]],
      expectedBillsCount: 3,
      createdAt: '2018-01-07T17:33:55.000Z',
      bills: [
        {
          course: courseIdList[5],
          mainFee: { price: 120, count: 1 },
          companies: [company],
          payer: { name: 'APA Paris' },
          billedAt: '2022-03-08T00:00:00.000Z',
          number: 'FACT-00010',
          courseCreditNote: { courseBill: new ObjectId() },
          coursePayments: [{ netInclTaxes: 10, nature: PAYMENT, status: RECEIVED }],
        },
        {
          course: courseIdList[5],
          mainFee: { price: 120, count: 1 },
          companies: [company],
          payer: { name: 'APA Paris' },
          billedAt: '2022-03-08T00:00:00.000Z',
          number: 'FACT-00011',
          courseCreditNote: null,
          coursePayments: [{ netInclTaxes: 110, nature: PAYMENT, status: RECEIVED }],
        },
        {
          course: courseIdList[5],
          mainFee: { price: 200, count: 1 },
          companies: [company],
          payer: { name: 'Compani Test' },
          billedAt: '2022-03-08T00:00:00.000Z',
          number: 'FACT-00012',
          courseCreditNote: null,
        },
        { // non-validated invoice
          course: courseIdList[5],
          mainFee: { price: 0, count: 1 },
          companies: [company],
          payer: { name: 'Test' },
          courseCreditNote: null,
          coursePayments: [],
        },
      ],
    },
  ];

  const questionnaireList = [
    { _id: new ObjectId(), type: EXPECTATIONS, name: 'attentes', status: PUBLISHED },
    { _id: new ObjectId(), type: END_OF_COURSE, name: 'satisfaction', status: PUBLISHED },
  ];
  const questionnaireHistoriesList = [
    { _id: new ObjectId(), course: courseList[0]._id, user: traineeList[0]._id, questionnaire: questionnaireList[0] },
    { _id: new ObjectId(), course: courseList[0]._id, user: traineeList[0]._id, questionnaire: questionnaireList[1] },
    { _id: new ObjectId(), course: courseList[0]._id, user: traineeList[1]._id, questionnaire: questionnaireList[1] },
    { _id: new ObjectId(), course: courseList[0]._id, user: traineeList[2]._id, questionnaire: questionnaireList[0] },
    { _id: new ObjectId(), course: courseList[1]._id, user: traineeList[3]._id, questionnaire: questionnaireList[0] },
    { _id: new ObjectId(), course: courseList[1]._id, user: traineeList[3]._id, questionnaire: questionnaireList[1] },
  ];
  const estimatedStartDateHistoriesList = [
    {
      _id: new ObjectId(),
      course: courseList[1]._id,
      update: { estimatedStartDate: { to: '2019-01-01T08:00:00.000Z' } },
    },
    {
      _id: new ObjectId(),
      course: courseList[2]._id,
      update: { estimatedStartDate: { to: '2021-12-01T10:00:00.000Z' } },
    },
  ];

  const credentials = { company: { _id: new ObjectId() }, role: { vendor: { name: TRAINING_ORGANISATION_MANAGER } } };

  let findCourseSlot;
  let findCourse;
  let groupSlotsByDate;
  let getTotalDurationForExport;
  let findCourseSmsHistory;
  let findAttendanceSheet;
  let findQuestionnaireHistory;
  let findCourseHistory;
  let findActivityHistory;
  let formatPrice;

  beforeEach(() => {
    findCourseSlot = sinon.stub(CourseSlot, 'find');
    findCourse = sinon.stub(Course, 'find');
    groupSlotsByDate = sinon.stub(CourseHelper, 'groupSlotsByDate');
    getTotalDurationForExport = sinon.stub(UtilsHelper, 'getTotalDurationForExport');
    findCourseSmsHistory = sinon.stub(CourseSmsHistory, 'find');
    findAttendanceSheet = sinon.stub(AttendanceSheet, 'find');
    findQuestionnaireHistory = sinon.stub(QuestionnaireHistory, 'find');
    findCourseHistory = sinon.stub(CourseHistory, 'find');
    findActivityHistory = sinon.stub(ActivityHistory, 'find');
    formatPrice = sinon.stub(UtilsHelper, 'formatPrice');
  });

  afterEach(() => {
    findCourseSlot.restore();
    findCourse.restore();
    groupSlotsByDate.restore();
    getTotalDurationForExport.restore();
    findCourseSmsHistory.restore();
    findAttendanceSheet.restore();
    findQuestionnaireHistory.restore();
    findCourseHistory.restore();
    findActivityHistory.restore();
    formatPrice.restore();
  });

  it('should return an empty array if no course', async () => {
    findCourseSlot.returns(SinonMongoose.stubChainedQueries(courseSlotList, ['lean']));
    findCourse.returns(SinonMongoose.stubChainedQueries([], ['select', 'populate', 'lean']));

    const result = await ExportHelper.exportCourseHistory('2021-01-14T23:00:00.000Z', '2022-01-20T22:59:59.000Z', credentials, [INTRA, INTRA_HOLDING, INTER_B2B]);

    expect(result).toEqual([[NO_DATA]]);
    SinonMongoose.calledOnceWithExactly(
      findCourseSlot,
      [
        {
          query: 'find',
          args: [{ startDate: { $lte: '2022-01-20T22:59:59.000Z' }, endDate: { $gte: '2021-01-14T23:00:00.000Z' } }],
        },
        { query: 'lean' },
      ]
    );
    SinonMongoose.calledOnceWithExactly(
      findCourse,
      [
        {
          query: 'find',
          args: [{
            $or: [
              { _id: { $in: courseSlotList.map(slot => slot.course) } },
              {
                estimatedStartDate: { $lte: '2022-01-20T22:59:59.000Z', $gte: '2021-01-14T23:00:00.000Z' },
                archivedAt: { $exists: false },
              },
            ],
            type: { $in: [INTRA, INTRA_HOLDING, INTER_B2B] },
          }],
        },
        { query: 'select', args: ['_id type misc estimatedStartDate expectedBillsCount archivedAt createdAt prices tradeName billingPurchaseList'] },
        {
          query: 'populate',
          args: [{
            path: 'companies',
            select: 'name',
            populate: { path: 'holding', populate: { path: 'holding', select: 'name' } },
          }],
        },
        { query: 'populate', args: [{ path: 'holding', select: 'name' }] },
        {
          query: 'populate',
          args: [
            {
              path: 'subProgram',
              select: 'name steps program',
              populate: [
                { path: 'program', select: 'name' },
                { path: 'steps', select: 'type activities durationCountedPerTrainer' },
              ],
            }],
        },
        { query: 'populate', args: [{ path: 'trainers', select: 'identity' }] },
        { query: 'populate', args: [{ path: 'operationsRepresentative', select: 'identity' }] },
        { query: 'populate', args: [{ path: 'contact', select: 'identity' }] },
        {
          query: 'populate',
          args: [{
            path: 'slots',
            select: 'attendances startDate endDate trainees trainers step',
            populate: [
              {
                path: 'attendances',
                options: {
                  isVendorUser: [TRAINING_ORGANISATION_MANAGER, VENDOR_ADMIN]
                    .includes(get(credentials, 'role.vendor.name')),
                },
              },
              { path: 'step', select: 'durationCountedPerTrainer' },
            ],
          }],
        },
        { query: 'populate', args: [{ path: 'slotsToPlan', select: '_id' }] },
        { query: 'populate', args: [{ path: 'trainees', select: 'firstMobileConnectionDate' }] },
        { query: 'populate', args: [{ path: 'billingPurchaseList', populate: { path: 'billingItem', select: 'name' } }] },
        {
          query: 'populate',
          args: [{
            path: 'bills',
            select: 'payer billedAt mainFee billingPurchaseList vat companies',
            options: { isVendorUser: has(credentials, 'role.vendor') },
            populate: [
              { path: 'payer.fundingOrganisation', select: 'name' },
              { path: 'payer.company', select: 'name' },
              { path: 'courseCreditNote', options: { isVendorUser: !!get(credentials, 'role.vendor') }, select: '_id' },
              {
                path: 'coursePayments',
                select: 'netInclTaxes nature status',
                options: { isVendorUser: !!get(credentials, 'role.vendor') },
              },
            ],
          }],
        },
        { query: 'lean' },
      ]
    );
    sinon.assert.notCalled(groupSlotsByDate);
    sinon.assert.notCalled(getTotalDurationForExport);
    sinon.assert.notCalled(findQuestionnaireHistory);
    sinon.assert.notCalled(findCourseSmsHistory);
    sinon.assert.notCalled(findAttendanceSheet);
    sinon.assert.notCalled(findCourseHistory);
    sinon.assert.notCalled(findActivityHistory);
    sinon.assert.notCalled(formatPrice);
  });

  it('should return an array with the header and 4 rows (NOT SINGLE COURSES)', async () => {
    findCourseSlot.returns(SinonMongoose.stubChainedQueries(courseSlotList, ['lean']));
    findCourse.returns(SinonMongoose.stubChainedQueries(courseList, ['select', 'populate', 'lean']));
    findQuestionnaireHistory.returns(
      SinonMongoose.stubChainedQueries(questionnaireHistoriesList, ['select', 'populate', 'setOptions', 'lean'])
    );
    findCourseHistory.returns(SinonMongoose.stubChainedQueries(estimatedStartDateHistoriesList));
    groupSlotsByDate.onCall(0).returns([[courseSlotList[0], courseSlotList[1]]]);
    groupSlotsByDate.onCall(1).returns([[courseSlotList[2]], [courseSlotList[3]]]);
    groupSlotsByDate.onCall(2).returns([]);
    groupSlotsByDate.onCall(3).returns([]);
    groupSlotsByDate.onCall(4).returns([[courseSlotList[5]]]);
    getTotalDurationForExport.onCall(0).returns('4,00');
    getTotalDurationForExport.onCall(1).returns('4,00');
    getTotalDurationForExport.onCall(2).returns('0,00');
    getTotalDurationForExport.onCall(3).returns('0,00');
    getTotalDurationForExport.onCall(4).returns('2,00');
    findCourseSmsHistory.returns(SinonMongoose.stubChainedQueries(
      [{ course: courseList[0]._id }, { course: courseList[0]._id }, { course: courseList[1]._id }],
      ['select', 'lean']
    ));
    findAttendanceSheet.returns(SinonMongoose.stubChainedQueries(
      [{ course: courseList[0]._id }],
      ['select', 'setOptions', 'lean']
    ));
    findActivityHistory.onCall(0).returns(SinonMongoose.stubChainedQueries([], ['lean']));
    findActivityHistory.onCall(1).returns(SinonMongoose.stubChainedQueries(activityHistoryList, ['lean']));
    findActivityHistory.onCall(2).returns(SinonMongoose.stubChainedQueries([], ['lean']));
    findActivityHistory.onCall(3).returns(SinonMongoose.stubChainedQueries([], ['lean']));
    findActivityHistory.onCall(4).returns(SinonMongoose.stubChainedQueries([], ['lean']));
    findActivityHistory.onCall(5).returns(SinonMongoose.stubChainedQueries([], ['lean']));
    formatPrice.onCall(0).returns('3000,00 €');
    formatPrice.onCall(1).returns('2500,00 €');
    formatPrice.onCall(2).returns('250,00 €');

    const result = await ExportHelper
      .exportCourseHistory('2021-01-14T23:00:00.000Z', '2022-01-20T22:59:59.000Z', credentials, [INTRA, INTRA_HOLDING, INTER_B2B]);

    expect(result).toEqual([
      [
        'Identifiant',
        'Type',
        'Payeur',
        'Structure',
        'Société mère',
        'Nom commercial',
        'Programme',
        'Id programme',
        'Sous-Programme',
        'Infos complémentaires',
        'Intervenant·es',
        'Début de formation',
        'Fin de formation',
        'Chargé des opérations',
        'Contact pour la formation',
        'Nombre d\'inscrits',
        'Nombre de dates',
        'Nombre de créneaux',
        'Nombre de créneaux à planifier',
        'Durée Totale',
        'Nombre de SMS envoyés',
        'Nombre de personnes connectées à l\'app',
        'Complétion eLearning moyenne',
        'Nombre de réponses au questionnaire de recueil des attentes',
        'Nombre de réponses au questionnaire de satisfaction',
        'Date de démarrage souhaitée',
        'Première date de démarrage souhaitée',
        'Nombre de feuilles d\'émargement chargées',
        'Nombre de présences',
        'Nombre d\'absences',
        'Nombre d\'émargements non remplis',
        'Nombre de stagiaires non prévus',
        'Nombre de présences non prévues',
        'Avancement',
        'Archivée',
        'Date d\'archivage',
        'Prix de la formation',
        'Détail du prix',
        'Nombre de factures validées',
        'Nombre de factures attendues',
        'Facturée',
        'Montant à facturer HT',
        'Montant facturé HT',
        'Montant facturé TTC',
        'Montant réglé',
        'Solde',
        'Frais de formateur',
        'Support pédagogique',
        'Marge brute (€)',
        'Marge brute (%)',
        'Date de création',
      ],
      [
        courseList[0]._id,
        'Intra',
        'APA Paris',
        'Test SAS',
        'Société mère',
        'Program 1',
        'Program 1',
        programIdList[0],
        'subProgram 1',
        'group 1',
        'Gilles FORMATEUR',
        '01/05/2021',
        '01/05/2021',
        'Aline CONTACT-COM',
        'Aline CONTACT-COM',
        3,
        1,
        2,
        0,
        '4,00',
        2,
        2,
        '0,00',
        2,
        2,
        '',
        '',
        1,
        3,
        1,
        1,
        0,
        0,
        '1,00',
        'Oui',
        '08/07/2024',
        '3000,00',
        '3000,00 €',
        1,
        2,
        'Non',
        '',
        '120,00',
        '132,00',
        '110,00',
        '-22,00',
        '30,00',
        '30,00',
        '2960,00',
        '98,67',
        '07/01/2018',
      ],
      [
        courseList[1]._id,
        'Inter B2B',
        'APA Paris',
        'Autre structure,Test SAS',
        'Société mère',
        'Program 2',
        'Program 2',
        programIdList[1],
        'subProgram 2',
        'group 2',
        'Gilles FORMATEUR, Rihanna FENTY',
        '01/02/2021',
        '',
        'Aline CONTACT-COM',
        'Aline CONTACT-COM',
        2,
        2,
        2,
        1,
        '4,00',
        1,
        0,
        '0,67',
        1,
        1,
        '01/01/2019',
        '01/01/2019',
        0,
        2,
        0,
        2,
        1,
        2,
        '0,67',
        'Non',
        '',
        '2750,00',
        '\nAutre structure: 2500,00 € (+ frais gestion: 250,00 €)',
        2,
        6,
        'Non',
        '',
        '240,00',
        '240,00',
        '10,00',
        '-230,00',
        '0,00',
        '0,00',
        '2750,00',
        '100,00',
        '07/01/2018',
      ],
      [
        courseList[2]._id,
        'Intra société mère',
        '',
        '',
        'Société mère',
        'Program 2',
        'Program 2',
        programIdList[1],
        'subProgram 2',
        'group 3',
        'Gilles FORMATEUR',
        '',
        '',
        'Aline CONTACT-COM',
        'Aline CONTACT-COM',
        0,
        0,
        0,
        0,
        '0,00',
        0,
        0,
        '0,00',
        0,
        0,
        '01/01/2022',
        '01/12/2021',
        0,
        0,
        0,
        0,
        0,
        0,
        '',
        'Non',
        '',
        '0,00',
        '',
        0,
        0,
        'Non',
        '',
        '',
        '',
        '',
        '',
        '0,00',
        '0,00',
        '',
        '',
        '07/01/2018',
      ],
      [
        courseList[3]._id,
        'Intra',
        'Alenvi,APA Paris,Compani Test',
        'Test SAS',
        'Société mère',
        'Program 1',
        'Program 1',
        programIdList[0],
        'subProgram 1',
        'group 1',
        'Gilles FORMATEUR',
        '',
        '',
        'Aline CONTACT-COM',
        'Aline CONTACT-COM',
        3,
        0,
        0,
        0,
        '0,00',
        0,
        2,
        '0,00',
        0,
        0,
        '',
        '',
        0,
        0,
        0,
        0,
        0,
        0,
        '',
        'Non',
        '',
        '0,00',
        '',
        3,
        3,
        'Oui',
        '240,00',
        '560,00',
        '560,00',
        '120,00',
        '-440,00',
        '0,00',
        '0,00',
        '',
        '',
        '07/01/2018',
      ],
      [
        courseList[4]._id,
        'Inter B2B',
        'APA Paris',
        'Autre structure',
        '',
        'Program 1',
        'Program 1',
        programIdList[0],
        'subProgram 1',
        'group 1',
        'Gilles FORMATEUR',
        '09/02/2021',
        '09/02/2021',
        'Aline CONTACT-COM',
        'Aline CONTACT-COM',
        2,
        1,
        1,
        0,
        '2,00',
        0,
        2,
        '0,00',
        0,
        0,
        '',
        '',
        0,
        1,
        0,
        1,
        0,
        0,
        '1,00',
        'Non',
        '',
        '0,00',
        '',
        1,
        3,
        'Non',
        '',
        '120,00',
        '120,00',
        '10,00',
        '-110,00',
        '0,00',
        '0,00',
        '',
        '',
        '07/01/2018',
      ],
    ]);
    SinonMongoose.calledOnceWithExactly(
      findCourseSlot,
      [
        {
          query: 'find',
          args: [{ startDate: { $lte: '2022-01-20T22:59:59.000Z' }, endDate: { $gte: '2021-01-14T23:00:00.000Z' } }],
        },
        { query: 'lean' },
      ]
    );
    SinonMongoose.calledOnceWithExactly(
      findCourse,
      [
        {
          query: 'find',
          args: [{
            $or: [
              { _id: { $in: courseSlotList.map(slot => slot.course) } },
              {
                estimatedStartDate: { $lte: '2022-01-20T22:59:59.000Z', $gte: '2021-01-14T23:00:00.000Z' },
                archivedAt: { $exists: false },
              },
            ],
            type: { $in: [INTRA, INTRA_HOLDING, INTER_B2B] },
          }],
        },
        { query: 'select', args: ['_id type misc estimatedStartDate expectedBillsCount archivedAt createdAt prices tradeName billingPurchaseList'] },
        {
          query: 'populate',
          args: [{
            path: 'companies',
            select: 'name',
            populate: { path: 'holding', populate: { path: 'holding', select: 'name' } },
          }],
        },
        { query: 'populate', args: [{ path: 'holding', select: 'name' }] },
        {
          query: 'populate',
          args: [
            {
              path: 'subProgram',
              select: 'name steps program',
              populate: [
                { path: 'program', select: 'name' },
                { path: 'steps', select: 'type activities durationCountedPerTrainer' },
              ],
            }],
        },
        { query: 'populate', args: [{ path: 'trainers', select: 'identity' }] },
        { query: 'populate', args: [{ path: 'operationsRepresentative', select: 'identity' }] },
        { query: 'populate', args: [{ path: 'contact', select: 'identity' }] },
        {
          query: 'populate',
          args: [{
            path: 'slots',
            select: 'attendances startDate endDate trainees trainers step',
            populate: [
              {
                path: 'attendances',
                options: {
                  isVendorUser: [TRAINING_ORGANISATION_MANAGER, VENDOR_ADMIN]
                    .includes(get(credentials, 'role.vendor.name')),
                },
              },
              { path: 'step', select: 'durationCountedPerTrainer' },
            ],
          }],
        },
        { query: 'populate', args: [{ path: 'slotsToPlan', select: '_id' }] },
        { query: 'populate', args: [{ path: 'trainees', select: 'firstMobileConnectionDate' }] },
        { query: 'populate', args: [{ path: 'billingPurchaseList', populate: { path: 'billingItem', select: 'name' } }] },
        {
          query: 'populate',
          args: [{
            path: 'bills',
            select: 'payer billedAt mainFee billingPurchaseList vat companies',
            options: { isVendorUser: has(credentials, 'role.vendor') },
            populate: [
              { path: 'payer.fundingOrganisation', select: 'name' },
              { path: 'payer.company', select: 'name' },
              { path: 'courseCreditNote', options: { isVendorUser: !!get(credentials, 'role.vendor') }, select: '_id' },
              {
                path: 'coursePayments',
                select: 'netInclTaxes nature status',
                options: { isVendorUser: !!get(credentials, 'role.vendor') },
              },
            ],
          }],
        },
        { query: 'lean' },
      ]
    );
    SinonMongoose.calledOnceWithExactly(
      findQuestionnaireHistory,
      [
        { query: 'find', args: [{ course: { $in: courseIdList.slice(0, 5) } }] },
        { query: 'select', args: ['course questionnaire'] },
        { query: 'populate', args: [{ path: 'questionnaire', select: 'type' }] },
        { query: 'setOptions', args: [{ isVendorUser: true }] },
        { query: 'lean' },
      ]
    );
    SinonMongoose.calledOnceWithExactly(
      findCourseSmsHistory,
      [
        { query: 'find', args: [{ course: { $in: courseIdList.slice(0, 5) } }] },
        { query: 'select', args: ['course'] },
        { query: 'lean' },
      ]
    );
    SinonMongoose.calledOnceWithExactly(
      findAttendanceSheet,
      [
        { query: 'find', args: [{ course: { $in: courseIdList.slice(0, 5) } }] },
        { query: 'select', args: ['course'] },
        {
          query: 'setOptions',
          args: [{
            isVendorUser: [TRAINING_ORGANISATION_MANAGER, VENDOR_ADMIN]
              .includes(get(credentials, 'role.vendor.name')),
          }],
        },
        { query: 'lean' },
      ]
    );
    sinon.assert.calledOnceWithExactly(
      findCourseHistory,
      {
        course: { $in: courseIdList.slice(0, 5) },
        action: ESTIMATED_START_DATE_EDITION,
        update: { estimatedStartDate: { from: '' } },
      },
      { course: 1, update: 1 }
    );
    sinon.assert.calledWithExactly(
      findActivityHistory,
      { $and: [{ activity: { $in: [] }, user: { $in: [traineeList[0]._id, traineeList[1]._id, traineeList[2]._id] } }] }
    );
    sinon.assert.calledWithExactly(
      findActivityHistory,
      { $and: [{ activity: { $in: activityListIds }, user: { $in: [traineeList[3]._id, traineeList[4]._id] } }] }
    );
    sinon.assert.calledWithExactly(
      findActivityHistory,
      { $and: [{ activity: { $in: activityListIds }, user: { $in: [] } }] }
    );
    sinon.assert.calledWithExactly(
      findActivityHistory,
      { $and: [{ activity: { $in: [] }, user: { $in: [traineeList[0]._id, traineeList[1]._id, traineeList[2]._id] } }] }
    );
    sinon.assert.calledWithExactly(
      findActivityHistory,
      { $and: [{ activity: { $in: [] }, user: { $in: [traineeList[0]._id, traineeList[1]._id] } }] }
    );
    sinon.assert.calledWithExactly(groupSlotsByDate.getCall(0), courseList[0].slots);
    sinon.assert.calledWithExactly(groupSlotsByDate.getCall(1), courseList[1].slots);
    sinon.assert.calledWithExactly(groupSlotsByDate.getCall(2), courseList[2].slots);
    sinon.assert.calledWithExactly(groupSlotsByDate.getCall(3), courseList[3].slots);
    sinon.assert.calledWithExactly(groupSlotsByDate.getCall(4), courseList[4].slots);
    sinon.assert.calledWithExactly(getTotalDurationForExport.getCall(0), courseList[0].slots);
    sinon.assert.calledWithExactly(getTotalDurationForExport.getCall(1), courseList[1].slots);
    sinon.assert.calledWithExactly(getTotalDurationForExport.getCall(2), courseList[2].slots);
    sinon.assert.calledWithExactly(getTotalDurationForExport.getCall(3), courseList[3].slots);
    sinon.assert.calledWithExactly(getTotalDurationForExport.getCall(4), courseList[4].slots);
    sinon.assert.calledWithExactly(formatPrice.getCall(0), 3000);
    sinon.assert.calledWithExactly(formatPrice.getCall(1), 2500);
    sinon.assert.calledWithExactly(formatPrice.getCall(2), 250);
  });

  it('should return an array with the header and 4 rows (SINGLE COURSES)', async () => {
    findCourseSlot.returns(SinonMongoose.stubChainedQueries(singleCourseSlotList, ['lean']));
    findCourse.returns(SinonMongoose.stubChainedQueries(singleCourseList, ['select', 'populate', 'lean']));
    findQuestionnaireHistory.returns(SinonMongoose.stubChainedQueries([], ['select', 'populate', 'setOptions', 'lean']));
    findCourseHistory.returns(SinonMongoose.stubChainedQueries([]));
    groupSlotsByDate.returns([singleCourseSlotList]);
    getTotalDurationForExport.returns('2,00');
    findCourseSmsHistory.returns(SinonMongoose.stubChainedQueries([], ['select', 'lean']));
    findAttendanceSheet.returns(SinonMongoose.stubChainedQueries([], ['select', 'setOptions', 'lean']));
    findActivityHistory.returns(SinonMongoose.stubChainedQueries([], ['lean']));

    const result = await ExportHelper
      .exportCourseHistory('2021-01-14T23:00:00.000Z', '2022-01-20T22:59:59.000Z', credentials, [SINGLE]);

    expect(result).toEqual([
      [
        'Identifiant',
        'Type',
        'Payeur',
        'Structure',
        'Société mère',
        'Nom commercial',
        'Programme',
        'Id programme',
        'Sous-Programme',
        'Infos complémentaires',
        'Intervenant·es',
        'Début de formation',
        'Fin de formation',
        'Chargé des opérations',
        'Contact pour la formation',
        'Nombre d\'inscrits',
        'Nombre de dates',
        'Nombre de créneaux',
        'Nombre de créneaux à planifier',
        'Durée Totale',
        'Nombre de SMS envoyés',
        'Nombre de personnes connectées à l\'app',
        'Complétion eLearning moyenne',
        'Nombre de réponses au questionnaire de recueil des attentes',
        'Nombre de réponses au questionnaire de satisfaction',
        'Date de démarrage souhaitée',
        'Première date de démarrage souhaitée',
        'Nombre de feuilles d\'émargement chargées',
        'Nombre de présences',
        'Nombre d\'absences',
        'Nombre d\'émargements non remplis',
        'Nombre de stagiaires non prévus',
        'Nombre de présences non prévues',
        'Avancement',
        'Archivée',
        'Date d\'archivage',
        'Prix de la formation',
        'Détail du prix',
        'Nombre de factures validées',
        'Nombre de factures attendues',
        'Facturée',
        'Montant à facturer HT',
        'Montant facturé HT',
        'Montant facturé TTC',
        'Montant réglé',
        'Solde',
        'Date de création',
        'Id apprenant·e',
      ],
      [
        singleCourseList[0]._id,
        'Individuelle',
        'APA Paris,Compani Test',
        'Test SAS',
        'Société mère',
        'Program 1',
        'Program 1',
        programIdList[0],
        'subProgram 1',
        'Trainee 1',
        'Gilles FORMATEUR',
        '09/02/2021',
        '09/02/2021',
        'Aline CONTACT-COM',
        'Aline CONTACT-COM',
        1,
        1,
        1,
        0,
        '2,00',
        0,
        1,
        '0,00',
        0,
        0,
        '',
        '',
        0,
        1,
        0,
        0,
        0,
        0,
        '1,00',
        'Non',
        '',
        '0,00',
        '',
        2,
        3,
        'Non',
        '0,00',
        '320,00',
        '320,00',
        '110,00',
        '-210,00',
        '07/01/2018',
        traineeList[0]._id,
      ],
    ]);
    SinonMongoose.calledOnceWithExactly(
      findCourseSlot,
      [
        {
          query: 'find',
          args: [{ startDate: { $lte: '2022-01-20T22:59:59.000Z' }, endDate: { $gte: '2021-01-14T23:00:00.000Z' } }],
        },
        { query: 'lean' },
      ]
    );
    SinonMongoose.calledOnceWithExactly(
      findCourse,
      [
        {
          query: 'find',
          args: [{
            $or: [
              { _id: { $in: [singleCourseList[0]._id] } },
              {
                estimatedStartDate: { $lte: '2022-01-20T22:59:59.000Z', $gte: '2021-01-14T23:00:00.000Z' },
                archivedAt: { $exists: false },
              },
            ],
            type: { $in: [SINGLE] },
          }],
        },
        { query: 'select', args: ['_id type misc estimatedStartDate expectedBillsCount archivedAt createdAt prices tradeName billingPurchaseList'] },
        {
          query: 'populate',
          args: [{
            path: 'companies',
            select: 'name',
            populate: { path: 'holding', populate: { path: 'holding', select: 'name' } },
          }],
        },
        { query: 'populate', args: [{ path: 'holding', select: 'name' }] },
        {
          query: 'populate',
          args: [
            {
              path: 'subProgram',
              select: 'name steps program',
              populate: [
                { path: 'program', select: 'name' },
                { path: 'steps', select: 'type activities durationCountedPerTrainer' },
              ],
            }],
        },
        { query: 'populate', args: [{ path: 'trainers', select: 'identity' }] },
        { query: 'populate', args: [{ path: 'operationsRepresentative', select: 'identity' }] },
        { query: 'populate', args: [{ path: 'contact', select: 'identity' }] },
        {
          query: 'populate',
          args: [{
            path: 'slots',
            select: 'attendances startDate endDate trainees trainers step',
            populate: [
              {
                path: 'attendances',
                options: {
                  isVendorUser: [TRAINING_ORGANISATION_MANAGER, VENDOR_ADMIN]
                    .includes(get(credentials, 'role.vendor.name')),
                },
              },
              { path: 'step', select: 'durationCountedPerTrainer' },
            ],
          }],
        },
        { query: 'populate', args: [{ path: 'slotsToPlan', select: '_id' }] },
        { query: 'populate', args: [{ path: 'trainees', select: 'firstMobileConnectionDate' }] },
        { query: 'populate', args: [{ path: 'billingPurchaseList', populate: { path: 'billingItem', select: 'name' } }] },
        {
          query: 'populate',
          args: [{
            path: 'bills',
            select: 'payer billedAt mainFee billingPurchaseList vat companies',
            options: { isVendorUser: has(credentials, 'role.vendor') },
            populate: [
              { path: 'payer.fundingOrganisation', select: 'name' },
              { path: 'payer.company', select: 'name' },
              { path: 'courseCreditNote', options: { isVendorUser: !!get(credentials, 'role.vendor') }, select: '_id' },
              {
                path: 'coursePayments',
                select: 'netInclTaxes nature status',
                options: { isVendorUser: !!get(credentials, 'role.vendor') },
              },
            ],
          }],
        },
        { query: 'lean' },
      ]
    );
    SinonMongoose.calledOnceWithExactly(
      findQuestionnaireHistory,
      [
        { query: 'find', args: [{ course: { $in: [singleCourseList[0]._id] } }] },
        { query: 'select', args: ['course questionnaire'] },
        { query: 'populate', args: [{ path: 'questionnaire', select: 'type' }] },
        { query: 'setOptions', args: [{ isVendorUser: true }] },
        { query: 'lean' },
      ]
    );
    SinonMongoose.calledOnceWithExactly(
      findCourseSmsHistory,
      [
        { query: 'find', args: [{ course: { $in: [singleCourseList[0]._id] } }] },
        { query: 'select', args: ['course'] },
        { query: 'lean' },
      ]
    );
    SinonMongoose.calledOnceWithExactly(
      findAttendanceSheet,
      [
        { query: 'find', args: [{ course: { $in: [singleCourseList[0]._id] } }] },
        { query: 'select', args: ['course'] },
        {
          query: 'setOptions',
          args: [{
            isVendorUser: [TRAINING_ORGANISATION_MANAGER, VENDOR_ADMIN]
              .includes(get(credentials, 'role.vendor.name')),
          }],
        },
        { query: 'lean' },
      ]
    );
    sinon.assert.calledOnceWithExactly(
      findCourseHistory,
      {
        course: { $in: [singleCourseList[0]._id] },
        action: ESTIMATED_START_DATE_EDITION,
        update: { estimatedStartDate: { from: '' } },
      },
      { course: 1, update: 1 }
    );
    sinon.assert.calledWithExactly(
      findActivityHistory,
      { $and: [{ activity: { $in: [] }, user: { $in: [traineeList[0]._id] } }] }
    );
    sinon.assert.notCalled(formatPrice);
  });
});

describe('exportCourseSlotHistory', () => {
  const courseIdList = [new ObjectId(), new ObjectId(), new ObjectId()];
  const credentials = { role: { vendor: { name: TRAINING_ORGANISATION_MANAGER } } };
  const isVendorUser = [TRAINING_ORGANISATION_MANAGER, VENDOR_ADMIN].includes(get(credentials, 'role.vendor.name'));

  const traineeList = [
    { _id: new ObjectId(), identity: { firstname: 'Paul', lastname: 'Seul' } },
    { _id: new ObjectId(), identity: { firstname: 'Taylor', lastname: 'Swift' } },
    { _id: new ObjectId(), identity: { firstname: 'Austin', lastname: 'Butler' } },
    { _id: new ObjectId(), identity: { firstname: 'Emma', lastname: 'Stone' } },
    { _id: new ObjectId(), identity: { firstname: 'Cole', lastname: 'Palmer' } },
  ];

  const trainers = [
    {
      _id: new ObjectId(),
      identity: { firstname: 'Gilles', lastname: 'FORMATEUR' },
      contact: {
        address: {
          fullAddress: '37 rue de Ponthieu 75008 Paris',
          zipCode: '75008',
          city: 'Paris',
          street: '37 rue de Ponthieu',
          location: { type: 'Point', coordinates: [2.377133, 48.801389] },
        },
      },
    },
    {
      _id: new ObjectId(),
      identity: { firstname: 'Autre', lastname: 'FORMATEUR' },
      contact: {
        address: {
          fullAddress: '12 rue du test 92160 Antony',
          street: '12 rue du test',
          zipCode: '92160',
          city: 'Antony',
          location: { type: 'Point', coordinates: [2.377133, 48.801389] },
        },
      },
    },
    { _id: new ObjectId(), identity: { firstname: 'Cathy', lastname: 'ARCHITECTE' } },
  ];

  const stepList = [
    { _id: new ObjectId(), name: 'étape 1', type: ON_SITE, durationCountedPerTrainer: true },
    { _id: new ObjectId(), name: 'étape 2', type: REMOTE },
    { _id: new ObjectId(), name: 'étape 3', type: E_LEARNING },
  ];

  const courseList = [
    {
      _id: courseIdList[0],
      trainees: [traineeList[0], traineeList[1], traineeList[2]],
      type: INTRA,
      companies: [{ _id: new ObjectId(), name: 'Enbonne Company' }],
      subProgram: { _id: new ObjectId(), program: { _id: new ObjectId(), name: 'Program 1' } },
      misc: 'group 1',
      trainers: [trainers[0]._id],
      tradeName: 'Program 1',
    },
    {
      _id: courseIdList[1],
      trainees: [traineeList[3], traineeList[4]],
      type: INTER_B2B,
      subProgram: { _id: new ObjectId(), program: { _id: new ObjectId(), name: 'Program 2' } },
      companies: [],
      misc: 'group 2',
      trainers: [trainers[0]._id],
      tradeName: 'Program 2',
    },
  ];

  const slotAddress = {
    street: '24 Avenue Daumesnil',
    fullAddress: '24 Avenue Daumesnil 75012 Paris',
    zipCode: '75012',
    city: 'Paris',
    location: { type: 'Point', coordinates: [2.37345, 48.848024] },
  };

  let findCourseSlot;
  let getOrCreateDistanceMatrix;

  beforeEach(() => {
    findCourseSlot = sinon.stub(CourseSlot, 'find');
    getOrCreateDistanceMatrix = sinon.stub(DistanceMatrixHelper, 'getOrCreateDistanceMatrix');
    process.env.COLLECTIVE_STEP_IDS = new ObjectId();
  });

  afterEach(() => {
    findCourseSlot.restore();
    getOrCreateDistanceMatrix.restore();
    process.env.COLLECTIVE_STEP_IDS = '';
  });

  it('should return an empty array if no course slots', async () => {
    findCourseSlot.returns(SinonMongoose.stubChainedQueries([]));

    const result = await ExportHelper
      .exportCourseSlotHistory('2021-01-14T23:00:00.000Z', '2022-01-20T22:59:59.000Z', credentials, [INTRA, INTRA_HOLDING, INTER_B2B]);

    expect(result).toEqual([[NO_DATA]]);
    SinonMongoose.calledOnceWithExactly(
      findCourseSlot,
      [
        {
          query: 'find',
          args: [{ startDate: { $lte: '2022-01-20T22:59:59.000Z' }, endDate: { $gte: '2021-01-14T23:00:00.000Z' } }],
        },
        { query: 'populate', args: [{ path: 'step', select: 'type name durationCountedPerTrainer' }] },
        {
          query: 'populate',
          args: [{
            path: 'course',
            select: 'type trainees misc subProgram companies tradeName rolesPerTrainer',
            match: { type: { $in: [INTRA, INTRA_HOLDING, INTER_B2B] } },
            populate: [
              { path: 'companies', select: 'name' },
              { path: 'trainees', select: 'identity' },
              { path: 'subProgram', select: 'program trainerPriceVersions', populate: [{ path: 'program', select: 'name' }] },
            ],
          }],
        },
        { query: 'populate', args: [{ path: 'attendances', options: { isVendorUser } }] },
        { query: 'populate', args: [{ path: 'trainers', select: 'identity contact' }] },
        {
          query: 'populate',
          args: [{
            path: 'trainerBillings.trainerBill',
            select: 'number',
            populate: { path: 'payment', select: 'status' },
          }],
        },
        { query: 'lean' },
      ]
    );
  });

  it('should return an array with the header and 4 rows (NOT SINGLE COURSES)', async () => {
    const courseSlotList = [
      { // 0
        _id: new ObjectId(),
        course: courseList[0],
        startDate: '2021-05-01T08:00:00.000Z',
        endDate: '2021-05-01T10:00:00.000Z',
        createdAt: '2020-12-12T10:00:00.000Z',
        step: stepList[0],
        address: slotAddress,
        attendances: [{ trainee: traineeList[0]._id, status: PRESENT }, { trainee: traineeList[1]._id, status: MISSING }],
        trainees: [traineeList[0]._id, traineeList[1]._id],
        trainers: [trainers[0]],
      },
      { // 1
        _id: new ObjectId(),
        course: courseList[0],
        startDate: '2021-05-01T14:00:00.000Z',
        endDate: '2021-05-01T16:00:00.000Z',
        createdAt: '2020-12-12T10:00:01.000Z',
        step: stepList[1],
        meetingLink: 'https://meet.google.com',
        attendances: [{ trainee: traineeList[0]._id, status: PRESENT }, { trainee: traineeList[1]._id, status: PRESENT }],
        trainers: [trainers[0]],
      },
      { // 2
        _id: new ObjectId(),
        course: courseList[1],
        startDate: '2021-02-01T08:00:00.000Z',
        endDate: '2021-02-01T10:00:00.000Z',
        createdAt: '2020-12-12T10:00:02.000Z',
        step: stepList[0],
        address: slotAddress,
        attendances: [{ trainee: traineeList[1]._id, status: PRESENT }, { trainee: traineeList[3]._id, status: PRESENT }],
        trainers: [trainers[0], trainers[1]],
      },
      { // 3
        _id: new ObjectId(),
        course: courseList[1],
        startDate: '2021-02-02T08:00:00.000Z',
        endDate: '2021-02-02T10:00:00.000Z',
        createdAt: '2020-12-12T10:00:03.000Z',
        step: stepList[2],
        attendances: [{ trainee: traineeList[1]._id, status: PRESENT }, { trainee: traineeList[3]._id, status: PRESENT }],
        trainers: [trainers[0]],
      },
    ];
    findCourseSlot.returns(SinonMongoose.stubChainedQueries(courseSlotList));
    getOrCreateDistanceMatrix.onCall(0).returns({ distance: 15000, duration: 1200 });
    getOrCreateDistanceMatrix.onCall(1).returns({ distance: 12000, duration: 900 });

    const result = await ExportHelper
      .exportCourseSlotHistory('2021-01-14T23:00:00.000Z', '2022-01-20T22:59:59.000Z', credentials, [INTRA, INTRA_HOLDING, INTER_B2B]);

    expect(result).toEqual([
      [
        'Id Créneau',
        'Id Formation',
        'Formation',
        'Étape',
        'Type',
        'Date de création',
        'Date de début',
        'Date de fin',
        'Durée',
        'Adresse',
        'Nombre de présences',
        'Nombre d\'absences',
        'Durée absences',
        'Nombre de présences non prévues',
        'Nombre d\'émargements non remplis',
        'Nombre d\'apprenants non concernés',
        'Intervenants',
        'Adresse(s) intervenant(s)',
        'Distances',
      ],
      [
        courseSlotList[0]._id,
        courseIdList[0],
        'Enbonne Company - Program 1 - group 1',
        'étape 1',
        'présentiel',
        '12/12/2020 11:00:00',
        '01/05/2021 10:00:00',
        '01/05/2021 12:00:00',
        '2,00',
        '24 Avenue Daumesnil 75012 Paris',
        1,
        1,
        '2,00',
        0,
        0,
        1,
        'Gilles FORMATEUR',
        '37 rue de Ponthieu 75008 Paris',
        '15,00',
      ],
      [
        courseSlotList[1]._id,
        courseIdList[0],
        'Enbonne Company - Program 1 - group 1',
        'étape 2',
        'distanciel',
        '12/12/2020 11:00:01',
        '01/05/2021 16:00:00',
        '01/05/2021 18:00:00',
        '2,00',
        'https://meet.google.com',
        2,
        0,
        '0,00',
        0,
        1,
        0,
        'Gilles FORMATEUR',
        '37 rue de Ponthieu 75008 Paris',
        '',
      ],
      [
        courseSlotList[2]._id,
        courseIdList[1],
        'Program 2 - group 2',
        'étape 1',
        'présentiel',
        '12/12/2020 11:00:02',
        '01/02/2021 09:00:00',
        '01/02/2021 11:00:00',
        '4,00',
        '24 Avenue Daumesnil 75012 Paris',
        1,
        0,
        '0,00',
        1,
        1,
        0,
        'Gilles FORMATEUR, Autre FORMATEUR',
        'Gilles FORMATEUR : 37 rue de Ponthieu 75008 Paris, Autre FORMATEUR : 12 rue du test 92160 Antony',
        'Gilles FORMATEUR : 15,00, Autre FORMATEUR : 12,00',
      ],
      [
        courseSlotList[3]._id,
        courseIdList[1],
        'Program 2 - group 2',
        'étape 3',
        'eLearning',
        '12/12/2020 11:00:03',
        '02/02/2021 09:00:00',
        '02/02/2021 11:00:00',
        '2,00',
        '',
        1,
        0,
        '0,00',
        1,
        1,
        0,
        'Gilles FORMATEUR',
        '37 rue de Ponthieu 75008 Paris',
        '',
      ],
    ]);
    SinonMongoose.calledOnceWithExactly(
      findCourseSlot,
      [
        {
          query: 'find',
          args: [{ startDate: { $lte: '2022-01-20T22:59:59.000Z' }, endDate: { $gte: '2021-01-14T23:00:00.000Z' } }],
        },
        { query: 'populate', args: [{ path: 'step', select: 'type name durationCountedPerTrainer' }] },
        {
          query: 'populate',
          args: [{
            path: 'course',
            select: 'type trainees misc subProgram companies tradeName rolesPerTrainer',
            match: { type: { $in: [INTRA, INTRA_HOLDING, INTER_B2B] } },
            populate: [
              { path: 'companies', select: 'name' },
              { path: 'trainees', select: 'identity' },
              { path: 'subProgram', select: 'program trainerPriceVersions', populate: [{ path: 'program', select: 'name' }] },
            ],
          }],
        },
        { query: 'populate', args: [{ path: 'attendances', options: { isVendorUser } }] },
        { query: 'populate', args: [{ path: 'trainers', select: 'identity contact' }] },
        {
          query: 'populate',
          args: [{
            path: 'trainerBillings.trainerBill',
            select: 'number',
            populate: { path: 'payment', select: 'status' },
          }],
        },
        { query: 'lean' },
      ]
    );
    sinon.assert.calledWithExactly(
      getOrCreateDistanceMatrix.getCall(0),
      { origins: '37 rue de Ponthieu 75008 Paris', destinations: '24 Avenue Daumesnil 75012 Paris', mode: DRIVING }
    );
    sinon.assert.calledWithExactly(
      getOrCreateDistanceMatrix.getCall(1),
      { origins: '12 rue du test 92160 Antony', destinations: '24 Avenue Daumesnil 75012 Paris', mode: DRIVING }
    );
  });

  it('should return an array with the header and 6 rows (SINGLE COURSES)', async () => {
    const collectiveStepId = new ObjectId(process.env.COLLECTIVE_STEP_IDS);
    const collectiveStep = { _id: collectiveStepId, name: 'collectif', type: ON_SITE };

    const slots = [
      { // individual slot (PRESENT)
        _id: new ObjectId(),
        course: {
          _id: courseIdList[2],
          trainees: [traineeList[3]],
          type: SINGLE,
          subProgram: {
            _id: new ObjectId(),
            program: { _id: new ObjectId(), name: 'Program 3' },
            trainerPriceVersions: [{ effectiveDate: '2019-01-01T10:00:00.000Z', prices: [{ step: stepList[0]._id, hourlyAmount: 12 }, { step: collectiveStepId, hourlyAmount: 20 }] }],
          },
          companies: [],
          trainers: [trainers[0]._id],
          misc: 'Archie Pelle',
          tradeName: 'Program 3',
        },
        startDate: '2022-02-02T08:00:00.000Z',
        endDate: '2022-02-02T10:00:00.000Z',
        createdAt: '2020-12-12T10:00:03.000Z',
        step: stepList[0],
        attendances: [{ trainee: traineeList[3]._id, status: PRESENT }],
        trainers: [trainers[0]],
        trainerBillings: [{ trainer: trainers[0]._id, trainerBill: { number: 'FACT_0001', payment: { status: PAID } } }],
      },
      { // individual slot (MISSING)
        _id: new ObjectId(),
        course: {
          _id: courseIdList[2],
          trainees: [traineeList[3]],
          type: SINGLE,
          subProgram: {
            _id: new ObjectId(),
            program: { _id: new ObjectId(), name: 'Program 3' },
            trainerPriceVersions: [{ effectiveDate: '2019-01-01T10:00:00.000Z', prices: [{ step: stepList[0]._id, hourlyAmount: 12 }, { step: collectiveStepId, hourlyAmount: 20 }] }],
          },
          companies: [],
          trainers: [trainers[0]._id],
          misc: 'Archie Pelle',
          tradeName: 'Program 3',
        },
        startDate: '2022-03-02T08:00:00.000Z',
        endDate: '2022-03-02T10:00:00.000Z',
        createdAt: '2020-12-12T10:00:03.000Z',
        step: stepList[0],
        attendances: [{ trainee: traineeList[3]._id, status: MISSING }],
        trainers: [trainers[0]],
        trainerBillings: [{ trainer: trainers[0]._id, trainerBill: { number: 'FACT_0001', payment: { status: PAID } } }],
      },
      { // collective slot (MISSING)
        _id: new ObjectId(),
        course: { // Single
          _id: courseIdList[2],
          trainees: [traineeList[3]],
          type: SINGLE,
          subProgram: {
            _id: new ObjectId(),
            program: { _id: new ObjectId(), name: 'Program 3' },
            trainerPriceVersions: [{ effectiveDate: '2019-01-01T10:00:00.000Z', prices: [{ step: stepList[0]._id, hourlyAmount: 12 }, { step: collectiveStepId, hourlyAmount: 20 }] }],
          },
          companies: [],
          trainers: [trainers[0]._id],
          misc: 'Archie Pelle',
          tradeName: 'Program 3',
        },
        startDate: '2022-04-02T08:30:00.000Z',
        endDate: '2022-04-02T09:00:00.000Z',
        createdAt: '2020-12-12T10:00:03.000Z',
        step: collectiveStep,
        attendances: [{ trainee: traineeList[3]._id, status: MISSING }],
        trainers: [trainers[0]],
        trainerBillings: [{ trainer: trainers[0]._id, trainerBill: { number: 'FACT_0002', payment: { status: PAID } } }],
      },
      { // collective slot (MISSING)
        _id: new ObjectId(),
        course: { // Single
          _id: courseIdList[2],
          trainees: [traineeList[3]],
          type: SINGLE,
          subProgram: {
            _id: new ObjectId(),
            program: { _id: new ObjectId(), name: 'Program 3' },
            trainerPriceVersions: [{ effectiveDate: '2019-01-01T10:00:00.000Z', prices: [{ step: stepList[0]._id, hourlyAmount: 12 }, { step: collectiveStepId, hourlyAmount: 20 }] }],
          },
          companies: [],
          trainers: [trainers[0]._id],
          misc: 'Archie Pelle',
          tradeName: 'Program 3',
        },
        startDate: '2022-04-02T12:00:00.000Z',
        endDate: '2022-04-02T14:00:00.000Z',
        createdAt: '2020-12-12T10:00:03.000Z',
        step: collectiveStep,
        attendances: [{ trainee: traineeList[3]._id, status: MISSING }],
        trainers: [trainers[0]],
        trainerBillings: [{ trainer: trainers[0]._id, trainerBill: { number: 'FACT_0002', payment: { status: PAID } } }],
      },
      { // collective slot with an unresolvable role-based price (PRESENT)
        _id: new ObjectId(),
        course: { // Single
          _id: courseIdList[2],
          trainees: [traineeList[3]],
          type: SINGLE,
          subProgram: {
            _id: new ObjectId(),
            program: { _id: new ObjectId(), name: 'Program 3' },
            trainerPriceVersions: [{
              effectiveDate: '2019-01-01T10:00:00.000Z',
              prices: [
                { step: stepList[0]._id, hourlyAmount: 12 },
                { step: collectiveStepId, role: VAEI_COACH, hourlyAmount: 20 },
              ],
            }],
          },
          companies: [],
          trainers: [trainers[0]._id],
          misc: 'Archie Pelle',
          tradeName: 'Program 3',
        },
        startDate: '2022-05-02T08:00:00.000Z',
        endDate: '2022-05-02T10:00:00.000Z',
        createdAt: '2020-12-12T10:00:03.000Z',
        step: collectiveStep,
        attendances: [{ trainee: traineeList[3]._id, status: PRESENT }],
        trainers: [trainers[0]],
        trainerBillings: [{ trainer: trainers[0]._id, trainerBill: { number: 'FACT_0003', payment: { status: PAID } } }],
      },
      { // individual slot with several trainers and differentiated prices, 2 of them sharing the same role (PRESENT)
        _id: new ObjectId(),
        course: {
          _id: courseIdList[2],
          trainees: [traineeList[3]],
          type: SINGLE,
          subProgram: {
            _id: new ObjectId(),
            program: { _id: new ObjectId(), name: 'Program 3' },
            trainerPriceVersions: [{
              effectiveDate: '2019-01-01T10:00:00.000Z',
              prices: [
                { step: stepList[0]._id, role: VAEI_COACH, hourlyAmount: 50 },
                { step: stepList[0]._id, role: ARCHITECT, hourlyAmount: 55 },
              ],
            }],
          },
          companies: [],
          trainers: [trainers[0]._id, trainers[1]._id, trainers[2]._id],
          rolesPerTrainer: [
            { trainer: trainers[0]._id, roles: [VAEI_COACH] },
            { trainer: trainers[1]._id, roles: [VAEI_COACH] },
            { trainer: trainers[2]._id, roles: [ARCHITECT] },
          ],
          misc: 'Archie Pelle',
          tradeName: 'Program 3',
        },
        startDate: '2022-06-02T08:00:00.000Z',
        endDate: '2022-06-02T10:00:00.000Z',
        createdAt: '2020-12-12T10:00:03.000Z',
        step: stepList[0],
        attendances: [{ trainee: traineeList[3]._id, status: PRESENT }],
        trainers: [trainers[0], trainers[1], trainers[2]],
      },
    ];

    findCourseSlot.returns(SinonMongoose.stubChainedQueries(slots));

    const result = await ExportHelper
      .exportCourseSlotHistory('2021-01-14T23:00:00.000Z', '2022-01-20T22:59:59.000Z', credentials, [SINGLE]);

    expect(result).toEqual([
      [
        'Id Créneau',
        'Id Formation',
        'Formation',
        'Étape',
        'Type',
        'Apprenant',
        'Date de création',
        'Date de début',
        'Date de fin',
        'Durée',
        'Adresse',
        'Nombre de présences',
        'Nombre d\'absences',
        'Durée absences',
        'Nombre de présences non prévues',
        'Nombre d\'émargements non remplis',
        'Intervenants',
        'Statut',
        'Facture intervenant',
        'Montant',
        'Id apprenant·e',
      ],
      [
        slots[0]._id,
        courseIdList[2],
        'Program 3 - Archie Pelle',
        'étape 1',
        'présentiel',
        'Emma STONE',
        '12/12/2020 11:00:03',
        '02/02/2022 09:00:00',
        '02/02/2022 11:00:00',
        '2,00',
        '',
        1,
        0,
        '0,00',
        0,
        0,
        'Gilles FORMATEUR',
        'Réglé',
        'FACT_0001',
        '24,00',
        traineeList[3]._id,
      ],
      [
        slots[1]._id,
        courseIdList[2],
        'Program 3 - Archie Pelle',
        'étape 1',
        'présentiel',
        'Emma STONE',
        '12/12/2020 11:00:03',
        '02/03/2022 09:00:00',
        '02/03/2022 11:00:00',
        '2,00',
        '',
        0,
        1,
        '2,00',
        0,
        0,
        'Gilles FORMATEUR',
        'Réglé',
        'FACT_0001',
        '24,00',
        traineeList[3]._id,
      ],
      [
        slots[2]._id,
        courseIdList[2],
        'Program 3 - Archie Pelle',
        'collectif',
        'présentiel',
        'Emma STONE',
        '12/12/2020 11:00:03',
        '02/04/2022 10:30:00',
        '02/04/2022 11:00:00',
        '0,50',
        '',
        0,
        1,
        '0,50',
        0,
        0,
        'Gilles FORMATEUR',
        'Réglé',
        'FACT_0002',
        '10,00',
        traineeList[3]._id,
      ],
      [
        slots[3]._id,
        courseIdList[2],
        'Program 3 - Archie Pelle',
        'collectif',
        'présentiel',
        'Emma STONE',
        '12/12/2020 11:00:03',
        '02/04/2022 14:00:00',
        '02/04/2022 16:00:00',
        '2,00',
        '',
        0,
        1,
        '2,00',
        0,
        0,
        'Gilles FORMATEUR',
        'Réglé',
        'FACT_0002',
        '40,00',
        traineeList[3]._id,
      ],
      [
        slots[4]._id,
        courseIdList[2],
        'Program 3 - Archie Pelle',
        'collectif',
        'présentiel',
        'Emma STONE',
        '12/12/2020 11:00:03',
        '02/05/2022 10:00:00',
        '02/05/2022 12:00:00',
        '2,00',
        '',
        1,
        0,
        '0,00',
        0,
        0,
        'Gilles FORMATEUR',
        'Réglé',
        'FACT_0003',
        'Erreur',
        traineeList[3]._id,
      ],
      [
        slots[5]._id,
        courseIdList[2],
        'Program 3 - Archie Pelle',
        'étape 1',
        'présentiel',
        'Emma STONE',
        '12/12/2020 11:00:03',
        '02/06/2022 10:00:00',
        '02/06/2022 12:00:00',
        '6,00',
        '',
        1,
        0,
        '0,00',
        0,
        0,
        'Gilles FORMATEUR, Autre FORMATEUR, Cathy ARCHITECTE',
        'Gilles FORMATEUR : Non facturé, Autre FORMATEUR : Non facturé, Cathy ARCHITECTE : Non facturé',
        '',
        '310,00',
        traineeList[3]._id,
      ],
    ]);
    SinonMongoose.calledOnceWithExactly(
      findCourseSlot,
      [
        {
          query: 'find',
          args: [{ startDate: { $lte: '2022-01-20T22:59:59.000Z' }, endDate: { $gte: '2021-01-14T23:00:00.000Z' } }],
        },
        { query: 'populate', args: [{ path: 'step', select: 'type name durationCountedPerTrainer' }] },
        {
          query: 'populate',
          args: [{
            path: 'course',
            select: 'type trainees misc subProgram companies tradeName rolesPerTrainer',
            match: { type: { $in: [SINGLE] } },
            populate: [
              { path: 'companies', select: 'name' },
              { path: 'trainees', select: 'identity' },
              { path: 'subProgram', select: 'program trainerPriceVersions', populate: [{ path: 'program', select: 'name' }] },
            ],
          }],
        },
        { query: 'populate', args: [{ path: 'attendances', options: { isVendorUser } }] },
        { query: 'populate', args: [{ path: 'trainers', select: 'identity contact' }] },
        {
          query: 'populate',
          args: [{
            path: 'trainerBillings.trainerBill',
            select: 'number',
            populate: { path: 'payment', select: 'status' },
          }],
        },
        { query: 'lean' },
      ]
    );
    sinon.assert.notCalled(getOrCreateDistanceMatrix);
  });
});

describe('exportEndOfCourseQuestionnaireHistory', () => {
  const credentials = { role: { vendor: { name: TRAINING_ORGANISATION_MANAGER } } };
  const cards = [
    { _id: new ObjectId(), template: TRANSITION },
    { _id: new ObjectId(), question: 'Ca va ?', template: OPEN_QUESTION },
    { _id: new ObjectId(), question: 'La famille ?', template: SURVEY },
    {
      _id: new ObjectId(),
      question: 'Les ami.es ?',
      template: QUESTION_ANSWER,
      qcAnswers: [
        { _id: new ObjectId(), text: 'Oui' },
        { _id: new ObjectId(), text: 'Peut être' },
        { _id: new ObjectId(), text: 'Non' },
      ],
    },
  ];
  const newCards = [
    { _id: new ObjectId(), question: 'Ca va 2 ?', template: OPEN_QUESTION },
  ];
  const questionnaires = [
    {
      type: END_OF_COURSE,
      cards,
      status: ARCHIVED,
      histories: [
        { // 0 all questions answered
          _id: new ObjectId(),
          course: {
            _id: new ObjectId(),
            tradeName: 'Programme files',
            subProgram: { name: 'Je suis Présentiel', program: { name: 'Programme files' } },
            trainers: [{ identity: { firstname: 'Didier', lastname: 'Deschamps' } }],
          },
          user: {
            _id: new ObjectId(),
            identity: { firstname: '', lastname: 'Zizou' },
            local: { email: 'zizou@2027.com' },
            contact: { countryCode: '+33', phone: '0600000000' },
          },
          company: { name: 'créole' },
          questionnaire: {
            _id: new ObjectId(),
            type: END_OF_COURSE,
            cards,
          },
          questionnaireAnswersList: [
            { card: { _id: cards[1]._id }, answerList: ['Ouai oklm'] },
            { card: { _id: cards[2]._id }, answerList: ['5'] },
            {
              card: { _id: cards[3]._id, qcAnswers: cards[3].qcAnswers },
              answerList: [cards[3].qcAnswers[0]._id.toHexString(), cards[3].qcAnswers[1]._id.toHexString()],
            },
          ],
          origin: WEBAPP,
          createdAt: '2021-06-27T12:40:29.561Z',
          updatedAt: '2022-03-03T12:40:29.561Z',
        },
        { // 1 not all questions answered
          _id: new ObjectId(),
          course: {
            _id: new ObjectId(),
            tradeName: 'DO IT !',
            subProgram: { name: 'JUST', program: { name: 'DO IT !' } },
            trainers: [
              { identity: { firstname: 'Shia', lastname: 'labeouf' } },
              { identity: { firstname: 'Rihanna', lastname: 'Fenty' } },
            ],
          },
          user: {
            _id: new ObjectId(),
            identity: { firstname: 'Bob', lastname: 'Marley' },
            local: { email: 'bob@marley.com' },
            contact: {},
          },
          company: { name: 'Reggae Music' },
          questionnaire: {
            _id: new ObjectId(),
            type: END_OF_COURSE,
            cards,
          },
          questionnaireAnswersList: [
            {
              card: { _id: cards[3]._id, qcAnswers: cards[3].qcAnswers },
              answerList: [cards[3].qcAnswers[2]._id.toHexString()],
            },
            { card: { _id: cards[2]._id }, answerList: ['1'] },
          ],
          origin: MOBILE,
          createdAt: '2021-06-30T12:40:29.561Z',
          updatedAt: '2022-03-03T12:40:29.561Z',
        },
      ],
      publishedAt: '2020-07-01T12:00:00.000Z',
    },
    {
      type: END_OF_COURSE,
      status: PUBLISHED,
      cards: newCards,
      histories: [
        {
          _id: new ObjectId(),
          course: {
            _id: new ObjectId(),
            tradeName: 'Programme files',
            subProgram: { name: 'Je suis Présentiel', program: { name: 'Programme files' } },
            trainers: [{ identity: { firstname: 'Didier', lastname: 'Deschamps' } }],
          },
          user: {
            _id: new ObjectId(),
            identity: { firstname: '', lastname: 'Zizou' },
            local: { email: 'zizou@2027.com' },
            contact: { countryCode: '+33', phone: '0600000000' },
          },
          company: { name: 'créole' },
          questionnaire: {
            _id: new ObjectId(),
            type: END_OF_COURSE,
            cards: newCards,
          },
          questionnaireAnswersList: [{ card: { _id: newCards[0]._id }, answerList: ['5'] }],
          origin: WEBAPP,
          createdAt: '2021-06-27T12:40:29.561Z',
          updatedAt: '2022-03-03T12:40:29.561Z',
        },
      ],
      publishedAt: '2021-07-01T12:00:00.000Z',
    },
  ];
  let findQuestionnaires;

  beforeEach(() => {
    findQuestionnaires = sinon.stub(Questionnaire, 'find');
  });

  afterEach(() => {
    findQuestionnaires.restore();
  });

  it('should return an empty array if no questionnaire history', async () => {
    findQuestionnaires.returns(SinonMongoose.stubChainedQueries([{ cards, histories: [] }, { cards: newCards, histories: [] }]));
    const exportArray = await ExportHelper.exportEndOfCourseQuestionnaireHistory(
      '2021-06-25T12:00:00.000Z',
      '2021-06-30:12:00.000Z',
      credentials
    );

    expect(exportArray).toEqual([['Aucune donnée sur la période sélectionnée']]);
  });

  it('should return an array with the header and 2 rows', async () => {
    findQuestionnaires.returns(SinonMongoose.stubChainedQueries(questionnaires));

    const exportArray = await ExportHelper.exportEndOfCourseQuestionnaireHistory(
      '2021-06-25T12:00:00.000Z',
      '2021-06-30:12:00.000Z',
      credentials
    );

    expect(exportArray).toEqual([
      [
        'Id formation',
        'Nom commercial',
        'Programme',
        'Sous-programme',
        'Prénom Nom intervenant·e',
        'Structure',
        'Date de réponse',
        'Origine de réponse',
        'Prénom Nom répondant(e)',
        'Mail répondant(e)',
        'Numéro de tél répondant(e)',
        'Ca va ?',
        'La famille ?',
        'Les ami.es ?',
        'Ca va 2 ?',
      ],
      [
        questionnaires[0].histories[0].course._id,
        'Programme files',
        'Programme files',
        'Je suis Présentiel',
        'Didier DESCHAMPS',
        'créole',
        '27/06/2021 14:40:29',
        WEBAPP,
        'ZIZOU',
        'zizou@2027.com',
        '+33 6 00 00 00 00',
        'Ouai oklm',
        '5',
        'Oui,Peut être',
        '',
      ],
      [
        questionnaires[0].histories[1].course._id,
        'DO IT !',
        'DO IT !',
        'JUST',
        'Shia LABEOUF, Rihanna FENTY',
        'Reggae Music',
        '30/06/2021 14:40:29',
        MOBILE,
        'Bob MARLEY',
        'bob@marley.com',
        '',
        '', // no answer here
        '1',
        'Non',
        '',
      ],
      [
        questionnaires[1].histories[0].course._id,
        'Programme files',
        'Programme files',
        'Je suis Présentiel',
        'Didier DESCHAMPS',
        'créole',
        '27/06/2021 14:40:29',
        WEBAPP,
        'ZIZOU',
        'zizou@2027.com',
        '+33 6 00 00 00 00',
        '',
        '',
        '',
        '5',
      ],
    ]);
    SinonMongoose.calledOnceWithExactly(
      findQuestionnaires,
      [
        {
          query: 'find',
          args: [{ type: END_OF_COURSE, status: { $ne: DRAFT } }],
        },
        { query: 'populate', args: [{ path: 'cards', select: 'question template' }] },
        {
          query: 'populate',
          args: [{
            path: 'histories',
            options: { isVendorUser: true },
            match: { createdAt: { $gte: '2021-06-25T12:00:00.000Z', $lte: '2021-06-30:12:00.000Z' } },
            populate: [
              {
                path: 'course',
                select: 'subProgram tradeName',
                populate: [
                  { path: 'subProgram', select: 'name program', populate: { path: 'program', select: 'name' } },
                  { path: 'trainers', select: 'identity' },
                ],
              },
              { path: 'user', select: 'identity local.email contact' },
              { path: 'company', select: 'name' },
              { path: 'questionnaireAnswersList.card', select: 'qcAnswers' },
            ],
          }],
        },
        { query: 'lean', args: [{ virtuals: true }] },
      ]
    );
  });
});

describe('exportCourseBillAndCreditNoteHistory', () => {
  const hourlyPaymentPlanId = new ObjectId();
  const subProgram = {
    _id: new ObjectId(),
    program: { name: 'Program 1' },
    hourlyPaymentPlans: [{ _id: hourlyPaymentPlanId, name: 'Grille A' }],
  };
  const companies = [{ _id: new ObjectId(), name: 'Test SAS' }];
  const courseIds = [new ObjectId(), new ObjectId(), new ObjectId(), new ObjectId()];
  const courseList = [
    {
      _id: courseIds[0],
      subProgram,
      tradeName: 'Program 1',
      misc: 'Archie Pelle',
      type: SINGLE,
      trainees: [{ _id: new ObjectId(), identity: { firstname: 'Austin', lastname: 'Butler' } }],
    },
    {
      _id: courseIds[1],
      subProgram,
      tradeName: 'Program 1',
      misc: 'group 2',
      type: INTER_B2B,
      trainees: [
        { _id: new ObjectId(), identity: { firstname: 'Austin', lastname: 'Butler' } },
        { _id: new ObjectId(), identity: { firstname: 'Emma', lastname: 'Stone' } },
      ],
    },
    {
      _id: courseIds[2],
      subProgram,
      tradeName: 'Program 1',
      misc: 'group 3',
      type: INTRA,
      trainees: [
        { _id: new ObjectId(), identity: { firstname: 'Austin', lastname: 'Butler' } },
        { _id: new ObjectId(), identity: { firstname: 'Emma', lastname: 'Stone' } },
      ],
    },
    {
      _id: courseIds[3],
      subProgram,
      tradeName: 'Program 1',
      misc: 'group 4',
      type: INTRA,
      trainees: [
        { _id: new ObjectId(), identity: { firstname: 'Austin', lastname: 'Butler' } },
        { _id: new ObjectId(), identity: { firstname: 'Emma', lastname: 'Stone' } },
      ],
    },
  ];
  const slotData = [
    {
      _id: courseIds[0],
      slotsCount: 2,
      pastSlotsCount: 2,
      firstSlotDate: '2021-01-13T12:00:00.000Z',
      lastSlotDate: '2021-03-13T12:00:00.000Z',
      allSlotDates: ['2021-01-13T12:00:00.000Z', '2021-03-13T12:00:00.000Z'],
    },
    {
      _id: courseIds[2],
      slotsCount: 1,
      pastSlotsCount: 1,
      firstSlotDate: '2021-02-10T12:00:00.000Z',
      lastSlotDate: '2021-02-10T12:00:00.000Z',
      allSlotDates: ['2021-02-10T12:00:00.000Z'],
    },
    {
      _id: courseIds[3],
      slotsCount: 6,
      pastSlotsCount: 6,
      firstSlotDate: '2021-01-11T12:00:00.000Z',
      lastSlotDate: '2021-01-15T12:00:00.000Z',
      allSlotDates: [
        '2021-01-11T12:00:00.000Z',
        '2021-01-12T12:00:00.000Z',
        '2021-01-12T16:00:00.000Z',
        '2021-01-13T12:00:00.000Z',
        '2021-01-14T12:00:00.000Z',
        '2021-01-15T12:00:00.000Z',
      ],
    },
  ];
  const slotsToPlanData = [{ _id: courseIds[3], slotsToPlanCount: 1 }];
  const payerList = [
    { _id: new ObjectId(), name: 'APA Paris' },
    { _id: new ObjectId(), name: 'ABCD', bic: '123' },
    {
      _id: new ObjectId(),
      name: 'ZXCV',
      bic: '122',
      iban: '222',
      debitMandates: [{ file: { link: '123' }, signedAt: '2020-01-01T00:00:00.000Z' }],
    },
    {
      _id: new ObjectId(),
      name: 'OPCO',
      bic: '1224',
      iban: '2221',
      debitMandates: [{ file: { link: '1234' } }],
    },
  ];
  const courseBillList = [
    {
      course: courseList[0],
      mainFee: { price: 120, count: 1 },
      companies,
      payer: payerList[0],
      billedAt: '2022-03-08T00:00:00.000Z',
      number: 'FACT-00001',
      vat: 10,
      courseCreditNote: { number: 'AV-00001', date: '2022-03-09T00:00:00.000Z' },
      coursePayments: [{
        netInclTaxes: 10,
        nature: PAYMENT,
        status: RECEIVED,
        xmlSEPAFileInfos: { name: 'LOT-001', createdAt: '2022-03-10T00:00:00.000Z' },
      }],
      sendingDates: ['2022-06-10T00:00:00.000Z'],
    },
    {
      course: courseList[1],
      mainFee: { price: 120, count: 1 },
      companies,
      payer: payerList[3],
      billedAt: '2022-03-08T00:00:00.000Z',
      number: 'FACT-00002',
      hourlyPaymentPlan: hourlyPaymentPlanId,
      courseCreditNote: null,
      coursePayments: [{ netInclTaxes: 110, nature: PAYMENT, status: RECEIVED }],
      sendingDates: ['2022-06-10T00:00:00.000Z', '2022-07-10T00:00:00.000Z'],
    },
    {
      course: courseList[2],
      mainFee: { price: 30, count: 1 },
      companies,
      payer: payerList[1],
      billedAt: '2022-03-10T00:00:00.000Z',
      number: 'FACT-00003',
      courseCreditNote: null,
      coursePayments: [{ netInclTaxes: 32, nature: PAYMENT, status: RECEIVED }],
      sendingDates: ['2022-06-10T00:00:00.000Z'],
    },
    {
      course: courseList[3],
      mainFee: { price: 35, count: 1 },
      companies,
      payer: payerList[2],
      billedAt: '2022-01-10T00:00:00.000Z',
      number: 'FACT-00004',
      courseCreditNote: null,
      coursePayments: [{ netInclTaxes: 35, nature: PAYMENT, status: PENDING }],
    },
  ];
  const courseCreditNoteList = [
    {
      number: 'AV-00001',
      date: '2022-03-09T00:00:00.000Z',
      courseBill: {
        companies,
        course: courseList[0],
        mainFee: { price: 120, count: 1 },
        payer: payerList[0],
        billedAt: '2022-03-08T00:00:00.000Z',
        number: 'FACT-00001',
        coursePayments: [{ netInclTaxes: 10, nature: PAYMENT }],
      },
    },
  ];
  const credentials = { company: { _id: new ObjectId() }, role: { vendor: { name: TRAINING_ORGANISATION_MANAGER } } };
  const isVendorUser = [TRAINING_ORGANISATION_MANAGER, VENDOR_ADMIN].includes(get(credentials, 'role.vendor.name'));

  let findCourseBill;
  let findCourseCreditNote;
  let courseSlotAggregate;

  beforeEach(() => {
    findCourseBill = sinon.stub(CourseBill, 'find');
    findCourseCreditNote = sinon.stub(CourseCreditNote, 'find');
    courseSlotAggregate = sinon.stub(CourseSlot, 'aggregate');
    UtilsMock.mockCurrentDate('2025-09-29T13:45:25.437Z');
  });

  afterEach(() => {
    findCourseBill.restore();
    findCourseCreditNote.restore();
    courseSlotAggregate.restore();
    UtilsMock.unmockCurrentDate();
  });

  it('should return an empty array if no course', async () => {
    findCourseBill.returns(SinonMongoose.stubChainedQueries([], ['populate', 'setOptions', 'lean']));
    findCourseCreditNote.returns(SinonMongoose.stubChainedQueries([], ['populate', 'setOptions', 'lean']));

    const result = await ExportHelper.exportCourseBillAndCreditNoteHistory('2021-01-14T23:00:00.000Z', '2022-01-20T22:59:59.000Z', credentials);

    expect(result).toEqual([[NO_DATA]]);
    SinonMongoose.calledOnceWithExactly(
      findCourseBill,
      [
        {
          query: 'find',
          args: [{ billedAt: { $lte: '2022-01-20T22:59:59.000Z', $gte: '2021-01-14T23:00:00.000Z' } }],
        },
        {
          query: 'populate',
          args: [{
            path: 'course',
            select: 'subProgram misc type trainees tradeName',
            populate: [
              {
                path: 'subProgram',
                select: 'program hourlyPaymentPlans',
                populate: { path: 'program', select: 'name' },
              },
              { path: 'trainees', select: 'identity' },
            ],
          }],
        },
        { query: 'populate', args: [{ path: 'companies', select: 'name' }] },
        { query: 'populate', args: [{ path: 'payer.company', select: 'name bic iban debitMandates' }] },
        { query: 'populate', args: [{ path: 'payer.fundingOrganisation', select: 'name' }] },
        { query: 'populate', args: [{ path: 'courseCreditNote', select: 'number', options: { isVendorUser } }] },
        {
          query: 'populate',
          args: [{
            path: 'coursePayments',
            options: { isVendorUser },
            select: 'netInclTaxes nature status',
            populate: { path: 'xmlSEPAFileInfos', select: 'name -coursePayments createdAt', options: { isVendorUser } },
          }],
        },
        { query: 'setOptions', args: [{ isVendorUser }] },
        { query: 'lean' },
      ]
    );
    SinonMongoose.calledOnceWithExactly(
      findCourseCreditNote,
      [
        {
          query: 'find',
          args: [{ date: { $lte: '2022-01-20T22:59:59.000Z', $gte: '2021-01-14T23:00:00.000Z' } }],
        },
        {
          query: 'populate',
          args: [{
            path: 'courseBill',
            populate: [
              { path: 'companies', select: 'name' },
              { path: 'payer.company', select: 'name bic iban debitMandates' },
              { path: 'payer.fundingOrganisation', select: 'name' },
              { path: 'coursePayments', select: 'netInclTaxes nature', options: { isVendorUser } },
              {
                path: 'course',
                select: 'subProgram misc type trainees tradeName',
                populate: [
                  { path: 'subProgram', select: 'program', populate: { path: 'program', select: 'name' } },
                  { path: 'trainees', select: 'identity' },
                ],
              },
            ],
          }],
        },
        { query: 'setOptions', args: [{ isVendorUser }] },
        { query: 'lean' },
      ]
    );
    sinon.assert.notCalled(courseSlotAggregate);
  });

  it('should return an array with the header and 3 rows', async () => {
    findCourseBill.returns(SinonMongoose.stubChainedQueries(courseBillList, ['populate', 'setOptions', 'lean']));
    findCourseCreditNote.returns(SinonMongoose.stubChainedQueries(courseCreditNoteList, ['populate', 'setOptions', 'lean']));
    courseSlotAggregate.onCall(0).returns(slotData);
    courseSlotAggregate.onCall(1).returns(slotsToPlanData);

    const result = await ExportHelper
      .exportCourseBillAndCreditNoteHistory('2021-01-14T23:00:00.000Z', '2022-01-20T22:59:59.000Z', credentials);

    expect(result).toEqual([
      [
        'Nature',
        'Identifiant',
        'Date',
        'Id formation',
        'Formation',
        'Programme',
        'Apprenant',
        'Structure',
        'Id payeur',
        'Payeur',
        'Coordonnées bancaires du payeur renseignées',
        'Date de signature de mandat du payeur',
        'Montant HT',
        'Montant TTC',
        'Montant réglé',
        'Lot de prélèvement',
        'Date du lot de prélèvement',
        'Document lié',
        'Montant soldé',
        'Solde',
        'Envoyé le',
        'Avancement',
        'Début de la formation',
        'Milieu de la formation',
        'Fin de la formation',
        'Facture au réel',
        'Grille tarifaire',
      ],
      [
        'Facture',
        'FACT-00001',
        '08/03/2022',
        courseIds[0],
        'Program 1 - Archie Pelle',
        'Program 1',
        'Austin BUTLER',
        'Test SAS',
        payerList[0]._id,
        'APA Paris',
        'Non',
        '',
        '120,00',
        '132,00',
        '10,00',
        'LOT-001',
        '10/03/2022',
        'AV-00001',
        '132,00',
        '10,00',
        '10/06/2022',
        '1,00',
        '13/01/2021',
        '13/01/2021',
        '13/03/2021',
        'Non',
        '',
      ],
      [
        'Facture',
        'FACT-00002',
        '08/03/2022',
        courseIds[1],
        'Program 1 - group 2',
        'Program 1',
        '',
        'Test SAS',
        payerList[3]._id,
        'OPCO',
        'Oui',
        '',
        '120,00',
        '120,00',
        '110,00',
        '',
        '',
        '',
        '',
        '-10,00',
        '10/06/2022, 10/07/2022',
        '',
        '',
        '',
        '',
        'Oui',
        'Grille A',
      ],
      [
        'Facture',
        'FACT-00003',
        '10/03/2022',
        courseIds[2],
        'Test SAS - Program 1 - group 3',
        'Program 1',
        '',
        'Test SAS',
        payerList[1]._id,
        'ABCD',
        'Non',
        '',
        '30,00',
        '30,00',
        '32,00',
        '',
        '',
        '',
        '',
        '2,00',
        '10/06/2022',
        '1,00',
        '10/02/2021',
        '10/02/2021',
        '10/02/2021',
        'Non',
        '',
      ],
      [
        'Facture',
        'FACT-00004',
        '10/01/2022',
        courseIds[3],
        'Test SAS - Program 1 - group 4',
        'Program 1',
        '',
        'Test SAS',
        payerList[2]._id,
        'ZXCV',
        'Oui',
        '01/01/2020',
        '35,00',
        '35,00',
        '0,00',
        '',
        '',
        '',
        '',
        '-35,00',
        '',
        '0,86',
        '11/01/2021',
        '13/01/2021',
        '',
        'Non',
        '',
      ],
      [
        'Avoir',
        'AV-00001',
        '09/03/2022',
        courseIds[0],
        'Program 1 - Archie Pelle',
        'Program 1',
        'Austin BUTLER',
        'Test SAS',
        payerList[0]._id,
        'APA Paris',
        'Non',
        '',
        '120,00',
        '120,00',
        '',
        '',
        '',
        'FACT-00001',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
      ],
    ]);
    SinonMongoose.calledOnceWithExactly(
      findCourseBill,
      [
        {
          query: 'find',
          args: [{ billedAt: { $lte: '2022-01-20T22:59:59.000Z', $gte: '2021-01-14T23:00:00.000Z' } }],
        },
        {
          query: 'populate',
          args: [{
            path: 'course',
            select: 'subProgram misc type trainees tradeName',
            populate: [
              {
                path: 'subProgram',
                select: 'program hourlyPaymentPlans',
                populate: { path: 'program', select: 'name' },
              },
              { path: 'trainees', select: 'identity' },
            ],
          }],
        },
        { query: 'populate', args: [{ path: 'companies', select: 'name' }] },
        { query: 'populate', args: [{ path: 'payer.company', select: 'name bic iban debitMandates' }] },
        { query: 'populate', args: [{ path: 'payer.fundingOrganisation', select: 'name' }] },
        { query: 'populate', args: [{ path: 'courseCreditNote', select: 'number', options: { isVendorUser } }] },
        {
          query: 'populate',
          args: [{
            path: 'coursePayments',
            options: { isVendorUser },
            select: 'netInclTaxes nature status',
            populate: { path: 'xmlSEPAFileInfos', select: 'name -coursePayments createdAt', options: { isVendorUser } },
          }],
        },
        { query: 'setOptions', args: [{ isVendorUser }] },
        { query: 'lean' },
      ]
    );
    SinonMongoose.calledOnceWithExactly(
      findCourseCreditNote,
      [
        {
          query: 'find',
          args: [{ date: { $lte: '2022-01-20T22:59:59.000Z', $gte: '2021-01-14T23:00:00.000Z' } }],
        },
        {
          query: 'populate',
          args: [{
            path: 'courseBill',
            populate: [
              { path: 'companies', select: 'name' },
              { path: 'payer.company', select: 'name bic iban debitMandates' },
              { path: 'payer.fundingOrganisation', select: 'name' },
              { path: 'coursePayments', select: 'netInclTaxes nature', options: { isVendorUser } },
              {
                path: 'course',
                select: 'subProgram misc type trainees tradeName',
                populate: [
                  { path: 'subProgram', select: 'program', populate: { path: 'program', select: 'name' } },
                  { path: 'trainees', select: 'identity' },
                ],
              },
            ],
          }],
        },
        { query: 'setOptions', args: [{ isVendorUser }] },
        { query: 'lean' },
      ]
    );

    sinon.assert.calledWithExactly(
      courseSlotAggregate.getCall(0),
      [
        { $match: { course: { $in: courseIds }, startDate: { $exists: true } } },
        { $sort: { startDate: 1 } },
        {
          $group: {
            _id: '$course',
            slotsCount: { $sum: 1 },
            pastSlotsCount: { $sum: { $cond: [{ $lte: ['$startDate', CompaniDate('2025-09-29T13:45:25.437Z').toDate()] }, 1, 0] } },
            firstSlotDate: { $first: '$startDate' },
            lastSlotDate: { $last: '$startDate' },
            allSlotDates: { $push: '$startDate' },
          },
        },
      ]
    );
    sinon.assert.calledWithExactly(
      courseSlotAggregate.getCall(1),
      [{ $match: { course: { $in: courseIds }, startDate: { $exists: false } } }, sinon.match.object]
    );
  });
});

describe('exportCoursePaymentHistory', () => {
  let findCoursePayment;
  const credentials = { role: { vendor: { name: 'training_organisation_manager' } } };

  beforeEach(() => {
    findCoursePayment = sinon.stub(CoursePayment, 'find');
  });

  afterEach(() => {
    findCoursePayment.restore();
  });

  it('should return an empty array if no course', async () => {
    findCoursePayment.returns(SinonMongoose.stubChainedQueries([], ['setOptions', 'lean']));

    const result = await ExportHelper.exportCoursePaymentHistory('2021-01-14T23:00:00.000Z', '2022-01-20T22:59:59.000Z', credentials);

    expect(result).toEqual([[NO_DATA]]);

    SinonMongoose.calledOnceWithExactly(
      findCoursePayment,
      [
        { query: 'find', args: [{ date: { $lte: '2022-01-20T22:59:59.000Z', $gte: '2021-01-14T23:00:00.000Z' } }, { courseBill: 1 }] },
        { query: 'setOptions', args: [{ isVendorUser: true }] },
        { query: 'lean' },
      ]
    );
  });

  it('should return an array with the header and 3 rows', async () => {
    const courseBillIds = [new ObjectId(), new ObjectId(), new ObjectId()];
    const payerId = new ObjectId();
    const coursePaymentList = [
      {
        _id: new ObjectId(),
        nature: REFUND,
        number: 'REG-2',
        date: '2022-01-22T23:00:00.000Z',
        courseBill: {
          _id: courseBillIds[0],
          number: 'FACT-2',
          payer: { _id: payerId },
          course: { type: SINGLE, trainees: [{ _id: new ObjectId(), identity: { firstname: 'Archie', lastname: 'Pelle' } }] },
        },
        type: CHECK,
        netInclTaxes: 22,
        status: RECEIVED,
        xmlSEPAFileInfos: { name: 'LOT-002', createdAt: '2022-01-20T00:00:00.000Z' },
      },
      {
        _id: new ObjectId(),
        nature: PAYMENT,
        number: 'REG-1',
        date: '2022-01-01T23:00:00.000Z',
        courseBill: {
          _id: courseBillIds[0],
          number: 'FACT-2',
          payer: { _id: payerId },
          course: { type: SINGLE, trainees: [{ _id: new ObjectId(), identity: { firstname: 'Archie', lastname: 'Pelle' } }] },
        },
        type: CHECK,
        netInclTaxes: 100,
        status: RECEIVED,
      },
      {
        _id: new ObjectId(),
        nature: REFUND,
        number: 'REG-4',
        date: '2022-01-10T23:00:00.000Z',
        courseBill: {
          _id: courseBillIds[1],
          number: 'FACT-1',
          payer: { _id: payerId },
          course: { type: INTRA, trainees: [{ _id: new ObjectId(), identity: { firstname: 'Archie', lastname: 'Pelle' } }] },
        },
        type: CHECK,
        netInclTaxes: 200,
        status: RECEIVED,
      },
      {
        _id: new ObjectId(),
        nature: PAYMENT,
        number: 'REG-5',
        date: '2022-01-15T23:00:00.000Z',
        courseBill: {
          _id: courseBillIds[2],
          number: 'FACT-3',
          payer: { _id: payerId },
          course: { type: INTRA, trainees: [{ _id: new ObjectId(), identity: { firstname: 'Archie', lastname: 'Pelle' } }] },
        },
        type: DIRECT_DEBIT,
        netInclTaxes: 50,
        status: CANCELLED,
      },
    ];
    findCoursePayment
      .onCall(0)
      .returns(
        SinonMongoose.stubChainedQueries(
          [
            { _id: coursePaymentList[0], courseBill: courseBillIds[0] },
            { _id: coursePaymentList[2], courseBill: courseBillIds[1] },
            { _id: coursePaymentList[3], courseBill: courseBillIds[2] },
          ],
          ['setOptions', 'lean'])
      );
    findCoursePayment.onCall(1).returns(SinonMongoose.stubChainedQueries(coursePaymentList, ['populate', 'setOptions', 'lean']));

    const result = await ExportHelper.exportCoursePaymentHistory('2022-01-07T23:00:00.000Z', '2022-01-30T22:59:59.000Z', credentials);

    expect(result).toEqual([
      ['Nature', 'Identifiant', 'Date', 'Facture associée', 'Id payeur facture', 'Numéro du paiement (parmi ceux de la même facture)', 'Moyen de paiement', 'Montant', 'Statut', 'Nom de lot fichier XML', 'Date d\'effet du prélèvement', 'Apprenant'],
      ['Remboursement', 'REG-2', '23/01/2022', 'FACT-2', payerId, 2, 'Chèque', '22,00', 'Reçu', 'LOT-002', '22/01/2022', 'Archie PELLE'],
      ['Remboursement', 'REG-4', '11/01/2022', 'FACT-1', payerId, 1, 'Chèque', '200,00', 'Reçu', '', '', ''],
      ['Paiement', 'REG-5', '16/01/2022', 'FACT-3', payerId, 1, 'Prélèvement', '50,00', 'Annulé', '', '', ''],
    ]);
    SinonMongoose.calledWithExactly(
      findCoursePayment,
      [
        { query: 'find', args: [{ date: { $lte: '2022-01-30T22:59:59.000Z', $gte: '2022-01-07T23:00:00.000Z' } }, { courseBill: 1 }] },
        { query: 'setOptions', args: [{ isVendorUser: true }] },
        { query: 'lean' },
      ],
      0
    );
    SinonMongoose.calledWithExactly(
      findCoursePayment,
      [
        {
          query: 'find',
          args: [
            { courseBill: { $in: courseBillIds } },
            { nature: 1, number: 1, date: 1, courseBill: 1, type: 1, netInclTaxes: 1, status: 1 },
          ],
        },
        {
          query: 'populate',
          args: [{
            path: 'courseBill',
            option: { isVendorUser: true },
            select: 'number payer course',
            populate: { path: 'course', select: 'type trainees', populate: { path: 'trainees', select: 'identity' } },
          }],
        },
        { query: 'populate', args: [{ path: 'xmlSEPAFileInfos', select: 'name createdAt', options: { isVendorUser: true } }] },
        { query: 'setOptions', args: [{ isVendorUser: true }] },
        { query: 'lean' },
      ],
      1
    );
  });
});

describe('exportTrainerPaymentHistory', () => {
  let findTrainerPayment;
  const credentials = { role: { vendor: { name: 'training_organisation_manager' } } };

  beforeEach(() => {
    findTrainerPayment = sinon.stub(TrainerPayment, 'find');
  });

  afterEach(() => {
    findTrainerPayment.restore();
  });

  it('should return an empty array if no trainer payment', async () => {
    findTrainerPayment.returns(SinonMongoose.stubChainedQueries([], ['populate', 'populate', 'lean']));

    const result = await ExportHelper.exportTrainerPaymentHistory('2021-01-14T23:00:00.000Z', '2022-01-20T22:59:59.000Z', credentials);

    expect(result).toEqual([[NO_DATA]]);

    SinonMongoose.calledOnceWithExactly(
      findTrainerPayment,
      [
        { query: 'find', args: [{ date: { $lte: '2022-01-20T22:59:59.000Z', $gte: '2021-01-14T23:00:00.000Z' } }] },
        {
          query: 'populate',
          args: [{ path: 'trainerBill', select: 'number trainer', populate: { path: 'trainer', select: 'identity' } }],
        },
        { query: 'populate', args: [{ path: 'trainerPaymentsXmlFileInfos', select: 'name createdAt', options: { isVendorUser: true } }] },
        { query: 'lean' },
      ]
    );
  });

  it('should return an array with the header and 2 rows', async () => {
    const trainerId = new ObjectId();
    const trainerPaymentList = [
      {
        number: 'REG-00001',
        date: '2022-01-10T23:00:00.000Z',
        trainerBill: { number: 'FACT_0001', trainer: { _id: trainerId, identity: { firstname: 'Archie', lastname: 'Pelle' } } },
        amount: 120,
        status: PAID,
        trainerPaymentsXmlFileInfos: { name: 'LOT-001', createdAt: '2022-01-15T00:00:00.000Z' },
      },
      {
        number: 'REG-00002',
        date: '2022-01-20T23:00:00.000Z',
        trainerBill: { number: 'FACT_0002', trainer: { _id: trainerId, identity: { firstname: 'Archie', lastname: 'Pelle' } } },
        amount: 80,
        status: PENDING,
      },
    ];
    findTrainerPayment.returns(SinonMongoose.stubChainedQueries(trainerPaymentList, ['populate', 'populate', 'lean']));

    const result = await ExportHelper.exportTrainerPaymentHistory('2022-01-07T23:00:00.000Z', '2022-01-30T22:59:59.000Z', credentials);

    expect(result).toEqual([
      ['Identifiant du paiement', 'Date du paiement', 'Facture associée', 'Id Intervenant', 'Nom de l\'intervenant', 'Montant du paiement', 'Statut du paiement', 'Nom de lot fichier XML', 'Date d\'effet du virement'],
      ['REG-00001', '11/01/2022', 'FACT_0001', trainerId, 'Archie PELLE', '120,00', 'Réglé', 'LOT-001', '15/01/2022'],
      ['REG-00002', '21/01/2022', 'FACT_0002', trainerId, 'Archie PELLE', '80,00', 'En attente', '', ''],
    ]);

    SinonMongoose.calledOnceWithExactly(
      findTrainerPayment,
      [
        { query: 'find', args: [{ date: { $lte: '2022-01-30T22:59:59.000Z', $gte: '2022-01-07T23:00:00.000Z' } }] },
        {
          query: 'populate',
          args: [{ path: 'trainerBill', select: 'number trainer', populate: { path: 'trainer', select: 'identity' } }],
        },
        { query: 'populate', args: [{ path: 'trainerPaymentsXmlFileInfos', select: 'name createdAt', options: { isVendorUser: true } }] },
        { query: 'lean' },
      ]
    );
  });
});

describe('exportSelfPositionningQuestionnaireHistory', () => {
  let findCourseSlot;
  let findCourse;
  let findQuestionnaireHistory;

  const credentials = { role: { vendor: { name: 'training_organisation_manager' } } };
  const startDate = '2021-01-01T23:00:00.000Z';
  const endDate = '2021-02-28T22:59:59.000Z';

  beforeEach(() => {
    findCourseSlot = sinon.stub(CourseSlot, 'find');
    findCourse = sinon.stub(Course, 'find');
    findQuestionnaireHistory = sinon.stub(QuestionnaireHistory, 'find');
  });

  afterEach(() => {
    findCourseSlot.restore();
    findCourse.restore();
    findQuestionnaireHistory.restore();
  });

  it('should return an empty array if no course', async () => {
    findCourseSlot.returns(SinonMongoose.stubChainedQueries([], ['lean']));
    findCourse.returns(SinonMongoose.stubChainedQueries([]));
    findQuestionnaireHistory.returns(SinonMongoose.stubChainedQueries([], ['populate', 'setOptions', 'lean']));

    const result = await ExportHelper.exportSelfPositionningQuestionnaireHistory(startDate, endDate, credentials);

    expect(result).toEqual([[NO_DATA]]);

    SinonMongoose.calledOnceWithExactly(
      findCourseSlot,
      [
        { query: 'find', args: [{ startDate: { $lte: endDate }, endDate: { $gte: startDate } }, { course: 1 }] },
        { query: 'lean' },
      ]
    );
    SinonMongoose.calledOnceWithExactly(
      findCourse,
      [
        { query: 'find', args: [{ _id: { $in: [] } }, { slots: 1, slotsToPlan: 1, type: 1, subProgram: 1, trainees: 1, trainers: 1, misc: 1, tradeName: 1 }] },
        { query: 'populate', args: [{ path: 'slotsToPlan' }] },
        { query: 'populate', args: [{ path: 'slots', select: 'startDate endDate' }] },
        { query: 'populate', args: [{ path: 'subProgram', select: 'program name', populate: [{ path: 'program', select: 'name' }] }] },
        { query: 'populate', args: [{ path: 'trainers', select: 'identity' }] },
        { query: 'lean' },
      ]
    );
    SinonMongoose.calledOnceWithExactly(
      findQuestionnaireHistory,
      [
        { query: 'find', args: [{ course: { $in: [] } }, { questionnaire: 1, course: 1, timeline: 1, questionnaireAnswersList: 1 }] },
        { query: 'populate', args: [{ path: 'questionnaire', select: 'type' }] },
        { query: 'populate', args: [{ path: 'questionnaireAnswersList.card' }] },
        { query: 'setOptions', args: [{ isVendorUser: true }] },
        { query: 'lean' },
      ]
    );
  });

  it('should return an array with the header and 1 row', async () => {
    const courseSlotIdList = [new ObjectId(), new ObjectId(), new ObjectId(), new ObjectId(), new ObjectId(), new ObjectId()];
    const courseIdList = [new ObjectId(), new ObjectId(), new ObjectId()];
    const programIdList = [new ObjectId(), new ObjectId(), new ObjectId()];
    const traineeIdList = [new ObjectId(), new ObjectId(), new ObjectId(), new ObjectId(), new ObjectId(), new ObjectId()];

    const courseList = [
      {
        _id: courseIdList[0],
        misc: 'Groupe 1',
        tradeName: 'Programme 1',
        slots: [{ _id: courseSlotIdList[0], startDate: '2021-01-03T08:00:00.000Z', endDate: '2021-01-03T10:00:00.000Z' }, { _id: courseSlotIdList[1], startDate: '2020-02-01T10:00:00.000Z', endDate: '2021-02-01T16:00:00.000Z' }],
        slotsToPlan: [],
        subProgram: { _id: new ObjectId(), name: 'Sous-programme 1', program: { _id: new ObjectId(), name: 'Programme 1' } },
        trainers: [{ identity: { firstname: 'Albert', lastname: 'Einstein' } }],
        trainees: traineeIdList,
      },
      {
        _id: courseIdList[1],
        misc: 'Groupe 2',
        tradeName: 'Programme 2',
        slots: [{ _id: courseSlotIdList[2], startDate: '2021-02-01T08:00:00.000Z', endDate: '2021-02-01T10:00:00.000Z' }, { _id: courseSlotIdList[3], startDate: '2021-04-02T08:00:00.000Z', endDate: '2021-04-02T10:00:00.000Z' }],
        slotsToPlan: [],
        subProgram: { _id: new ObjectId(), name: 'Sous-programme 1', program: { _id: programIdList[0], name: 'Programme 2' } },
        trainers: [],
      },
      {
        _id: courseIdList[2],
        misc: 'Groupe 3',
        tradeName: 'Programme 3',
        slots: [{ _id: courseSlotIdList[4], startDate: '2021-04-02T08:00:00.000Z', endDate: '2021-04-02T10:00:00.000Z' }],
        slotsToPlan: [{ _id: courseSlotIdList[5] }],
        subProgram: { _id: new ObjectId(), name: 'Sous-programme 1', program: { _id: programIdList[1], name: 'Programme 3' } },
        trainers: [],
      },
    ];

    const courseSlotList = [
      { _id: courseSlotIdList[0], course: courseList[0]._id, startDate: '2021-01-03T08:00:00.000Z', endDate: '2021-05-03T10:00:00.000Z' },
      { _id: courseSlotIdList[1], course: courseList[0]._id, startDate: '2021-02-01T10:00:00.000Z', endDate: '2021-02-01T16:00:00.000Z' },
      { _id: courseSlotIdList[2], course: courseList[1]._id, startDate: '2021-02-01T08:00:00.000Z', endDate: '2021-02-01T10:00:00.000Z' },
      { _id: courseSlotIdList[3], course: courseList[1]._id, startDate: '2021-04-02T08:00:00.000Z', endDate: '2021-04-02T10:00:00.000Z' },
      { _id: courseSlotIdList[4], course: courseList[2]._id, startDate: '2021-04-02T08:00:00.000Z', endDate: '2021-04-02T10:00:00.000Z' },
    ];

    const cardIdList = [new ObjectId(), new ObjectId(), new ObjectId(), new ObjectId()];
    const labels = {
      1: 'Je me sens en difficulté',
      2: 'En difficulté mais j\'identifie des axes de progression',
      3: 'Je me sens capable',
      4: 'J\'y arrive parfois',
      5: 'Oui peu importe le contexte',
    };
    const qcAnswersIds = [new ObjectId(), new ObjectId(), new ObjectId()];

    const cardList = [
      {
        _id: cardIdList[0],
        template: SURVEY,
        question: 'Je me sens capable de faire la toilette d\'un résident seule',
        labels,
      },
      {
        _id: cardIdList[1],
        template: SURVEY,
        question: 'Je me sens capable de proposer une animation adaptée a tous les residents',
        labels,
      },
      {
        _id: cardIdList[2],
        template: SURVEY,
        question: 'Je me sens capable de cuisiner avec les residents',
        labels,
      },
      {
        _id: cardIdList[3],
        template: QUESTION_ANSWER,
        question: 'En tant qu\'aide soignant, quelles sont vos forces ? ?',
        isQuestionAnswerMultipleChoiced: true,
        isMandatory: true,
        qcAnswers: [
          { _id: qcAnswersIds[0], text: 'la gestion du stress' },
          { _id: qcAnswersIds[1], text: 'mon efficacité' },
          { _id: qcAnswersIds[2], text: 'la communication' },
        ],
      },
    ];
    const questionnaire = { _id: new ObjectId(), name: 'auto-positionnement', program: programIdList[0], cards: cardIdList[0], type: SELF_POSITIONNING };
    const questionnaireHistories = [{
      course: courseIdList[0],
      user: traineeIdList[1],
      questionnaire,
      timeline: 'start_course',
      questionnaireAnswersList: [{ card: cardList[0], answerList: ['3'] }, { card: cardList[1], answerList: ['2'] }, { card: cardList[2], answerList: ['4'] }, { card: cardList[3], answerList: [qcAnswersIds[0], qcAnswersIds[1]] }],
    },
    {
      course: courseIdList[0],
      user: traineeIdList[1],
      questionnaire,
      timeline: 'end_course',
      questionnaireAnswersList: [{ card: cardList[0], answerList: ['4'] }, { card: cardList[1], answerList: ['2'] }, { card: cardList[2], answerList: ['3'] }, { card: cardList[3], answerList: [qcAnswersIds[2]] }],
    },
    {
      course: courseIdList[0],
      user: traineeIdList[2],
      questionnaire,
      timeline: 'start_course',
      questionnaireAnswersList: [{ card: cardList[0], answerList: ['1'] }, { card: cardList[1], answerList: ['2'] }, { card: cardList[2], answerList: ['3'] }, { card: cardList[3], answerList: [qcAnswersIds[0], qcAnswersIds[1]] }],
    },
    {
      course: courseIdList[0],
      user: traineeIdList[2],
      questionnaire,
      timeline: 'end_course',
      questionnaireAnswersList: [{ card: cardList[0], answerList: ['3'] }, { card: cardList[1], answerList: ['2'] }, { card: cardList[2], answerList: ['3'] }, { card: cardList[3], answerList: [qcAnswersIds[0], qcAnswersIds[1]] }],
    }];
    findCourseSlot.returns(SinonMongoose.stubChainedQueries(courseSlotList, ['lean']));
    findCourse.returns(SinonMongoose.stubChainedQueries([courseList[0], courseList[1], courseList[2]], ['populate', 'populate', 'populate', 'lean']));
    findQuestionnaireHistory.returns(SinonMongoose.stubChainedQueries(questionnaireHistories, ['populate', 'setOptions', 'lean']));

    const result = await ExportHelper.exportSelfPositionningQuestionnaireHistory(startDate, endDate, credentials);

    expect(result).toEqual([
      [
        'Id formation',
        'Nom commercial',
        'Programme',
        'Infos complémentaires',
        'Sous-programme',
        'Prénom Nom intervenant',
        'Nombre d\'apprenants inscrits',
        'Nombre de réponses au questionnaire de début',
        'Moyenne de l’auto-positionnement de début',
        'Nombre de réponses au questionnaire de fin',
        'Moyenne de l’auto-positionnement de fin',
        'Delta entre la moyenne de début et de fin',
        'Question ayant la plus grande progression',
        'Progression maximale associée',
        'Question ayant la plus faible progression',
        'Progression minimale associée',
      ],
      [
        courseIdList[0],
        'Programme 1',
        'Programme 1',
        'Groupe 1',
        'Sous-programme 1',
        'Albert EINSTEIN',
        6,
        2,
        '2,50',
        2,
        '2,83',
        '0,33',
        'Je me sens capable de faire la toilette d\'un résident seule',
        '1,50',
        'Je me sens capable de cuisiner avec les residents',
        '-0,50',
      ],
    ]);

    SinonMongoose.calledOnceWithExactly(
      findCourseSlot,
      [
        { query: 'find', args: [{ startDate: { $lte: endDate }, endDate: { $gte: startDate } }, { course: 1 }] },
        { query: 'lean' },
      ]
    );
    SinonMongoose.calledOnceWithExactly(
      findCourse,
      [
        { query: 'find', args: [{ _id: { $in: [courseList[0]._id, courseList[1]._id, courseList[2]._id] } }, { slots: 1, slotsToPlan: 1, type: 1, subProgram: 1, trainees: 1, trainers: 1, misc: 1, tradeName: 1 }] },
        { query: 'populate', args: [{ path: 'slotsToPlan' }] },
        { query: 'populate', args: [{ path: 'slots', select: 'startDate endDate' }] },
        { query: 'populate', args: [{ path: 'subProgram', select: 'program name', populate: [{ path: 'program', select: 'name' }] }] },
        { query: 'populate', args: [{ path: 'trainers', select: 'identity' }] },
        { query: 'lean' },
      ]
    );
    SinonMongoose.calledOnceWithExactly(
      findQuestionnaireHistory,
      [
        { query: 'find', args: [{ course: { $in: [courseIdList[0]] } }, { questionnaire: 1, course: 1, timeline: 1, questionnaireAnswersList: 1 }] },
        { query: 'populate', args: [{ path: 'questionnaire', select: 'type' }] },
        { query: 'populate', args: [{ path: 'questionnaireAnswersList.card' }] },
        { query: 'setOptions', args: [{ isVendorUser: true }] },
        { query: 'lean' },
      ]
    );
  });
});

describe('exportDraftCourseBillHistory', () => {
  const credentials = { company: { _id: new ObjectId() }, role: { vendor: { name: TRAINING_ORGANISATION_MANAGER } } };
  const isVendorUser = [TRAINING_ORGANISATION_MANAGER, VENDOR_ADMIN].includes(get(credentials, 'role.vendor.name'));

  let findCourseBill;

  beforeEach(() => {
    findCourseBill = sinon.stub(CourseBill, 'find');
    UtilsMock.mockCurrentDate('2022-04-15T10:00:00.000Z');
  });

  afterEach(() => {
    findCourseBill.restore();
    UtilsMock.unmockCurrentDate();
  });

  it('should return an empty array if no draft course bill', async () => {
    findCourseBill.returns(SinonMongoose.stubChainedQueries([], ['populate', 'setOptions', 'lean']));

    const result = await ExportHelper
      .exportDraftCourseBillHistory('2022-03-31T22:00:00.000Z', '2022-04-30T22:59:59.000Z', credentials);

    expect(result).toEqual([[NO_DATA]]);
    SinonMongoose.calledOnceWithExactly(
      findCourseBill,
      [
        {
          query: 'find',
          args: [{
            billedAt: { $exists: false },
            maturityDate: { $lte: '2022-04-30T22:59:59.000Z', $gte: '2022-03-31T22:00:00.000Z' },
          }],
        },
        {
          query: 'populate',
          args: [{
            path: 'course',
            select: 'subProgram type trainees archivedAt interruptionDates',
            populate: [
              {
                path: 'subProgram',
                select: 'program hourlyPaymentPlans',
                populate: { path: 'program', select: 'name' },
              },
              { path: 'trainees', select: 'identity' },
            ],
          }],
        },
        {
          query: 'populate',
          args: [{
            path: 'companies',
            select: 'name',
            populate: { path: 'holding', populate: { path: 'holding', select: 'name' } },
          }],
        },
        { query: 'setOptions', args: [{ isVendorUser }] },
        { query: 'lean' },
      ]
    );
  });

  it('should return an array with the header and one row per bill', async () => {
    const hourlyPaymentPlanId = new ObjectId();
    const subProgram = {
      _id: new ObjectId(),
      program: { name: 'Program 1' },
      hourlyPaymentPlans: [{ _id: hourlyPaymentPlanId, name: 'Grille A' }],
    };
    const courseIds = [new ObjectId(), new ObjectId(), new ObjectId()];
    const traineeId = new ObjectId();
    const courseList = [
      {
        _id: courseIds[0],
        subProgram,
        type: SINGLE,
        trainees: [{ _id: traineeId, identity: { firstname: 'Austin', lastname: 'Butler' } }],
        archivedAt: '2022-02-01T00:00:00.000Z',
        interruptionDates: [{ startDate: '2022-01-01T00:00:00.000Z' }],
      },
      { _id: courseIds[1], subProgram, type: INTRA, trainees: [] },
      {
        _id: courseIds[2],
        subProgram,
        type: INTRA,
        trainees: [],
        interruptionDates: [{ startDate: '2022-04-01T00:00:00.000Z', endDate: '2022-05-01T00:00:00.000Z' }],
      },
    ];
    const companies = [
      { _id: new ObjectId(), name: 'Test SAS', holding: { name: 'Auth Holding' } },
      { _id: new ObjectId(), name: 'Un autre SAS' },
    ];
    const courseBillList = [
      {
        course: courseList[0],
        mainFee: { price: 100, count: 1, description: 'Échéance 1' },
        companies: [companies[0]],
        maturityDate: '2022-04-05T00:00:00.000Z',
        hourlyPaymentPlan: hourlyPaymentPlanId,
        vat: 20,
        billingPurchaseList: [{ price: 10, count: 2 }],
      },
      {
        course: courseList[1],
        mainFee: { price: 200, count: 1 },
        companies: [companies[0], companies[1]],
        maturityDate: '2022-04-10T00:00:00.000Z',
      },
      {
        course: courseList[2],
        mainFee: { price: 300, count: 1 },
        companies: [companies[1]],
        maturityDate: '2022-04-12T00:00:00.000Z',
      },
    ];

    findCourseBill.returns(SinonMongoose.stubChainedQueries(courseBillList, ['populate', 'setOptions', 'lean']));

    const result = await ExportHelper
      .exportDraftCourseBillHistory('2022-03-31T22:00:00.000Z', '2022-04-30T22:59:59.000Z', credentials);

    expect(result).toEqual([
      [
        'Id formation',
        'Programme',
        'Id apprenant',
        'Apprenant',
        'Structure',
        'Société mère',
        'Date de facturation',
        'Description',
        'Montant HT',
        'Montant TTC',
        'Taux TVA',
        'Date d\'archivage',
        'En pause',
        'Liste des pauses',
        'Facture au réel',
        'Grille tarifaire',
      ],
      [
        courseIds[0],
        'Program 1',
        traineeId,
        'Austin BUTLER',
        'Test SAS',
        'Auth Holding',
        '05/04/2022',
        'Échéance 1',
        '120,00',
        '144,00',
        '20,00',
        '01/02/2022',
        'Oui',
        '01/01/2022 - en cours',
        'Oui',
        'Grille A',
      ],
      [
        courseIds[1],
        'Program 1',
        '',
        '',
        'Test SAS, Un autre SAS',
        'Auth Holding',
        '10/04/2022',
        '',
        '200,00',
        '200,00',
        '0,00',
        '',
        'Non',
        '',
        'Non',
        '',
      ],
      [
        courseIds[2],
        'Program 1',
        '',
        '',
        'Un autre SAS',
        '',
        '12/04/2022',
        '',
        '300,00',
        '300,00',
        '0,00',
        '',
        'Oui',
        '01/04/2022 - 01/05/2022',
        'Non',
        '',
      ],
    ]);
    SinonMongoose.calledOnceWithExactly(
      findCourseBill,
      [
        {
          query: 'find',
          args: [{
            billedAt: { $exists: false },
            maturityDate: { $lte: '2022-04-30T22:59:59.000Z', $gte: '2022-03-31T22:00:00.000Z' },
          }],
        },
        {
          query: 'populate',
          args: [{
            path: 'course',
            select: 'subProgram type trainees archivedAt interruptionDates',
            populate: [
              {
                path: 'subProgram',
                select: 'program hourlyPaymentPlans',
                populate: { path: 'program', select: 'name' },
              },
              { path: 'trainees', select: 'identity' },
            ],
          }],
        },
        {
          query: 'populate',
          args: [{
            path: 'companies',
            select: 'name',
            populate: { path: 'holding', populate: { path: 'holding', select: 'name' } },
          }],
        },
        { query: 'setOptions', args: [{ isVendorUser }] },
        { query: 'lean' },
      ]
    );
  });
});
