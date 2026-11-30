const sinon = require('sinon');
const get = require('lodash/get');
const omit = require('lodash/omit');
const { expect } = require('expect');
const { ObjectId } = require('mongodb');
const fs = require('fs');
const os = require('os');
const { PassThrough } = require('stream');
const Boom = require('@hapi/boom');
const UtilsMock = require('../../utilsMock');
const Company = require('../../../src/models/Company');
const Course = require('../../../src/models/Course');
const CourseBill = require('../../../src/models/CourseBill');
const SubProgram = require('../../../src/models/SubProgram');
const ActivityHistory = require('../../../src/models/ActivityHistory');
const Attendance = require('../../../src/models/Attendance');
const User = require('../../../src/models/User');
const CourseHistory = require('../../../src/models/CourseHistory');
const CourseSlot = require('../../../src/models/CourseSlot');
const TrainerBill = require('../../../src/models/TrainerBill');
const CourseSmsHistory = require('../../../src/models/CourseSmsHistory');
const Drive = require('../../../src/models/Google/Drive');
const Sheet = require('../../../src/models/Google/Sheets');
const Questionnaire = require('../../../src/models/Questionnaire');
const TrainingContract = require('../../../src/models/TrainingContract');
const CompanyHelper = require('../../../src/helpers/companies');
const CourseHelper = require('../../../src/helpers/courses');
const { CompaniDuration } = require('../../../src/helpers/dates/companiDurations');
const CourseBillHelper = require('../../../src/helpers/courseBills');
const CourseCreditNoteHelper = require('../../../src/helpers/courseCreditNotes');
const EmailHelper = require('../../../src/helpers/email');
const FileHelper = require('../../../src/helpers/file');
const SmsHelper = require('../../../src/helpers/sms');
const UserCompanyHelper = require('../../../src/helpers/userCompanies');
const UtilsHelper = require('../../../src/helpers/utils');
const PdfHelper = require('../../../src/helpers/pdf');
const ZipHelper = require('../../../src/helpers/zip');
const DocxHelper = require('../../../src/helpers/docx');
const GCloudStorageHelper = require('../../../src/helpers/gCloudStorage');
const StepsHelper = require('../../../src/helpers/steps');
const TrainingContractsHelper = require('../../../src/helpers/trainingContracts');
const TrainerMissionsHelper = require('../../../src/helpers/trainerMissions');
const GDriveStorageHelper = require('../../../src/helpers/gDriveStorage');
const NotificationHelper = require('../../../src/helpers/notifications');
const UserHelper = require('../../../src/helpers/users');
const VendorCompaniesHelper = require('../../../src/helpers/vendorCompanies');
const {
  COURSE_SMS,
  BLENDED,
  DRAFT,
  E_LEARNING,
  STRICTLY_E_LEARNING,
  ON_SITE,
  MOBILE,
  REMOTE,
  INTRA,
  INTER_B2B,
  OPERATIONS,
  PEDAGOGY,
  WEBAPP,
  TRAINING_ORGANISATION_MANAGER,
  VENDOR_ADMIN,
  VENDOR_ROLES,
  INTER_B2C,
  TRAINER,
  COURSE,
  TRAINEE,
  HOLDING_ADMIN,
  QUESTIONNAIRE,
  INTRA_HOLDING,
  ALL_PDF,
  ALL_WORD,
  PDF,
  CUSTOM,
  OFFICIAL,
  END_COURSE,
  SELF_POSITIONNING,
  EXPECTATIONS,
  DAY,
  SINGLE,
  TRAINER_ADDITION,
  TRAINER_DELETION,
  VAEI_COACH,
  ARCHITECT,
  COURSE_RESTART,
  COURSE_INTERRUPTION,
  MONTHLY,
  GLOBAL,
  PRESENT,
  MISSING,
  CLIENT_ADMIN,
  TRAINER_SALARY,
} = require('../../../src/helpers/constants');
const { CompaniDate } = require('../../../src/helpers/dates/companiDates');
const CourseRepository = require('../../../src/repositories/CourseRepository');
const CourseHistoriesHelper = require('../../../src/helpers/courseHistories');
const SinonMongoose = require('../sinonMongoose');
const InterAttendanceSheet = require('../../../src/data/pdf/attendanceSheet/interAttendanceSheet');
const IntraAttendanceSheet = require('../../../src/data/pdf/attendanceSheet/intraAttendanceSheet');
const CourseConvocation = require('../../../src/data/pdf/courseConvocation');
const CompletionCertificatePdf = require('../../../src/data/pdf/completionCertificate');
const CompletionCertificate = require('../../../src/models/CompletionCertificate');
const TrainingContractPdf = require('../../../src/data/pdf/trainingContract');
const QuestionnaireHistory = require('../../../src/models/QuestionnaireHistory');
const TrainerMission = require('../../../src/models/TrainerMission');
const StudyTrack = require('../../../src/models/StudyTrack');
const StudyTracksHelper = require('../../../src/helpers/studyTracks');
const UserCompany = require('../../../src/models/UserCompany');
const CourseBillingItem = require('../../../src/models/CourseBillingItem');

describe('createCourse', () => {
  let create;
  let findOneSubProgram;
  let createHistoryOnEstimatedStartDateEdition;
  let insertManyCourseSlot;
  let findOneUserCompany;
  let addTrainee;
  let userFindOne;
  let createCourseFolderAndSheet;
  let sendWelcome;
  let smsSend;
  let findOneCourseBillingItem;
  let addBillingPurchase;
  const credentials = { _id: new ObjectId() };

  beforeEach(() => {
    create = sinon.stub(Course, 'create');
    findOneSubProgram = sinon.stub(SubProgram, 'findOne');
    createHistoryOnEstimatedStartDateEdition = sinon.stub(
      CourseHistoriesHelper,
      'createHistoryOnEstimatedStartDateEdition'
    );
    insertManyCourseSlot = sinon.stub(CourseSlot, 'insertMany');
    findOneUserCompany = sinon.stub(UserCompany, 'findOne');
    addTrainee = sinon.stub(CourseHelper, 'addTrainee');
    userFindOne = sinon.stub(User, 'findOne');
    createCourseFolderAndSheet = sinon.stub(GDriveStorageHelper, 'createCourseFolderAndSheet');
    sendWelcome = sinon.stub(EmailHelper, 'sendWelcome');
    smsSend = sinon.stub(SmsHelper, 'send');
    findOneCourseBillingItem = sinon.stub(CourseBillingItem, 'findOne');
    addBillingPurchase = sinon.stub(CourseHelper, 'addBillingPurchase');
    UtilsMock.mockCurrentDate('2022-12-21T16:00:00.000Z');
  });
  afterEach(() => {
    create.restore();
    findOneSubProgram.restore();
    createHistoryOnEstimatedStartDateEdition.restore();
    insertManyCourseSlot.restore();
    findOneUserCompany.restore();
    addTrainee.restore();
    userFindOne.restore();
    createCourseFolderAndSheet.restore();
    sendWelcome.restore();
    smsSend.restore();
    findOneCourseBillingItem.restore();
    addBillingPurchase.restore();
    UtilsMock.unmockCurrentDate();
    process.env.VAEI_SUBPROGRAM_IDS = '';
    process.env.PRI_SUBPROGRAM_IDS = '';
  });

  it('should create an intra course and add trainer salary billing purchase', async () => {
    const steps = [
      { _id: new ObjectId(), type: ON_SITE, theoreticalDuration: 'PT7200S' },
      { _id: new ObjectId(), type: REMOTE, theoreticalDuration: 'PT3600S' },
      { _id: new ObjectId(), type: E_LEARNING, theoreticalDuration: 'PT1800S' },
    ];
    const trainerPriceVersions = [
      {
        effectiveDate: '2020-01-01T00:00:00.000Z',
        prices: [
          { step: steps[0]._id, hourlyAmount: 10 },
          { step: steps[1]._id, hourlyAmount: 10 },
        ],
      },
      {
        effectiveDate: '2021-01-01T00:00:00.000Z',
        prices: [
          { step: steps[0]._id, role: VAEI_COACH, hourlyAmount: 50 },
          { step: steps[0]._id, role: ARCHITECT, hourlyAmount: 55 },
          { step: steps[1]._id, hourlyAmount: 50 },
        ],
      },
    ];
    const subProgram = { _id: new ObjectId(), steps, trainerPriceVersions };
    const payload = {
      misc: 'name',
      company: new ObjectId(),
      subProgram: subProgram._id,
      type: INTRA,
      maxTrainees: 12,
      operationsRepresentative: new ObjectId(),
      prices: { global: 1200, trainerFees: 200 },
      tradeName: 'nom',
    };
    const courseId = new ObjectId();
    const billingItemId = new ObjectId();

    findOneSubProgram.returns(SinonMongoose.stubChainedQueries(subProgram));
    create.returns({ ...omit(payload, 'company'), _id: courseId, companies: [payload.company], format: 'blended' });
    findOneCourseBillingItem.returns(SinonMongoose.stubChainedQueries({ _id: billingItemId }, ['lean']));

    const result = await CourseHelper.createCourse(payload, credentials);

    const slots = [{ course: result._id, step: steps[0]._id }, { course: result._id, step: steps[1]._id }];

    expect(result.misc).toEqual('name');
    expect(result.subProgram).toEqual(payload.subProgram);
    expect(result.companies).toContain(payload.company);
    expect(result.format).toEqual('blended');
    expect(result.type).toEqual(INTRA);
    expect(result.operationsRepresentative).toEqual(payload.operationsRepresentative);
    sinon.assert.notCalled(createHistoryOnEstimatedStartDateEdition);
    sinon.assert.notCalled(findOneUserCompany);
    sinon.assert.notCalled(userFindOne);
    sinon.assert.notCalled(createCourseFolderAndSheet);
    sinon.assert.notCalled(sendWelcome);
    sinon.assert.notCalled(smsSend);
    sinon.assert.calledOnceWithExactly(
      create,
      {
        ...omit(payload, 'company'),
        companies: [payload.company],
        prices: [{ global: 1200, trainerFees: 200, company: payload.company }],
      }
    );
    sinon.assert.calledOnceWithExactly(insertManyCourseSlot, slots);
    SinonMongoose.calledOnceWithExactly(
      findOneSubProgram,
      [
        {
          query: 'findOne',
          args: [{ _id: subProgram._id }, { steps: 1, sheetTemplateId: 1, folderId: 1, trainerPriceVersions: 1 }],
        },
        { query: 'populate', args: [{ path: 'steps', select: '_id type theoreticalDuration' }] },
        { query: 'lean' },
      ]
    );
    // last version : step 0 is differentiated by role, (50 + 55) * 2h, plus step 1 (50 * 1h) = 260
    sinon.assert.calledOnceWithExactly(
      addBillingPurchase,
      courseId,
      { billingItem: billingItemId, price: 260, count: 1 }
    );
    SinonMongoose.calledOnceWithExactly(
      findOneCourseBillingItem,
      [{ query: 'findOne', args: [{ type: TRAINER_SALARY }, { _id: 1 }] }, { query: 'lean' }]
    );
  });

  it('should create a vaei single course (no user with same name)', async () => {
    const steps = [{ _id: new ObjectId(), type: ON_SITE, theoreticalDuration: 'PT7200S' }];
    const trainerPriceVersions = [
      {
        effectiveDate: '2020-01-01T00:00:00.000Z',
        prices: [
          { step: steps[0]._id, hourlyAmount: 10 },
        ],
      },
    ];
    const subProgram = {
      _id: new ObjectId(),
      steps,
      trainerPriceVersions,
      sheetTemplateId: 'vaei_templateId',
      folderId: 'vaei_parent_folder_id',
    };
    const traineeId = new ObjectId();
    const userCompany = { company: new ObjectId() };
    const coach = { _id: new ObjectId(), name: 'Jean COACH', email: 'coach@compani.fr', phone: '+33123456789' };
    const architect = { _id: new ObjectId(), name: 'Jill ARCHI', email: 'architect@compani.fr', phone: '+33123456789' };
    const trainee = {
      _id: traineeId,
      identity: { firstname: 'Toto', lastname: 'Titi' },
      local: { email: 'toto.titi@compani.fr' },
      contact: { phone: '0612345678', countryCode: '+33' },
      company: { name: 'Company' },
    };
    const payload = {
      misc: 'name',
      subProgram: subProgram._id,
      type: SINGLE,
      operationsRepresentative: new ObjectId(),
      expectedBillsCount: '0',
      hasCertifyingTest: false,
      trainee: traineeId,
      prices: { global: 1200 },
      coach,
      architect,
      tradeName: 'nom',
    };
    const course = {
      _id: new ObjectId(),
      ...omit(payload, ['trainee']),
      companies: [userCompany.company],
      format: 'blended',
    };
    const slots = [{ course: course._id, step: steps[0]._id }];

    findOneUserCompany.returns(SinonMongoose.stubChainedQueries(userCompany, ['lean']));
    userFindOne.returns(SinonMongoose.stubChainedQueries(trainee));
    createCourseFolderAndSheet.returns({ folderId: 'folderId', gSheetId: 'gSheetId' });
    create.returns(course);
    findOneSubProgram.returns(SinonMongoose.stubChainedQueries(subProgram));

    const result = await CourseHelper.createCourse(payload, credentials);

    expect(result).toEqual(course);
    sinon.assert.notCalled(createHistoryOnEstimatedStartDateEdition);
    SinonMongoose.calledOnceWithExactly(
      findOneUserCompany,
      [
        {
          query: 'findOne',
          args: [
            {
              user: traineeId,
              $or: [{ endDate: { $gt: '2022-12-21T16:00:00.000Z' } }, { endDate: { $exists: false } }],
            },
            { company: 1 }],
        },
        { query: 'lean' },
      ]
    );
    SinonMongoose.calledOnceWithExactly(
      userFindOne,
      [
        { query: 'findOne', args: [{ _id: traineeId }, { identity: 1, 'local.email': 1, contact: 1 }] },
        { query: 'populate', args: [{ path: 'company', populate: { path: 'company', select: 'name' } }] },
        { query: 'lean' },
      ]
    );
    sinon.assert.calledOnceWithExactly(
      createCourseFolderAndSheet,
      {
        traineeName: 'Toto TITI',
        traineeEmail: trainee.local.email,
        traineePhone: UtilsHelper.formatPhone(trainee.contact),
        traineeCompany: 'Company',
        parentFolderId: 'vaei_parent_folder_id',
        templateId: 'vaei_templateId',
        coach,
        architect,
      }
    );
    sinon.assert.calledOnceWithExactly(
      create,
      {
        ...omit(payload, ['trainee', 'coach', 'architect']),
        companies: [userCompany.company],
        prices: [{ global: 1200, company: userCompany.company }],
        folderId: 'folderId',
        gSheetId: 'gSheetId',
      }
    );
    SinonMongoose.calledOnceWithExactly(
      findOneSubProgram,
      [
        {
          query: 'findOne',
          args: [{ _id: subProgram._id }, { steps: 1, sheetTemplateId: 1, folderId: 1, trainerPriceVersions: 1 }],
        },
        { query: 'populate', args: [{ path: 'steps', select: '_id type theoreticalDuration' }] },
        { query: 'lean' },
      ]
    );
    sinon.assert.calledOnceWithExactly(
      sendWelcome,
      TRAINEE,
      'toto.titi@compani.fr',
      'Vous y trouverez tous les rendez-vous de la formation ainsi que les modules théoriques (e-learning) pour vous '
        + 'accompagner dans cette formation.'
    );
    sinon.assert.calledOnceWithExactly(
      smsSend,
      {
        tag: COURSE_SMS,
        content: 'Téléchargez et connectez vous à l\'application Compani via ce lien https://apple.co/33kKzcU (Apple) '
          + 'ou https://bit.ly/3en5OkF (Android) et explorez vos premiers e-learnings !',
        recipient: '+33612345678',
        sender: 'Compani',
      }
    );
    sinon.assert.calledOnceWithExactly(insertManyCourseSlot, slots);
    sinon.assert.calledOnceWithExactly(addTrainee, course._id, { trainee: traineeId }, credentials);
    sinon.assert.notCalled(findOneCourseBillingItem);
    sinon.assert.notCalled(addBillingPurchase);
  });

  it('should create a pri single course (no user with same name)', async () => {
    const steps = [{ _id: new ObjectId(), type: ON_SITE }];
    const subProgram = {
      _id: new ObjectId(),
      steps,
      sheetTemplateId: 'pri_templateId',
      folderId: 'pri_parent_folder_id',
    };
    const traineeId = new ObjectId();
    const userCompany = { company: new ObjectId() };
    const coach = { _id: new ObjectId(), name: 'Jean COACH', email: 'coach@compani.fr', phone: '+33123456789' };
    const architect = { _id: new ObjectId(), name: 'Jill ARCHI', email: 'architect@compani.fr', phone: '+33123456789' };
    const trainee = {
      _id: traineeId,
      identity: { firstname: 'Toto', lastname: 'Titi' },
      local: { email: 'toto.titi@compani.fr' },
      contact: { phone: '0612345678', countryCode: '+33' },
      company: { name: 'Company' },
    };
    const payload = {
      misc: 'name',
      subProgram: subProgram._id,
      type: SINGLE,
      operationsRepresentative: new ObjectId(),
      expectedBillsCount: '0',
      hasCertifyingTest: false,
      trainee: traineeId,
      prices: { global: 1200 },
      coach,
      architect,
      tradeName: 'nom',
    };
    const course = {
      _id: new ObjectId(),
      ...omit(payload, ['trainee']),
      companies: [userCompany.company],
      format: 'blended',
    };
    const slots = [{ course: course._id, step: steps[0]._id }];

    findOneUserCompany.returns(SinonMongoose.stubChainedQueries(userCompany, ['lean']));
    userFindOne.returns(SinonMongoose.stubChainedQueries(trainee));
    createCourseFolderAndSheet.returns({ folderId: 'folderId', gSheetId: 'gSheetId' });
    create.returns(course);
    findOneSubProgram.returns(SinonMongoose.stubChainedQueries(subProgram));

    const result = await CourseHelper.createCourse(payload, credentials);

    expect(result).toEqual(course);
    sinon.assert.notCalled(createHistoryOnEstimatedStartDateEdition);
    SinonMongoose.calledOnceWithExactly(
      findOneUserCompany,
      [
        {
          query: 'findOne',
          args: [
            {
              user: traineeId,
              $or: [{ endDate: { $gt: '2022-12-21T16:00:00.000Z' } }, { endDate: { $exists: false } }],
            },
            { company: 1 }],
        },
        { query: 'lean' },
      ]
    );
    SinonMongoose.calledOnceWithExactly(
      userFindOne,
      [
        { query: 'findOne', args: [{ _id: traineeId }, { identity: 1, 'local.email': 1, contact: 1 }] },
        { query: 'populate', args: [{ path: 'company', populate: { path: 'company', select: 'name' } }] },
        { query: 'lean' },
      ]
    );
    sinon.assert.calledOnceWithExactly(
      createCourseFolderAndSheet,
      {
        traineeName: 'Toto TITI',
        traineeEmail: trainee.local.email,
        traineePhone: UtilsHelper.formatPhone(trainee.contact),
        traineeCompany: 'Company',
        parentFolderId: 'pri_parent_folder_id',
        templateId: 'pri_templateId',
        coach,
        architect,
      }
    );
    sinon.assert.calledOnceWithExactly(
      create,
      {
        ...omit(payload, ['trainee', 'coach', 'architect']),
        companies: [userCompany.company],
        prices: [{ global: 1200, company: userCompany.company }],
        folderId: 'folderId',
        gSheetId: 'gSheetId',
      }
    );
    SinonMongoose.calledOnceWithExactly(
      findOneSubProgram,
      [
        {
          query: 'findOne',
          args: [{ _id: subProgram._id }, { steps: 1, sheetTemplateId: 1, folderId: 1, trainerPriceVersions: 1 }],
        },
        { query: 'populate', args: [{ path: 'steps', select: '_id type theoreticalDuration' }] },
        { query: 'lean' },
      ]
    );
    sinon.assert.calledOnceWithExactly(
      sendWelcome,
      TRAINEE,
      'toto.titi@compani.fr',
      'Vous y trouverez tous les rendez-vous de la formation ainsi que les modules théoriques (e-learning) pour vous '
        + 'accompagner dans cette formation.'
    );
    sinon.assert.calledOnceWithExactly(
      smsSend,
      {
        tag: COURSE_SMS,
        content: 'Téléchargez et connectez vous à l\'application Compani via ce lien https://apple.co/33kKzcU (Apple) '
          + 'ou https://bit.ly/3en5OkF (Android) et explorez vos premiers e-learnings !',
        recipient: '+33612345678',
        sender: 'Compani',
      }
    );
    sinon.assert.calledOnceWithExactly(insertManyCourseSlot, slots);
    sinon.assert.calledOnceWithExactly(addTrainee, course._id, { trainee: traineeId }, credentials);
    sinon.assert.notCalled(findOneCourseBillingItem);
    sinon.assert.notCalled(addBillingPurchase);
  });

  it('should create an inter course without steps', async () => {
    const subProgram = { _id: new ObjectId(), steps: [] };
    const payload = {
      misc: 'name',
      subProgram: subProgram._id,
      type: INTER_B2B,
      operationsRepresentative: new ObjectId(),
      tradeName: 'nom',
    };

    findOneSubProgram.returns(SinonMongoose.stubChainedQueries(subProgram));
    create.returns({ ...payload, format: 'blended', companies: [] });

    const result = await CourseHelper.createCourse(payload, credentials);

    expect(result.misc).toEqual('name');
    expect(result.subProgram).toEqual(payload.subProgram);
    expect(result.format).toEqual('blended');
    expect(result.type).toEqual(INTER_B2B);
    expect(result.operationsRepresentative).toEqual(payload.operationsRepresentative);
    sinon.assert.notCalled(createHistoryOnEstimatedStartDateEdition);
    sinon.assert.calledOnceWithExactly(create, payload);
    sinon.assert.notCalled(insertManyCourseSlot);
    sinon.assert.notCalled(findOneUserCompany);
    sinon.assert.notCalled(userFindOne);
    sinon.assert.notCalled(createCourseFolderAndSheet);
    sinon.assert.notCalled(sendWelcome);
    sinon.assert.notCalled(smsSend);
    sinon.assert.notCalled(findOneCourseBillingItem);
    sinon.assert.notCalled(addBillingPurchase);
    SinonMongoose.calledOnceWithExactly(
      findOneSubProgram,
      [
        {
          query: 'findOne',
          args: [{ _id: subProgram._id }, { steps: 1, sheetTemplateId: 1, folderId: 1, trainerPriceVersions: 1 }],
        },
        { query: 'populate', args: [{ path: 'steps', select: '_id type theoreticalDuration' }] },
        { query: 'lean' },
      ]
    );
  });

  it('should call CourseHistoryHelper for history save when creating a course with estimatedStartDate', async () => {
    const step = { _id: new ObjectId(), type: ON_SITE, theoreticalDuration: 'PT7200S' };
    const trainerPriceVersions = [{ effectiveDate: '2021-01-01T00:00:00.000Z', prices: [] }]; // no price matching step
    const subProgram = { _id: new ObjectId(), steps: [step], trainerPriceVersions };
    const payload = {
      misc: 'avec une date de début prévu',
      company: new ObjectId(),
      subProgram: subProgram._id,
      type: INTRA,
      operationsRepresentative: new ObjectId(),
      estimatedStartDate: '2022-12-10T12:00:00.000Z',
      tradeName: 'nom',
    };
    const createdCourse = { ...payload, _id: new ObjectId(), format: 'blended', companies: [] };

    findOneSubProgram.returns(SinonMongoose.stubChainedQueries(subProgram));
    create.returns(createdCourse);

    await CourseHelper.createCourse(payload, credentials);

    sinon.assert.calledOnceWithExactly(
      createHistoryOnEstimatedStartDateEdition,
      createdCourse._id,
      credentials._id,
      '2022-12-10T12:00:00.000Z'
    );
    SinonMongoose.calledOnceWithExactly(
      findOneSubProgram,
      [
        {
          query: 'findOne',
          args: [{ _id: subProgram._id }, { steps: 1, sheetTemplateId: 1, folderId: 1, trainerPriceVersions: 1 }],
        },
        { query: 'populate', args: [{ path: 'steps', select: '_id type theoreticalDuration' }] },
        { query: 'lean' },
      ]
    );
    sinon.assert.notCalled(findOneUserCompany);
    sinon.assert.notCalled(userFindOne);
    sinon.assert.notCalled(createCourseFolderAndSheet);
    sinon.assert.notCalled(sendWelcome);
    sinon.assert.notCalled(smsSend);
    sinon.assert.notCalled(findOneCourseBillingItem);
    sinon.assert.notCalled(addBillingPurchase);
  });
});

describe('getTotalTheoreticalDuration', () => {
  it('should return theoreticalDuration sum', async () => {
    const course = {
      subProgram: {
        steps: [
          { _id: new ObjectId(), theoreticalDuration: 'PT504S' },
          { _id: new ObjectId() },
          { _id: new ObjectId(), theoreticalDuration: 'PT0S' },
          { _id: new ObjectId(), theoreticalDuration: 'PT3600S' },
        ],
      },
    };
    const result = await CourseHelper.getTotalTheoreticalDuration(course);
    expect(result).toBe('PT4104S');
  });

  it('should return 0 if no steps', async () => {
    const course = { subProgram: { steps: [] } };
    const result = await CourseHelper.getTotalTheoreticalDuration(course);
    expect(result).toBe('PT0S');
  });
});

describe('list', () => {
  let findCourseAndPopulate;
  let userFindOne;
  let find;
  let getTotalTheoreticalDurationSpy;
  let formatCourseWithProgress;
  let getCompanyAtCourseRegistrationList;
  const authCompany = new ObjectId();
  const credentials = {
    _id: new ObjectId(),
    role: { vendor: { name: TRAINING_ORGANISATION_MANAGER }, holding: { name: HOLDING_ADMIN } },
    holding: { _id: new ObjectId(), companies: [new ObjectId(), new ObjectId()] },
  };
  const isVendorUser = [TRAINING_ORGANISATION_MANAGER, VENDOR_ADMIN].includes(get(credentials, 'role.vendor.name'));

  beforeEach(() => {
    findCourseAndPopulate = sinon.stub(CourseRepository, 'findCourseAndPopulate');
    userFindOne = sinon.stub(User, 'findOne');
    find = sinon.stub(Course, 'find');
    getTotalTheoreticalDurationSpy = sinon.spy(CourseHelper, 'getTotalTheoreticalDuration');
    formatCourseWithProgress = sinon.stub(CourseHelper, 'formatCourseWithProgress');
    getCompanyAtCourseRegistrationList = sinon.stub(CourseHistoriesHelper, 'getCompanyAtCourseRegistrationList');
    UtilsMock.mockCurrentDate('2025-03-03T15:00:00.000Z');
  });

  afterEach(() => {
    findCourseAndPopulate.restore();
    userFindOne.restore();
    find.restore();
    getTotalTheoreticalDurationSpy.restore();
    formatCourseWithProgress.restore();
    getCompanyAtCourseRegistrationList.restore();
    UtilsMock.unmockCurrentDate();
  });

  describe('OPERATIONS', () => {
    it('should return courses (webapp)', async () => {
      const trainerId = new ObjectId();
      const coursesList = [
        {
          _id: new ObjectId(),
          type: INTRA,
          misc: 'name',
          name: 'Formation',
          companies: [new ObjectId()],
          subProgram: {
            steps: [{
              _id: new ObjectId(),
              activities: [{ activityHistories: [{}, {}] }],
              name: 'Développement personnel test',
              type: E_LEARNING,
              theoreticalDuration: 'PT5400S',
              areActivitiesValid: false,
            }],
          },
          slots: [
            {
              startDate: '2019-11-06T09:00:00.000Z',
              endDate: '2019-11-06T12:00:00.000Z',
              step: new ObjectId(),
              attendances: [{ _id: new ObjectId() }],
            },
          ],
          trainers: [{ _id: trainerId, identity: { firstname: 'Un nouveau', lastname: 'Prof' } }],
          trainees: [],
          operationsRepresentative: { identity: { firstname: 'charge', lastname: 'operations' } },
          salesRepresentative: { identity: { firstname: 'charge', lastname: 'd\'accompagnement' } },
        },
        {
          _id: new ObjectId(),
          type: INTRA,
          name: 'Super formation',
          misc: 'program',
          companies: [new ObjectId()],
          subProgram: {
            steps: [{
              _id: new ObjectId(),
              activities: [{ activityHistories: [{}, {}] }],
              name: 'Intégrer des nouvelles personnes dans une équipe',
              type: E_LEARNING,
              theoreticalDuration: 'PT5400S',
              areActivitiesValid: false,
            }],
          },
          slots: [
            {
              startDate: '2019-12-06T09:00:00.000Z',
              endDate: '2019-12-06T12:00:00.000Z',
              step: new ObjectId(),
              attendances: [{ _id: new ObjectId() }],
            },
          ],
          trainers: [{ _id: trainerId, identity: { firstname: 'Un autre', lastname: 'Prof' } }],
          trainees: [],
          operationsRepresentative: { identity: { firstname: 'charge', lastname: 'operations' } },
          salesRepresentative: { identity: { firstname: 'charge', lastname: 'd\'accompagnement' } },
        },
      ];

      findCourseAndPopulate.returns(coursesList);

      const query = {
        trainer: trainerId,
        format: 'blended',
        action: 'operations',
        origin: 'webapp',
        isArchived: false,
      };
      const result = await CourseHelper.list(query, credentials);

      expect(result).toMatchObject(coursesList);
      sinon.assert.calledOnceWithExactly(
        findCourseAndPopulate,
        { trainers: trainerId, format: 'blended', archivedAt: { $exists: false } },
        'webapp'
      );
      sinon.assert.notCalled(getTotalTheoreticalDurationSpy);
      sinon.assert.notCalled(userFindOne);
      sinon.assert.notCalled(find);
      sinon.assert.notCalled(formatCourseWithProgress);
      sinon.assert.notCalled(getCompanyAtCourseRegistrationList);
    });

    it('should return courses (mobile)', async () => {
      const now = CompaniDate();
      const trainerIds = [new ObjectId(), new ObjectId()];
      const stepIds = [new ObjectId(), new ObjectId()];
      const attendanceIds = [new ObjectId(), new ObjectId(), new ObjectId()];
      const slotIds = [new ObjectId(), new ObjectId(), new ObjectId()];
      const coursesList = [
        {
          _id: new ObjectId(),
          type: INTRA,
          misc: 'name',
          companies: [new ObjectId()],
          tradeName: 'Formation',
          subProgram: {
            program: { name: 'Formation' },
            steps: [{
              _id: stepIds[0],
              activities: [{ activityHistories: [{}, {}] }],
              name: 'Développement personnel test',
              type: ON_SITE,
              theoreticalDuration: 'PT5400S',
              areActivitiesValid: false,
            }],
          },
          slots: [
            {
              _id: slotIds[0],
              startDate: now.add('P1M').toISO(),
              endDate: now.add('P1MT3600S').toISO(),
              step: { _id: stepIds[0], type: ON_SITE },
              attendances: [{ _id: attendanceIds[0] }],
              trainers: [trainerIds[0]],
            },
            {
              _id: slotIds[1],
              startDate: now.add('P2M').toISO(),
              endDate: now.add('P2MT3600S').toISO(),
              step: { _id: stepIds[0], type: ON_SITE },
              attendances: [{ _id: attendanceIds[1] }],
              trainers: [trainerIds[1]],
            },
          ],
          trainers: [
            { _id: trainerIds[0], identity: { firstname: 'Un nouveau', lastname: 'Prof' } },
            { _id: trainerIds[1], identity: { firstname: 'Un autre', lastname: 'Prof' } },
          ],
          trainees: [],
          operationsRepresentative: { identity: { firstname: 'charge', lastname: 'operations' } },
          salesRepresentative: { identity: { firstname: 'charge', lastname: 'd\'accompagnement' } },
        },
        {
          _id: new ObjectId(),
          type: INTRA,
          misc: 'program',
          companies: [new ObjectId()],
          tradeName: 'Super formation',
          subProgram: {
            program: { name: 'Super formation' },
            steps: [{
              _id: stepIds[1],
              activities: [{ activityHistories: [{}, {}] }],
              name: 'Intégrer des nouvelles personnes dans une équipe',
              type: ON_SITE,
              theoreticalDuration: 'PT5400S',
              areActivitiesValid: false,
            }],
          },
          slots: [
            {
              _id: slotIds[2],
              startDate: now.add('P3M').toISO(),
              endDate: now.add('P3MT3600S').toISO(),
              step: { _id: stepIds[1], type: ON_SITE },
              attendances: [{ _id: attendanceIds[2] }],
              trainers: [trainerIds[0]],
            },
          ],
          trainers: [{ _id: trainerIds[0], identity: { firstname: 'Un nouveau', lastname: 'Prof' } }],
          trainees: [],
          operationsRepresentative: { identity: { firstname: 'charge', lastname: 'operations' } },
          salesRepresentative: { identity: { firstname: 'charge', lastname: 'd\'accompagnement' } },
        },
      ];

      findCourseAndPopulate.returns(coursesList);

      const query = {
        trainer: trainerIds[0],
        format: 'blended',
        action: 'operations',
        origin: 'mobile',
        isArchived: false,
      };
      const result = await CourseHelper.list(query, credentials);

      expect(result).toMatchObject({
        courses: [
          {
            _id: coursesList[0]._id,
            type: INTRA,
            misc: 'name',
            companies: [coursesList[0].companies[0]],
            operationsRepresentative: { identity: { firstname: 'charge', lastname: 'operations' } },
            salesRepresentative: { identity: { firstname: 'charge', lastname: 'd\'accompagnement' } },
            slots: [
              {
                _id: slotIds[0],
                startDate: now.add('P1M').toISO(),
                endDate: now.add('P1MT3600S').toISO(),
                step: { _id: stepIds[0], type: ON_SITE },
                attendances: [{ _id: attendanceIds[0] }],
                trainers: [trainerIds[0]],
              },
              {
                _id: slotIds[1],
                startDate: now.add('P2M').toISO(),
                endDate: now.add('P2MT3600S').toISO(),
                step: { _id: stepIds[0], type: ON_SITE },
                attendances: [{ _id: attendanceIds[1] }],
                trainers: [trainerIds[1]],
              },
            ],
            subProgram: {
              steps: [{
                _id: stepIds[0],
                activities: [{ activityHistories: [{}, {}] }],
                name: 'Développement personnel test',
                type: ON_SITE,
                theoreticalDuration: 'PT5400S',
                areActivitiesValid: false,
              }],
            },
            trainees: [],
            trainers: [
              { _id: trainerIds[0], identity: { firstname: 'Un nouveau', lastname: 'Prof' } },
              { _id: trainerIds[1], identity: { firstname: 'Un autre', lastname: 'Prof' } },
            ],
          },
          {
            _id: coursesList[1]._id,
            type: INTRA,
            misc: 'program',
            companies: [coursesList[1].companies[0]],
            operationsRepresentative: { identity: { firstname: 'charge', lastname: 'operations' } },
            salesRepresentative: { identity: { firstname: 'charge', lastname: 'd\'accompagnement' } },
            slots: [
              {
                _id: slotIds[2],
                startDate: now.add('P3M').toISO(),
                endDate: now.add('P3MT3600S').toISO(),
                step: { _id: stepIds[1], type: ON_SITE },
                attendances: [{ _id: attendanceIds[2] }],
                trainers: [trainerIds[0]],
              },
            ],
            subProgram: {
              steps: [{
                _id: stepIds[1],
                activities: [{ activityHistories: [{}, {}] }],
                name: 'Intégrer des nouvelles personnes dans une équipe',
                type: ON_SITE,
                theoreticalDuration: 'PT5400S',
                areActivitiesValid: false,
              }],
            },
            trainees: [],
            trainers: [{ _id: trainerIds[0], identity: { firstname: 'Un nouveau', lastname: 'Prof' } }],
          },
        ],
        nextSteps: [
          {
            name: 'Formation',
            misc: 'name',
            stepIndex: 0,
            nextSlot: now.add('P1MT3600S').toISO(),
            type: ON_SITE,
            slots: [now.add('P1MT3600S').toISO()],
            _id: slotIds[0],
            progress: undefined,
            courseId: coursesList[0]._id,
          },
          {
            name: 'Super formation',
            misc: 'program',
            stepIndex: 0,
            nextSlot: now.add('P3MT3600S').toISO(),
            type: ON_SITE,
            slots: [now.add('P3MT3600S').toISO()],
            _id: slotIds[2],
            progress: undefined,
            courseId: coursesList[1]._id,
          },
        ],
      });
      sinon.assert.calledOnceWithExactly(
        findCourseAndPopulate,
        { trainers: trainerIds[0], format: 'blended', archivedAt: { $exists: false } },
        'mobile'
      );
      sinon.assert.notCalled(getTotalTheoreticalDurationSpy);
      sinon.assert.notCalled(userFindOne);
      sinon.assert.notCalled(find);
      sinon.assert.notCalled(formatCourseWithProgress);
      sinon.assert.notCalled(getCompanyAtCourseRegistrationList);
    });

    it('should return eLearning courses', async () => {
      const coursesList = [
        {
          misc: 'name',
          subProgram: {
            steps: [
              { _id: new ObjectId(), theoreticalDuration: 'PT2880S' },
              { _id: new ObjectId(), theoreticalDuration: 'PT1080S' },
              { _id: new ObjectId() },
            ],
          },
        },
        { misc: 'program', subProgram: { steps: [] } },
      ];
      const formattedCourseList = [
        { misc: 'name', totalTheoreticalDuration: 'PT3960S' },
        { misc: 'program', totalTheoreticalDuration: 'PT0S' },
      ];

      findCourseAndPopulate.returns(coursesList);

      const query = { format: 'strictly_e_learning', action: 'operations', origin: 'webapp' };
      const result = await CourseHelper.list(query, credentials);

      expect(result).toMatchObject(formattedCourseList);
      sinon.assert.calledOnceWithExactly(
        findCourseAndPopulate,
        { format: 'strictly_e_learning' },
        'webapp'
      );
      sinon.assert.calledTwice(getTotalTheoreticalDurationSpy);
      sinon.assert.notCalled(userFindOne);
      sinon.assert.notCalled(find);
      sinon.assert.notCalled(formatCourseWithProgress);
      sinon.assert.notCalled(getCompanyAtCourseRegistrationList);
    });

    it('should return company courses', async () => {
      const courseIdList = [new ObjectId(), new ObjectId(), new ObjectId(), new ObjectId()];
      const traineeIdList = [new ObjectId(), new ObjectId()];
      const coursesList = [
        { _id: courseIdList[0], misc: 'name', type: INTRA },
        { _id: courseIdList[1], misc: 'name2', type: INTRA },
        { _id: courseIdList[2], misc: 'program', type: INTER_B2B, trainees: [traineeIdList[0]] },
        { _id: courseIdList[3], misc: 'program', type: INTRA_HOLDING, trainees: [traineeIdList[0]] },
      ];
      const returnedList = [
        { _id: courseIdList[0], misc: 'name', type: INTRA },
        { _id: courseIdList[1], misc: 'name2', type: INTRA },
        { _id: courseIdList[2], misc: 'program', type: INTER_B2B, trainees: traineeIdList },
        { _id: courseIdList[3], misc: 'program', type: INTRA_HOLDING, trainees: traineeIdList },
      ];

      findCourseAndPopulate.returns(returnedList);
      getCompanyAtCourseRegistrationList.onCall(0).returns([
        { trainee: traineeIdList[0], company: authCompany },
        { trainee: traineeIdList[1], company: new ObjectId() },
      ]);

      getCompanyAtCourseRegistrationList.onCall(1).returns([
        { trainee: traineeIdList[0], company: authCompany },
        { trainee: traineeIdList[1], company: new ObjectId() },
      ]);

      const query = {
        company: authCompany.toHexString(),
        trainers: ['1234567890abcdef12345678'],
        format: 'blended',
        action: 'operations',
        origin: 'webapp',
      };

      const result = await CourseHelper.list(query, credentials);

      expect(result).toMatchObject(coursesList);
      sinon.assert.calledOnceWithExactly(
        findCourseAndPopulate,
        { companies: authCompany.toHexString(), trainers: ['1234567890abcdef12345678'], format: 'blended' },
        'webapp',
        true
      );
      sinon.assert.notCalled(getTotalTheoreticalDurationSpy);
      sinon.assert.notCalled(userFindOne);
      sinon.assert.notCalled(find);
      sinon.assert.notCalled(formatCourseWithProgress);
      sinon.assert.calledWithExactly(
        getCompanyAtCourseRegistrationList.getCall(0),
        { key: COURSE, value: courseIdList[2] },
        { key: TRAINEE, value: traineeIdList }
      );
      sinon.assert.calledWithExactly(
        getCompanyAtCourseRegistrationList.getCall(1),
        { key: COURSE, value: courseIdList[3] },
        { key: TRAINEE, value: traineeIdList }
      );
    });

    it('should return company eLearning courses', async () => {
      const companyId = new ObjectId();
      const traineeId = new ObjectId();
      const coursesList = [
        {
          accessRules: [],
          format: 'strictly_e_learning',
          trainees: [
            { _id: traineeId, company: { _id: companyId } },
            { _id: new ObjectId(), company: { _id: new ObjectId() } },
            { _id: new ObjectId() },
          ],
          subProgram: {
            steps: [
              { _id: new ObjectId(), theoreticalDuration: 'PT1440S' },
              { _id: new ObjectId(), theoreticalDuration: 'PT5040S' },
              { _id: new ObjectId() },
            ],
          },
        },
        { accessRules: [companyId], format: 'strictly_e_learning', trainees: [], subProgram: { steps: [] } },
      ];
      const filteredCourseList = [
        {
          accessRules: [],
          format: 'strictly_e_learning',
          totalTheoreticalDuration: 'PT6480S',
          trainees: [
            { _id: traineeId, company: { _id: companyId } },
          ],
        },
        { accessRules: [companyId], format: 'strictly_e_learning', totalTheoreticalDuration: 'PT0S', trainees: [] },
      ];

      findCourseAndPopulate.returns(coursesList);

      const query = { company: companyId, format: 'strictly_e_learning', action: 'operations', origin: 'webapp' };
      const result = await CourseHelper.list(query, credentials);
      expect(result).toMatchObject(filteredCourseList);
      sinon.assert.calledOnceWithExactly(
        findCourseAndPopulate,
        { format: 'strictly_e_learning', accessRules: { $in: [companyId, []] } },
        'webapp'
      );
      sinon.assert.calledTwice(getTotalTheoreticalDurationSpy);
      sinon.assert.notCalled(userFindOne);
      sinon.assert.notCalled(find);
      sinon.assert.notCalled(formatCourseWithProgress);
      sinon.assert.notCalled(getCompanyAtCourseRegistrationList);
    });

    it('should return holding courses', async () => {
      const coursesList = [{ _id: new ObjectId(), misc: 'name' }, { _id: new ObjectId(), misc: 'program' }];

      findCourseAndPopulate.returns(coursesList);

      const query = {
        format: 'blended',
        action: 'operations',
        origin: 'webapp',
        isArchived: false,
        holding: credentials.holding._id,
      };
      const result = await CourseHelper.list(query, credentials);

      expect(result).toMatchObject(coursesList);
      sinon.assert.calledOnceWithExactly(
        findCourseAndPopulate,
        {
          format: 'blended',
          archivedAt: { $exists: false },
          $or: [{ companies: { $in: credentials.holding.companies } }, { holding: credentials.holding._id }],
        },
        'webapp'
      );
      sinon.assert.notCalled(getTotalTheoreticalDurationSpy);
      sinon.assert.notCalled(userFindOne);
      sinon.assert.notCalled(find);
      sinon.assert.notCalled(formatCourseWithProgress);
      sinon.assert.notCalled(getCompanyAtCourseRegistrationList);
    });

    it('should return several types courses', async () => {
      const coursesList = [
        { _id: new ObjectId(), misc: 'name', type: INTRA },
        { _id: new ObjectId(), misc: 'program', type: INTER_B2B },
      ];

      findCourseAndPopulate.returns(coursesList);

      const query = {
        format: 'blended',
        action: 'operations',
        origin: 'webapp',
        type: [INTRA, INTER_B2B],
      };
      const result = await CourseHelper.list(query, credentials);

      expect(result).toMatchObject(coursesList);
      sinon.assert.calledOnceWithExactly(
        findCourseAndPopulate,
        {
          format: 'blended',
          type: { $in: [INTRA, INTER_B2B] },
        },
        'webapp'
      );
      sinon.assert.notCalled(getTotalTheoreticalDurationSpy);
      sinon.assert.notCalled(userFindOne);
      sinon.assert.notCalled(find);
      sinon.assert.notCalled(formatCourseWithProgress);
      sinon.assert.notCalled(getCompanyAtCourseRegistrationList);
    });
  });

  describe('PEDAGOGY', () => {
    it('should return courses for trainees, vendor', async () => {
      const traineeOrTutorId = new ObjectId();
      const stepId = new ObjectId();
      const courseIds = [{ _id: new ObjectId() }, { _id: new ObjectId() }];
      const coursesList = [
        {
          misc: 'name',
          _id: courseIds[0]._id,
          format: BLENDED,
          subProgram: {
            steps: [{
              _id: new ObjectId(),
              activities: [{ activityHistories: [{}, {}] }],
              name: 'Développement personnel full stack',
              type: 'e_learning',
              theoreticalDuration: 'PT5400S',
              areActivitiesValid: false,
            },
            {
              _id: stepId,
              activities: [],
              name: 'Développer des équipes agiles et autonomes',
              type: 'on_site',
              areActivitiesValid: true,
            },
            ],
          },
          slots: [
            {
              startDate: '2020-11-03T09:00:00.000Z',
              endDate: '2020-11-03T12:00:00.000Z',
              step: stepId,
              attendances: [{ _id: new ObjectId() }],
            },
            {
              startDate: '2020-11-04T09:01:00.000Z',
              endDate: '2020-11-04T16:01:00.000Z',
              step: stepId,
              attendances: [],
            },
          ],
        },
        {
          misc: 'program',
          _id: courseIds[1]._id,
          format: BLENDED,
          subProgram: {
            steps: [{
              _id: new ObjectId(),
              activities: [{ activityHistories: [{}, {}] }],
              name: 'Brochure : le mal de dos',
              type: 'e_learning',
              theoreticalDuration: 'PT5400S',
              areActivitiesValid: false,
            },
            {
              _id: stepId,
              activities: [],
              name: 'Enjailler son équipe autonome',
              type: 'on_site',
              areActivitiesValid: true,
            }],
          },
          slots: [
            {
              startDate: '2019-11-06T09:00:00.000Z',
              endDate: '2019-11-06T12:00:00.000Z',
              step: stepId,
              attendances: [{ _id: new ObjectId() }],
            },
            {
              startDate: '2019-12-22T09:00:00.000Z',
              endDate: '2019-12-22T16:01:00.000Z',
              step: stepId,
              attendances: [],
            },
          ],
        },
      ];
      const query = { action: 'pedagogy', origin: 'webapp', trainee: traineeOrTutorId };

      find.onCall(0).returns(SinonMongoose.stubChainedQueries(courseIds, ['lean']));
      find.onCall(1).returns(SinonMongoose.stubChainedQueries(coursesList));

      formatCourseWithProgress.onCall(0).returns({
        ...coursesList[0],
        subProgram: {
          ...coursesList[0].subProgram,
          steps: [
            { ...coursesList[0].subProgram.steps[0], progress: { eLearning: 1 } },
            {
              ...coursesList[0].subProgram.steps[1],
              progress: { live: 1, presence: { attendanceDuration: { minutes: 180 }, maxDuration: { minutes: 601 } } },
            },
          ],
        },
        progress: {
          eLearning: 1,
          blended: 1,
          presence: { attendanceDuration: { minutes: 180 }, maxDuration: { minutes: 601 } },
        },
      });
      formatCourseWithProgress.onCall(1).returns({
        ...coursesList[1],
        subProgram: {
          ...coursesList[1].subProgram,
          steps: [
            { ...coursesList[1].subProgram.steps[0], progress: { eLearning: 1 } },
            {
              ...coursesList[1].subProgram.steps[1],
              progress: { live: 1, presence: { attendanceDuration: { minutes: 180 }, maxDuration: { minutes: 601 } } },
            },
          ],
        },
        progress: {
          eLearning: 1,
          blended: 1,
          presence: { attendanceDuration: { minutes: 180 }, maxDuration: { minutes: 601 } },
        },
      });

      const result = await CourseHelper.list(query, credentials);

      expect(result).toMatchObject({
        tutorCourses: [],
        traineeCourses: coursesList.map(
          course => (
            {
              ...course,
              subProgram: {
                ...course.subProgram,
                steps: [
                  { ...course.subProgram.steps[0], progress: { eLearning: 1 } },
                  {
                    ...course.subProgram.steps[1],
                    progress: {
                      live: 1,
                      presence: { attendanceDuration: { minutes: 180 }, maxDuration: { minutes: 601 } },
                    },
                  },
                ],
              },
              progress: {
                eLearning: 1,
                blended: 1,
                presence: { attendanceDuration: { minutes: 180 }, maxDuration: { minutes: 601 } },
              },
            }
          )
        ),
      });

      SinonMongoose.calledWithExactly(
        find,
        [
          {
            query: 'find',
            args: [
              {
                $and: [
                  { $or: [{ trainees: traineeOrTutorId }, { tutors: traineeOrTutorId }] },
                  { $or: [{ format: STRICTLY_E_LEARNING }, { format: BLENDED }] },
                ],
              },
              { _id: 1, tutors: 1 },
            ],
          },
          { query: 'lean' },
        ],
        0
      );

      SinonMongoose.calledWithExactly(
        find,
        [
          {
            query: 'find',
            args: [{ _id: { $in: courseIds.map(c => c._id) } }, { _id: 1, misc: 1, type: 1, format: 1, tradeName: 1 }],
          },
          {
            query: 'populate',
            args: [{
              path: 'subProgram',
              select: 'program steps',
              populate: [
                { path: 'program', select: 'image description' },
                {
                  path: 'steps',
                  select: 'name type activities theoreticalDuration durationCountedPerTrainer',
                  populate: {
                    path: 'activities',
                    select: 'name type cards activityHistories',
                    populate: [{ path: 'activityHistories', match: { user: traineeOrTutorId } }],
                  },
                },
              ],
            }],
          },
          {
            query: 'populate',
            args: [{
              path: 'slots',
              select: 'startDate endDate step trainees trainers',
              populate: [
                { path: 'step', select: 'type durationCountedPerTrainer' },
                {
                  path: 'attendances',
                  match: { trainee: traineeOrTutorId },
                  options: { isVendorUser, requestingOwnInfos: false },
                },
              ],
            }],
          },
          { query: 'lean', args: [{ autopopulate: true, virtuals: true }] },
        ],
        1
      );

      sinon.assert.calledWithExactly(formatCourseWithProgress.getCall(0), coursesList[0], traineeOrTutorId, true);
      sinon.assert.calledWithExactly(formatCourseWithProgress.getCall(1), coursesList[1], traineeOrTutorId, true);
      sinon.assert.notCalled(getCompanyAtCourseRegistrationList);
    });

    it('should return courses for trainees, client', async () => {
      const traineeCompany = new ObjectId();
      const traineeOrTutorId = new ObjectId();
      const stepId = new ObjectId();
      const courseIds = [{ _id: new ObjectId() }, { _id: new ObjectId() }, { _id: new ObjectId() }];
      const coursesList = [
        {
          misc: 'name',
          _id: courseIds[0]._id,
          format: BLENDED,
          subProgram: {
            steps: [{
              _id: new ObjectId(),
              activities: [{ activityHistories: [{}, {}] }],
              name: 'Développement personnel full stack',
              type: 'e_learning',
              theoreticalDuration: 'PT5400S',
              areActivitiesValid: false,
            },
            {
              _id: stepId,
              activities: [],
              name: 'Développer des équipes agiles et autonomes',
              type: 'on_site',
              areActivitiesValid: true,
            },
            ],
          },
          slots: [
            {
              startDate: '2020-11-03T09:00:00.000Z',
              endDate: '2020-11-03T12:00:00.000Z',
              step: stepId,
              attendances: [{ _id: new ObjectId() }],
            },
            {
              startDate: '2020-11-04T09:01:00.000Z',
              endDate: '2020-11-04T16:01:00.000Z',
              step: stepId,
              attendances: [],
            },
          ],
        },
        {
          misc: 'program',
          _id: courseIds[1]._id,
          format: BLENDED,
          subProgram: {
            steps: [{
              _id: new ObjectId(),
              activities: [{ activityHistories: [{}, {}] }],
              name: 'Brochure : le mal de dos',
              type: 'e_learning',
              theoreticalDuration: 'PT5400S',
              areActivitiesValid: false,
            },
            {
              _id: stepId,
              activities: [],
              name: 'Enjailler son équipe autonome',
              type: 'on_site',
              areActivitiesValid: true,
            }],
          },
          slots: [
            {
              startDate: '2019-11-06T09:00:00.000Z',
              endDate: '2019-11-06T12:00:00.000Z',
              step: stepId,
              attendances: [{ _id: new ObjectId() }],
            },
            {
              startDate: '2019-12-22T09:00:00.000Z',
              endDate: '2019-12-22T16:01:00.000Z',
              step: stepId,
              attendances: [],
            },
          ],
        },
        {
          misc: 'program',
          _id: courseIds[2]._id,
          format: BLENDED,
          subProgram: {
            steps: [{
              _id: new ObjectId(),
              activities: [{ activityHistories: [{}, {}] }],
              name: 'Brochure : le mal de tête',
              type: 'e_learning',
              theoreticalDuration: 'PT5400S',
              areActivitiesValid: false,
            },
            {
              _id: stepId,
              activities: [],
              name: 'Enjailler ses bénéficiaires',
              type: 'on_site',
              areActivitiesValid: true,
            }],
          },
          slots: [
            {
              startDate: '2019-11-06T09:00:00.000Z',
              endDate: '2019-11-06T12:00:00.000Z',
              step: stepId,
              attendances: [{ _id: new ObjectId() }],
            },
            {
              startDate: '2019-12-22T09:00:00.000Z',
              endDate: '2019-12-22T16:01:00.000Z',
              step: stepId,
              attendances: [],
            },
          ],
        },
      ];
      const query = { action: 'pedagogy', company: traineeCompany, origin: 'webapp', trainee: traineeOrTutorId };

      find.onCall(0).returns(SinonMongoose.stubChainedQueries(courseIds, ['lean']));
      find.onCall(1).returns(SinonMongoose.stubChainedQueries(coursesList));

      formatCourseWithProgress.onCall(0).returns({
        ...coursesList[0],
        subProgram: {
          ...coursesList[0].subProgram,
          steps: [
            { ...coursesList[0].subProgram.steps[0], progress: { eLearning: 1 } },
            {
              ...coursesList[0].subProgram.steps[1],
              progress: { live: 1, presence: { attendanceDuration: { minutes: 180 }, maxDuration: { minutes: 601 } } },
            },
          ],
        },
        progress: {
          eLearning: 1,
          blended: 1,
          presence: { attendanceDuration: { minutes: 180 }, maxDuration: { minutes: 601 } },
        },
      });
      formatCourseWithProgress.onCall(1).returns({
        ...coursesList[1],
        subProgram: {
          ...coursesList[1].subProgram,
          steps: [
            { ...coursesList[1].subProgram.steps[0], progress: { eLearning: 1 } },
            {
              ...coursesList[1].subProgram.steps[1],
              progress: { live: 1, presence: { attendanceDuration: { minutes: 180 }, maxDuration: { minutes: 601 } } },
            },
          ],
        },
        progress: {
          eLearning: 1,
          blended: 1,
          presence: { attendanceDuration: { minutes: 180 }, maxDuration: { minutes: 601 } },
        },
      });
      getCompanyAtCourseRegistrationList.returns([
        { course: coursesList[0]._id, company: traineeCompany },
        { course: coursesList[1]._id, company: traineeCompany },
        { course: coursesList[2]._id, company: new ObjectId() },
      ]);

      const result = await CourseHelper.list(query, credentials);

      expect(result).toMatchObject({
        tutorCourses: [],
        traineeCourses: [coursesList[0], coursesList[1]].map(
          course => (
            {
              ...course,
              subProgram: {
                ...course.subProgram,
                steps: [
                  { ...course.subProgram.steps[0], progress: { eLearning: 1 } },
                  {
                    ...course.subProgram.steps[1],
                    progress: {
                      live: 1,
                      presence: { attendanceDuration: { minutes: 180 }, maxDuration: { minutes: 601 } },
                    },
                  },
                ],
              },
              progress: {
                eLearning: 1,
                blended: 1,
                presence: { attendanceDuration: { minutes: 180 }, maxDuration: { minutes: 601 } },
              },
            }
          )
        ),
      });

      SinonMongoose.calledWithExactly(
        find,
        [
          {
            query: 'find',
            args: [
              {
                $and: [
                  { $or: [{ trainees: traineeOrTutorId }, { tutors: traineeOrTutorId }] },
                  {
                    $or: [
                      {
                        format: STRICTLY_E_LEARNING,
                        $or: [{ accessRules: [] }, { accessRules: { $in: [traineeCompany] } }],
                      },
                      { format: BLENDED, companies: { $in: [traineeCompany] } },
                    ],
                  },
                ],
              },
              { _id: 1, tutors: 1 },
            ],
          },
          { query: 'lean' },
        ],
        0
      );

      SinonMongoose.calledWithExactly(
        find,
        [
          {
            query: 'find',
            args: [{ _id: { $in: courseIds.map(c => c._id) } }, { _id: 1, misc: 1, type: 1, format: 1, tradeName: 1 }],
          },
          {
            query: 'populate',
            args: [{
              path: 'subProgram',
              select: 'program steps',
              populate: [
                { path: 'program', select: 'image description' },
                {
                  path: 'steps',
                  select: 'name type activities theoreticalDuration durationCountedPerTrainer',
                  populate: {
                    path: 'activities',
                    select: 'name type cards activityHistories',
                    populate: [{ path: 'activityHistories', match: { user: traineeOrTutorId } }],
                  },
                },
              ],
            }],
          },
          {
            query: 'populate',
            args: [{
              path: 'slots',
              select: 'startDate endDate step trainees trainers',
              populate: [
                { path: 'step', select: 'type durationCountedPerTrainer' },
                {
                  path: 'attendances',
                  match: { trainee: traineeOrTutorId, company: { $in: [traineeCompany] } },
                  options: { isVendorUser, requestingOwnInfos: false },
                },
              ],
            }],
          },
          { query: 'lean', args: [{ autopopulate: true, virtuals: true }] },
        ],
        1
      );

      sinon.assert.calledWithExactly(formatCourseWithProgress.getCall(0), coursesList[0], traineeOrTutorId, true);
      sinon.assert.calledWithExactly(formatCourseWithProgress.getCall(1), coursesList[1], traineeOrTutorId, true);
      sinon.assert.calledOnceWithExactly(
        getCompanyAtCourseRegistrationList,
        { key: TRAINEE, value: traineeOrTutorId },
        { key: COURSE, value: coursesList.map(course => course._id) }
      );
    });

    it('should return courses for trainees, holding', async () => {
      const traineeCompany = credentials.holding.companies[0];
      const traineeOrTutorId = new ObjectId();
      const stepId = new ObjectId();
      const courseIds = [{ _id: new ObjectId() }, { _id: new ObjectId() }, { _id: new ObjectId() }];
      const coursesList = [
        {
          misc: 'name',
          _id: courseIds[0]._id,
          format: BLENDED,
          subProgram: {
            steps: [{
              _id: new ObjectId(),
              activities: [{ activityHistories: [{}, {}] }],
              name: 'Développement personnel full stack',
              type: 'e_learning',
              theoreticalDuration: 'PT5400S',
              areActivitiesValid: false,
            },
            {
              _id: stepId,
              activities: [],
              name: 'Développer des équipes agiles et autonomes',
              type: 'on_site',
              areActivitiesValid: true,
            },
            ],
          },
          slots: [
            {
              startDate: '2020-11-03T09:00:00.000Z',
              endDate: '2020-11-03T12:00:00.000Z',
              step: stepId,
              attendances: [{ _id: new ObjectId() }],
            },
            {
              startDate: '2020-11-04T09:01:00.000Z',
              endDate: '2020-11-04T16:01:00.000Z',
              step: stepId,
              attendances: [],
            },
          ],
        },
        {
          misc: 'program',
          _id: courseIds[1]._id,
          format: BLENDED,
          subProgram: {
            steps: [{
              _id: new ObjectId(),
              activities: [{ activityHistories: [{}, {}] }],
              name: 'Brochure : le mal de dos',
              type: 'e_learning',
              theoreticalDuration: 'PT5400S',
              areActivitiesValid: false,
            },
            {
              _id: stepId,
              activities: [],
              name: 'Enjailler son équipe autonome',
              type: 'on_site',
              areActivitiesValid: true,
            }],
          },
          slots: [
            {
              startDate: '2019-11-06T09:00:00.000Z',
              endDate: '2019-11-06T12:00:00.000Z',
              step: stepId,
              attendances: [{ _id: new ObjectId() }],
            },
            {
              startDate: '2019-12-22T09:00:00.000Z',
              endDate: '2019-12-22T16:01:00.000Z',
              step: stepId,
              attendances: [],
            },
          ],
        },
        {
          misc: 'program',
          _id: courseIds[2]._id,
          format: BLENDED,
          subProgram: {
            steps: [{
              _id: new ObjectId(),
              activities: [{ activityHistories: [{}, {}] }],
              name: 'Brochure : le mal de tête',
              type: 'e_learning',
              theoreticalDuration: 'PT5400S',
              areActivitiesValid: false,
            },
            {
              _id: stepId,
              activities: [],
              name: 'Enjailler ses bénéficiaires',
              type: 'on_site',
              areActivitiesValid: true,
            }],
          },
          slots: [
            {
              startDate: '2019-11-06T09:00:00.000Z',
              endDate: '2019-11-06T12:00:00.000Z',
              step: stepId,
              attendances: [{ _id: new ObjectId() }],
            },
            {
              startDate: '2019-12-22T09:00:00.000Z',
              endDate: '2019-12-22T16:01:00.000Z',
              step: stepId,
              attendances: [],
            },
          ],
        },
      ];
      const query = {
        action: 'pedagogy',
        holding: credentials.holding._id,
        origin: 'webapp',
        trainee: traineeOrTutorId,
      };

      find.onCall(0).returns(SinonMongoose.stubChainedQueries(courseIds, ['lean']));
      find.onCall(1).returns(SinonMongoose.stubChainedQueries(coursesList));

      formatCourseWithProgress.onCall(0).returns({
        ...coursesList[0],
        subProgram: {
          ...coursesList[0].subProgram,
          steps: [
            { ...coursesList[0].subProgram.steps[0], progress: { eLearning: 1 } },
            {
              ...coursesList[0].subProgram.steps[1],
              progress: { live: 1, presence: { attendanceDuration: { minutes: 180 }, maxDuration: { minutes: 601 } } },
            },
          ],
        },
        progress: {
          eLearning: 1,
          blended: 1,
          presence: { attendanceDuration: { minutes: 180 }, maxDuration: { minutes: 601 } },
        },
      });
      formatCourseWithProgress.onCall(1).returns({
        ...coursesList[1],
        subProgram: {
          ...coursesList[1].subProgram,
          steps: [
            { ...coursesList[1].subProgram.steps[0], progress: { eLearning: 1 } },
            {
              ...coursesList[1].subProgram.steps[1],
              progress: { live: 1, presence: { attendanceDuration: { minutes: 180 }, maxDuration: { minutes: 601 } } },
            },
          ],
        },
        progress: {
          eLearning: 1,
          blended: 1,
          presence: { attendanceDuration: { minutes: 180 }, maxDuration: { minutes: 601 } },
        },
      });
      getCompanyAtCourseRegistrationList.returns([
        { course: coursesList[0]._id, company: traineeCompany },
        { course: coursesList[1]._id, company: traineeCompany },
        { course: coursesList[2]._id, company: new ObjectId() },
      ]);

      const result = await CourseHelper.list(query, credentials);

      expect(result).toMatchObject({
        tutorCourses: [],
        traineeCourses: [coursesList[0], coursesList[1]].map(
          course => (
            {
              ...course,
              subProgram: {
                ...course.subProgram,
                steps: [
                  { ...course.subProgram.steps[0], progress: { eLearning: 1 } },
                  {
                    ...course.subProgram.steps[1],
                    progress: {
                      live: 1,
                      presence: { attendanceDuration: { minutes: 180 }, maxDuration: { minutes: 601 } },
                    },
                  },
                ],
              },
              progress: {
                eLearning: 1,
                blended: 1,
                presence: { attendanceDuration: { minutes: 180 }, maxDuration: { minutes: 601 } },
              },
            }
          )
        ),
      });

      SinonMongoose.calledWithExactly(
        find,
        [
          {
            query: 'find',
            args: [
              {
                $and: [
                  { $or: [{ trainees: traineeOrTutorId }, { tutors: traineeOrTutorId }] },
                  {
                    $or: [
                      {
                        format: STRICTLY_E_LEARNING,
                        $or: [{ accessRules: [] }, { accessRules: { $in: credentials.holding.companies } }],
                      },
                      { format: BLENDED, companies: { $in: credentials.holding.companies } },
                    ],
                  },
                ],
              },
              { _id: 1, tutors: 1 },
            ],
          },
          { query: 'lean' },
        ],
        0
      );

      SinonMongoose.calledWithExactly(
        find,
        [
          {
            query: 'find',
            args: [{ _id: { $in: courseIds.map(c => c._id) } }, { _id: 1, misc: 1, type: 1, format: 1, tradeName: 1 }],
          },
          {
            query: 'populate',
            args: [{
              path: 'subProgram',
              select: 'program steps',
              populate: [
                { path: 'program', select: 'image description' },
                {
                  path: 'steps',
                  select: 'name type activities theoreticalDuration durationCountedPerTrainer',
                  populate: {
                    path: 'activities',
                    select: 'name type cards activityHistories',
                    populate: [{ path: 'activityHistories', match: { user: traineeOrTutorId } }],
                  },
                },
              ],
            }],
          },
          {
            query: 'populate',
            args: [{
              path: 'slots',
              select: 'startDate endDate step trainees trainers',
              populate: [
                { path: 'step', select: 'type durationCountedPerTrainer' },
                {
                  path: 'attendances',
                  match: { trainee: traineeOrTutorId, company: { $in: credentials.holding.companies } },
                  options: { isVendorUser, requestingOwnInfos: false },
                },
              ],
            }],
          },
          { query: 'lean', args: [{ autopopulate: true, virtuals: true }] },
        ],
        1
      );

      sinon.assert.calledWithExactly(formatCourseWithProgress.getCall(0), coursesList[0], traineeOrTutorId, true);
      sinon.assert.calledWithExactly(formatCourseWithProgress.getCall(1), coursesList[1], traineeOrTutorId, true);
      sinon.assert.calledOnceWithExactly(
        getCompanyAtCourseRegistrationList,
        { key: TRAINEE, value: traineeOrTutorId },
        { key: COURSE, value: coursesList.map(course => course._id) }
      );
    });

    it('should return courses for loggedUser (as trainee)', async () => {
      const traineeOrTutorId = credentials._id;
      const stepId = new ObjectId();
      const slotId = new ObjectId();
      const courseIds = [{ _id: new ObjectId() }, { _id: new ObjectId() }];
      const coursesList = [
        {
          misc: 'name',
          _id: courseIds[0]._id,
          format: BLENDED,
          subProgram: {
            steps: [{
              _id: new ObjectId(),
              activities: [{ activityHistories: [{}, {}] }],
              name: 'Développement personnel full stack',
              type: 'e_learning',
              theoreticalDuration: 'PT5400S',
              areActivitiesValid: false,
            },
            {
              _id: stepId,
              activities: [],
              name: 'Développer des équipes agiles et autonomes',
              type: 'on_site',
              areActivitiesValid: true,
            },
            ],
            program: { name: 'program 0' },
          },
          slots: [
            {
              startDate: '2020-11-03T09:00:00.000Z',
              endDate: '2020-11-03T12:00:00.000Z',
              step: {
                _id: stepId,
                activities: [],
                name: 'Développer des équipes agiles et autonomes',
                type: 'on_site',
                areActivitiesValid: true,
              },
              attendances: [{ _id: new ObjectId() }],
            },
            {
              startDate: '2020-11-04T09:01:00.000Z',
              endDate: '2020-11-04T16:01:00.000Z',
              step: {
                _id: stepId,
                activities: [],
                name: 'Développer des équipes agiles et autonomes',
                type: 'on_site',
                areActivitiesValid: true,
              },
              attendances: [],
            },
          ],
        },
        {
          misc: 'program',
          _id: courseIds[1]._id,
          format: BLENDED,
          tradeName: 'program 1',
          subProgram: {
            steps: [{
              _id: new ObjectId(),
              activities: [{ activityHistories: [{}, {}] }],
              name: 'Brochure : le mal de dos',
              type: 'e_learning',
              theoreticalDuration: 'PT5400S',
              areActivitiesValid: false,
            },
            {
              _id: stepId,
              activities: [],
              name: 'Enjailler son équipe autonome',
              type: 'on_site',
              areActivitiesValid: true,
            }],
            program: { name: 'program 1' },
          },
          slots: [
            {
              _id: slotId,
              startDate: '2019-11-06T09:00:00.000Z',
              endDate: '2019-11-06T12:00:00.000Z',
              step: {
                _id: stepId,
                activities: [],
                name: 'Enjailler son équipe autonome',
                type: 'on_site',
                areActivitiesValid: true,
              },
              attendances: [{ _id: new ObjectId() }],
            },
            {
              startDate: CompaniDate().add('P1D').toISO(),
              endDate: CompaniDate().add('P1DT2H').toISO(),
              step: {
                _id: stepId,
                activities: [],
                name: 'Enjailler son équipe autonome',
                type: 'on_site',
                areActivitiesValid: true,
              },
              attendances: [],
            },
          ],
        },
      ];
      const query = { action: 'pedagogy', origin: 'mobile' };

      find.onCall(0).returns(SinonMongoose.stubChainedQueries(courseIds, ['lean']));
      find.onCall(1).returns(SinonMongoose.stubChainedQueries(coursesList));

      formatCourseWithProgress.onCall(0).returns({
        ...coursesList[0],
        subProgram: {
          ...coursesList[0].subProgram,
          steps: [
            { ...coursesList[0].subProgram.steps[0], progress: { eLearning: 1 } },
            {
              ...coursesList[0].subProgram.steps[1],
              progress: { live: 1, presence: { attendanceDuration: { minutes: 180 }, maxDuration: { minutes: 600 } } },
            },
          ],
        },
        progress: {
          eLearning: 1,
          blended: 1,
          presence: { attendanceDuration: { minutes: 180 }, maxDuration: { minutes: 600 } },
        },
      });
      formatCourseWithProgress.onCall(1).returns({
        ...coursesList[1],
        subProgram: {
          ...coursesList[1].subProgram,
          steps: [
            { ...coursesList[1].subProgram.steps[0], progress: { eLearning: 1 } },
            {
              ...coursesList[1].subProgram.steps[1],
              progress: {
                live: 0.5,
                presence: { attendanceDuration: { minutes: 180 }, maxDuration: { minutes: 300 } },
              },
            },
          ],
        },
        progress: {
          eLearning: 1,
          blended: 0.5,
          presence: { attendanceDuration: { minutes: 180 }, maxDuration: { minutes: 300 } },
        },
      });

      const result = await CourseHelper.list(query, credentials);

      expect(result).toMatchObject({
        tutorCourses: [],
        traineeCourses: {
          achieved: [coursesList[0]].map(
            course => ({
              ...course,
              subProgram: {
                ...course.subProgram,
                steps: [
                  { ...course.subProgram.steps[0], progress: { eLearning: 1 } },
                  {
                    ...course.subProgram.steps[1],
                    progress: {
                      live: 1,
                      presence: { attendanceDuration: { minutes: 180 }, maxDuration: { minutes: 600 } },
                    },
                  },
                ],
              },
              progress: {
                eLearning: 1,
                blended: 1,
                presence: { attendanceDuration: { minutes: 180 }, maxDuration: { minutes: 600 } },
              },
            })
          ),
          onGoing: [coursesList[1]].map(
            course => ({
              ...course,
              subProgram: {
                ...course.subProgram,
                steps: [
                  { ...course.subProgram.steps[0], progress: { eLearning: 1 } },
                  {
                    ...course.subProgram.steps[1],
                    progress: {
                      live: 0.5,
                      presence: { attendanceDuration: { minutes: 180 }, maxDuration: { minutes: 300 } },
                    },
                  },
                ],
              },
              progress: {
                eLearning: 1,
                blended: 0.5,
                presence: { attendanceDuration: { minutes: 180 }, maxDuration: { minutes: 300 } },
              },
            })
          ),
        },
        nextSteps: [
          {
            name: 'program 1',
            misc: 'program',
            stepIndex: 1,
            nextSlot: '2025-03-04T17:00:00.000Z',
            type: ON_SITE,
            _id: slotId,
            slots: ['2019-11-06T12:00:00.000Z', '2025-03-04T17:00:00.000Z'],
            progress: { live: 0.5, presence: { attendanceDuration: { minutes: 180 }, maxDuration: { minutes: 300 } } },
            courseId: courseIds[1]._id,
          },
        ],
      });

      SinonMongoose.calledWithExactly(
        find,
        [
          {
            query: 'find',
            args: [
              {
                $and: [
                  { $or: [{ trainees: traineeOrTutorId }, { tutors: traineeOrTutorId }] },
                  { $or: [{ format: STRICTLY_E_LEARNING }, { format: BLENDED }] },
                ],
              },
              { _id: 1, tutors: 1 },
            ],
          },
          { query: 'lean' },
        ],
        0
      );

      SinonMongoose.calledWithExactly(
        find,
        [
          {
            query: 'find',
            args: [{ _id: { $in: courseIds.map(c => c._id) } }, { _id: 1, misc: 1, type: 1, format: 1, tradeName: 1 }],
          },
          {
            query: 'populate',
            args: [{
              path: 'subProgram',
              select: 'program steps',
              populate: [
                { path: 'program', select: 'image description' },
                {
                  path: 'steps',
                  select: 'name type activities theoreticalDuration durationCountedPerTrainer',
                  populate: {
                    path: 'activities',
                    select: 'name type cards activityHistories',
                    populate: [{ path: 'activityHistories', match: { user: traineeOrTutorId } }],
                  },
                },
              ],
            }],
          },
          {
            query: 'populate',
            args: [{
              path: 'slots',
              select: 'startDate endDate step trainees trainers',
              populate: [
                { path: 'step', select: 'type durationCountedPerTrainer' },
                {
                  path: 'attendances',
                  match: { trainee: traineeOrTutorId },
                  options: { isVendorUser, requestingOwnInfos: true },
                },
              ],
            }],
          },
          { query: 'lean', args: [{ autopopulate: true, virtuals: true }] },
        ],
        1
      );

      sinon.assert.calledWithExactly(formatCourseWithProgress.getCall(0), coursesList[0], credentials._id, true);
      sinon.assert.calledWithExactly(formatCourseWithProgress.getCall(1), coursesList[1], credentials._id, true);
    });

    it('should return courses for tutor', async () => {
      const traineeOrTutorId = credentials._id;
      const stepId = new ObjectId();
      const tutorCourseIds = [new ObjectId()];
      const traineeCourseIds = [new ObjectId()];
      const coursesList = [
        {
          misc: 'name',
          _id: tutorCourseIds[0],
          format: BLENDED,
          tutors: [credentials._id],
          subProgram: {
            _id: new ObjectId(),
            program: { name: 'Programme' },
            steps: [
              { _id: new ObjectId(), type: 'e_learning', theoreticalDuration: 'PT5400S' },
              { _id: new ObjectId(), type: 'on_site' },
            ],
          },
        },
        {
          misc: 'program',
          _id: traineeCourseIds[0],
          format: BLENDED,
          subProgram: {
            steps: [{
              _id: new ObjectId(),
              activities: [{ activityHistories: [{}, {}] }],
              name: 'Brochure : le mal de dos',
              type: 'e_learning',
              theoreticalDuration: 'PT5400S',
              areActivitiesValid: false,
            },
            {
              _id: stepId,
              activities: [],
              name: 'Enjailler son équipe autonome',
              type: 'on_site',
              areActivitiesValid: true,
            }],
          },
          slots: [
            {
              startDate: '2019-11-06T09:00:00.000Z',
              endDate: '2019-11-06T12:00:00.000Z',
              step: stepId,
              attendances: [{ _id: new ObjectId() }],
            },
            {
              startDate: '2019-12-22T09:00:00.000Z',
              endDate: '2019-12-22T16:01:00.000Z',
              step: stepId,
              attendances: [],
            },
          ],
        },
      ];
      const query = { action: 'pedagogy', origin: 'mobile' };

      find
        .onCall(0)
        .returns(
          SinonMongoose
            .stubChainedQueries(
              [{ _id: tutorCourseIds[0], tutors: [credentials._id] }, { _id: traineeCourseIds[0] }],
              ['lean']
            )
        );
      find.onCall(1).returns(SinonMongoose.stubChainedQueries([coursesList[1]]));
      find.onCall(2).returns(SinonMongoose.stubChainedQueries([coursesList[0]]));

      formatCourseWithProgress.onCall(0).returns({
        ...coursesList[1],
        subProgram: {
          ...coursesList[1].subProgram,
          steps: [
            { ...coursesList[1].subProgram.steps[0], progress: { eLearning: 1 } },
            {
              ...coursesList[1].subProgram.steps[1],
              progress: { live: 1, presence: { attendanceDuration: { minutes: 180 }, maxDuration: { minutes: 601 } } },
            },
          ],
        },
        progress: {
          eLearning: 1,
          blended: 1,
          presence: { attendanceDuration: { minutes: 180 }, maxDuration: { minutes: 601 } },
        },
      });

      const result = await CourseHelper.list(query, credentials);

      expect(result).toMatchObject({
        tutorCourses: [coursesList[0]],
        traineeCourses: {
          onGoing: [],
          achieved: [{
            ...coursesList[1],
            subProgram: {
              ...coursesList[1].subProgram,
              steps: [
                { ...coursesList[1].subProgram.steps[0], progress: { eLearning: 1 } },
                {
                  ...coursesList[1].subProgram.steps[1],
                  progress: {
                    live: 1,
                    presence: { attendanceDuration: { minutes: 180 }, maxDuration: { minutes: 601 } },
                  },
                },
              ],
            },
            progress: {
              eLearning: 1,
              blended: 1,
              presence: { attendanceDuration: { minutes: 180 }, maxDuration: { minutes: 601 } },
            },
          }],
        },
        nextSteps: [],
      });

      SinonMongoose.calledWithExactly(
        find,
        [
          {
            query: 'find',
            args: [
              {
                $and: [
                  { $or: [{ trainees: traineeOrTutorId }, { tutors: traineeOrTutorId }] },
                  { $or: [{ format: STRICTLY_E_LEARNING }, { format: BLENDED }] },
                ],
              },
              { _id: 1, tutors: 1 },
            ],
          },
          { query: 'lean' },
        ],
        0
      );
      SinonMongoose.calledWithExactly(
        find,
        [
          {
            query: 'find',
            args: [{ _id: { $in: traineeCourseIds } }, { _id: 1, misc: 1, type: 1, format: 1, tradeName: 1 }],
          },
          {
            query: 'populate',
            args: [{
              path: 'subProgram',
              select: 'program steps',
              populate: [
                { path: 'program', select: 'image description' },
                {
                  path: 'steps',
                  select: 'name type activities theoreticalDuration durationCountedPerTrainer',
                  populate: {
                    path: 'activities',
                    select: 'name type cards activityHistories',
                    populate: [{ path: 'activityHistories', match: { user: traineeOrTutorId } }],
                  },
                },
              ],
            }],
          },
          {
            query: 'populate',
            args: [{
              path: 'slots',
              select: 'startDate endDate step trainees trainers',
              populate: [
                { path: 'step', select: 'type durationCountedPerTrainer' },
                {
                  path: 'attendances',
                  match: { trainee: traineeOrTutorId },
                  options: { isVendorUser, requestingOwnInfos: true },
                },
              ],
            }],
          },
          { query: 'lean', args: [{ autopopulate: true, virtuals: true }] },
        ],
        1
      );
      SinonMongoose.calledWithExactly(
        find,
        [
          {
            query: 'find',
            args: [{ _id: { $in: tutorCourseIds } }, { _id: 1, misc: 1, type: 1, format: 1, tutors: 1, tradeName: 1 }],
          },
          {
            query: 'populate',
            args: [{
              path: 'subProgram',
              select: 'program steps',
              populate: [
                { path: 'program', select: 'image description' },
                { path: 'steps', select: 'type theoreticalDuration' },
              ],
            }],
          },
          { query: 'lean' },
        ],
        2
      );

      sinon.assert.calledOnceWithExactly(formatCourseWithProgress, coursesList[1], credentials._id, true);
    });
  });
});

describe('getCourseProgress', () => {
  it('should get progress for course whose steps only have one progress', async () => {
    const steps = [{
      _id: new ObjectId(),
      activities: [{ activityHistories: [{}, {}] }],
      name: 'Développement personnel full stack',
      type: E_LEARNING,
      areActivitiesValid: false,
      progress: { eLearning: 1 },
    },
    {
      _id: new ObjectId(),
      activities: [{ activityHistories: [{}, {}] }],
      name: 'Développement personnel full stack',
      type: E_LEARNING,
      areActivitiesValid: false,
      progress: { eLearning: 1 },
    }];

    const result = await CourseHelper.getCourseProgress(steps);
    expect(result).toEqual({ blended: 1, eLearning: 1 });
  });

  it('should get progress for course whose on site steps have severals progresses', async () => {
    const steps = [{
      _id: new ObjectId(),
      activities: [{ activityHistories: [{}, {}] }],
      name: 'Développement personnel full stack',
      type: E_LEARNING,
      areActivitiesValid: false,
      progress: { eLearning: 1 },
    },
    {
      _id: new ObjectId(),
      activities: [{ activityHistories: [{}, {}] }],
      name: 'Développement personnel full stack',
      type: ON_SITE,
      areActivitiesValid: false,
      progress: {
        live: 0.75,
        eLearning: 0.5,
        presence: { attendanceDuration: 'PT120M', maxDuration: 'PT180M' },
      },
    }];

    const result = await CourseHelper.getCourseProgress(steps);
    expect(result).toEqual({
      blended: 0.875,
      eLearning: 0.75,
      presence: { attendanceDuration: 'PT120M', maxDuration: 'PT180M' },
    });
  });

  it('should get progress for course whose a step has progress at 0', async () => {
    const steps = [{
      _id: new ObjectId(),
      activities: [{ activityHistories: [{}, {}] }],
      name: 'Développement personnel full stack',
      type: E_LEARNING,
      areActivitiesValid: false,
      progress: { eLearning: 0 },
    },
    {
      _id: new ObjectId(),
      activities: [{ activityHistories: [{}, {}] }],
      name: 'Développement personnel full stack',
      type: ON_SITE,
      areActivitiesValid: false,
      progress: { live: 1, presence: { attendanceDuration: 'PT120M', maxDuration: 'PT180M' } },
    }];

    const result = await CourseHelper.getCourseProgress(steps);
    expect(result).toEqual({
      blended: 0.5,
      eLearning: 0,
      presence: { attendanceDuration: 'PT120M', maxDuration: 'PT180M' },
    });
  });

  it('should get progress for course whose steps have presence progress', async () => {
    const steps = [{
      _id: new ObjectId(),
      activities: [{ activityHistories: [{}, {}] }],
      name: 'Développement personnel full stack',
      type: ON_SITE,
      areActivitiesValid: false,
      progress: {
        eLearning: 1,
        live: 0.5,
        presence: { attendanceDuration: 'PT120M', maxDuration: 'PT240M' },
      },
    },
    {
      _id: new ObjectId(),
      activities: [{ activityHistories: [{}, {}] }],
      name: 'Développement personnel full stack',
      type: ON_SITE,
      areActivitiesValid: false,
      progress: { live: 1, presence: { attendanceDuration: 'PT120M', maxDuration: 'PT180M' } },
    }];

    const result = await CourseHelper.getCourseProgress(steps);
    expect(result).toEqual({
      blended: 0.75,
      eLearning: 1,
      presence: { attendanceDuration: 'PT240M', maxDuration: 'PT420M' },
    });
  });

  it('should return empty object if no step', async () => {
    const steps = [];

    const result = await CourseHelper.getCourseProgress(steps);
    expect(result).toEqual({});
  });
});

describe('formatCourseWithProgress', () => {
  let getProgress;
  let getCourseProgress;
  const credentials = { _id: new ObjectId() };

  beforeEach(() => {
    getCourseProgress = sinon.stub(CourseHelper, 'getCourseProgress');
    getProgress = sinon.stub(StepsHelper, 'getProgress');
  });

  afterEach(() => {
    getCourseProgress.restore();
    getProgress.restore();
  });

  it('should format course with presence progress filtered on concerned slots', async () => {
    const stepId = new ObjectId();
    const course = {
      misc: 'name',
      _id: new ObjectId(),
      subProgram: {
        steps: [{
          _id: new ObjectId(),
          activities: [{ activityHistories: [{}, {}] }],
          name: 'Développement personnel full stack',
          type: 'e_learning',
          areActivitiesValid: false,
        },
        {
          _id: stepId,
          activities: [],
          name: 'Développer des équipes agiles et autonomes',
          type: 'on_site',
          areActivitiesValid: true,
        },
        ],
      },
      slots: [
        {
          startDate: '2020-11-03T09:00:00.000Z',
          endDate: '2020-11-03T12:00:00.000Z',
          step: { _id: stepId },
          attendances: [],
          trainees: [credentials._id],
        },
        {
          startDate: '2020-11-04T09:00:00.000Z',
          endDate: '2020-11-04T16:01:00.000Z',
          step: { _id: stepId },
          attendances: [],
        },
        {
          startDate: '2020-11-05T09:00:00.000Z',
          endDate: '2020-11-05T16:01:00.000Z',
          step: { _id: stepId },
          attendances: [],
          trainees: [new ObjectId()],
        },
      ],
    };
    getProgress.onCall(0).returns({ eLearning: 1 });
    getProgress.onCall(1).returns({
      live: 1,
      presence: { attendanceDuration: { minutes: 0 }, maxDuration: { minutes: 601 } },
    });
    getCourseProgress.returns({
      eLearning: 1,
      blended: 1,
      presence: { attendanceDuration: { minutes: 0 }, maxDuration: { minutes: 601 } },
    });

    const result = await CourseHelper.formatCourseWithProgress(course, credentials._id, true);

    expect(result).toMatchObject({
      ...course,
      slots: [course.slots[0], course.slots[1]],
      subProgram: {
        ...course.subProgram,
        steps: [
          { ...course.subProgram.steps[0], progress: { eLearning: 1 } },
          {
            ...course.subProgram.steps[1],
            progress: { live: 1, presence: { attendanceDuration: { minutes: 0 }, maxDuration: { minutes: 601 } } },
          },
        ],
      },
      progress: {
        eLearning: 1,
        blended: 1,
        presence: { attendanceDuration: { minutes: 0 }, maxDuration: { minutes: 601 } },
      },
    });
    sinon.assert.calledWithExactly(getProgress.getCall(0), course.subProgram.steps[0], [], true);
    sinon.assert.calledWithExactly(
      getProgress.getCall(1),
      course.subProgram.steps[1],
      [course.slots[0], course.slots[1]],
      true
    );
    sinon.assert.calledWithExactly(getCourseProgress.getCall(0), [
      { ...course.subProgram.steps[0], slots: [], progress: { eLearning: 1 } },
      {
        ...course.subProgram.steps[1],
        slots: [course.slots[0], course.slots[1]],
        progress: { live: 1, presence: { attendanceDuration: { minutes: 0 }, maxDuration: { minutes: 601 } } },
      },
    ]);
  });

  it('should format course without presence progress', async () => {
    const stepId = new ObjectId();
    const course = {
      misc: 'name',
      _id: new ObjectId(),
      subProgram: {
        steps: [{
          _id: new ObjectId(),
          activities: [{ activityHistories: [{}, {}] }],
          name: 'Développement personnel full stack',
          type: 'e_learning',
          areActivitiesValid: false,
        },
        {
          _id: stepId,
          activities: [],
          name: 'Développer des équipes agiles et autonomes',
          type: 'on_site',
          areActivitiesValid: true,
        },
        ],
      },
      slots: [{
        startDate: '2020-11-03T09:00:00.000Z',
        endDate: '2020-11-03T12:00:00.000Z',
        step: { _id: stepId },
        attendances: [],
      }, {
        startDate: '2020-11-04T09:00:00.000Z',
        endDate: '2020-11-04T16:01:00.000Z',
        step: { _id: stepId },
        attendances: [],
      }],
    };
    getProgress.onCall(0).returns({ eLearning: 1 });
    getProgress.onCall(1).returns({ live: 1 });
    getCourseProgress.returns({ eLearning: 1, blended: 1 });

    const result = await CourseHelper.formatCourseWithProgress(course, credentials._id);

    expect(result).toMatchObject({
      ...course,
      subProgram: {
        ...course.subProgram,
        steps: [
          { ...course.subProgram.steps[0], progress: { eLearning: 1 } },
          { ...course.subProgram.steps[1], progress: { live: 1 } },
        ],
      },
      progress: { eLearning: 1, blended: 1 },
    });
    sinon.assert.calledWithExactly(getProgress.getCall(0), course.subProgram.steps[0], [], false);
    sinon.assert.calledWithExactly(getProgress.getCall(1), course.subProgram.steps[1], course.slots, false);
    sinon.assert.calledWithExactly(getCourseProgress.getCall(0), [
      { ...course.subProgram.steps[0], slots: [], progress: { eLearning: 1 } },
      { ...course.subProgram.steps[1], slots: course.slots, progress: { live: 1 } },
    ]);
  });

  it('should format course with formatted slots', async () => {
    const stepId = new ObjectId();
    const course = {
      misc: 'name',
      _id: new ObjectId(),
      subProgram: {
        steps: [{
          _id: new ObjectId(),
          activities: [{ activityHistories: [{}, {}] }],
          name: 'Développement personnel full stack',
          type: 'e_learning',
          areActivitiesValid: false,
        },
        {
          _id: stepId,
          activities: [],
          name: 'Développer des équipes agiles et autonomes',
          type: 'on_site',
          areActivitiesValid: true,
        },
        ],
      },
      slots: [{
        startDate: '2020-11-03T09:00:00.000Z',
        endDate: '2020-11-03T12:00:00.000Z',
        step: { _id: stepId },
        attendances: [],
      }, {
        startDate: '2020-11-04T09:00:00.000Z',
        endDate: '2020-11-04T16:01:00.000Z',
        step: { _id: stepId },
        attendances: [],
      }],
    };
    getProgress.onCall(0).returns({ eLearning: 1 });
    getProgress.onCall(1).returns({ live: 1 });
    getCourseProgress.returns({ eLearning: 1, blended: 1 });

    const result = await CourseHelper.formatCourseWithProgress(course, credentials._id, false, true);

    expect(result).toMatchObject({
      ...course,
      slots: ['Mar. 3 nov. 2020', 'Mer. 4 nov. 2020'],
      subProgram: {
        ...course.subProgram,
        steps: [
          { ...course.subProgram.steps[0], progress: { eLearning: 1 } },
          { ...course.subProgram.steps[1], progress: { live: 1 } },
        ],
      },
      progress: { eLearning: 1, blended: 1 },
    });
    sinon.assert.calledWithExactly(getProgress.getCall(0), course.subProgram.steps[0], [], false);
    sinon.assert.calledWithExactly(getProgress.getCall(1), course.subProgram.steps[1], course.slots, false);
    sinon.assert.calledWithExactly(getCourseProgress.getCall(0), [
      { ...course.subProgram.steps[0], slots: [], progress: { eLearning: 1 } },
      { ...course.subProgram.steps[1], slots: course.slots, progress: { live: 1 } },
    ]);
  });
});

describe('getCourse', () => {
  let findOne;
  let formatCourseWithProgress;
  let attendanceCountDocuments;
  const TUTOR_SUBPROGRAM_IDS = new ObjectId();

  beforeEach(() => {
    findOne = sinon.stub(Course, 'findOne');
    formatCourseWithProgress = sinon.stub(CourseHelper, 'formatCourseWithProgress');
    attendanceCountDocuments = sinon.stub(Attendance, 'countDocuments');
    process.env.TUTOR_SUBPROGRAM_IDS = TUTOR_SUBPROGRAM_IDS;
  });
  afterEach(() => {
    findOne.restore();
    formatCourseWithProgress.restore();
    attendanceCountDocuments.restore();
    process.env.TUTOR_SUBPROGRAM_IDS = '';
  });

  describe('OPERATIONS', () => {
    let getCompanyAtCourseRegistrationList;
    const authCompanyId = new ObjectId();
    const otherCompanyId = new ObjectId();
    const traineeIds = [new ObjectId(), new ObjectId()];

    beforeEach(() => {
      getCompanyAtCourseRegistrationList =
        sinon.stub(CourseHistoriesHelper, 'getCompanyAtCourseRegistrationList');
      process.env.MANAGEMENT_COMPANI_EMAIL = 'test@compani.fr';
    });

    afterEach(() => {
      getCompanyAtCourseRegistrationList.restore();
      process.env.MANAGEMENT_COMPANI_EMAIL = '';
    });

    it('should return inter b2b course without trainees filtering (webapp)', async () => {
      const course = {
        _id: new ObjectId(),
        type: INTER_B2B,
        format: BLENDED,
        trainees: [{ _id: traineeIds[0] }, { _id: traineeIds[1] }],
        subProgram: { steps: [{ theoreticalDuration: 'PT3600S' }, { theoreticalDuration: 'PT1800S' }] },
        slots: [{ step: new ObjectId() }],
        bills: [],
      };
      findOne.returns(SinonMongoose.stubChainedQueries(course));
      getCompanyAtCourseRegistrationList.returns([
        { trainee: traineeIds[0], company: authCompanyId },
        { trainee: traineeIds[1], company: otherCompanyId },
      ]);

      const result = await CourseHelper.getCourse(
        { action: OPERATIONS, origin: WEBAPP },
        { _id: course._id },
        { role: { vendor: { name: 'vendor_admin' } }, company: { _id: new ObjectId() } }
      );
      expect(result).toMatchObject({
        ...course,
        totalTheoreticalDuration: 'PT5400S',
        trainees: [
          { _id: traineeIds[0], registrationCompany: authCompanyId },
          { _id: traineeIds[1], registrationCompany: otherCompanyId },
        ],
      });

      SinonMongoose.calledOnceWithExactly(
        findOne,
        [
          { query: 'findOne', args: [{ _id: course._id }] },
          {
            query: 'populate',
            args: [[
              {
                path: 'companies',
                select: 'name',
                populate: { path: 'holding', populate: { path: 'holding', select: 'name' } },
              },
              {
                path: 'trainees',
                select: 'identity.firstname identity.lastname local.email contact picture.link '
                  + 'firstMobileConnectionDate loginCode',
                populate: { path: 'company' },
              },
              {
                path: 'companyRepresentative',
                select: 'identity.firstname identity.lastname contact local.email picture.link',
              },
              {
                path: 'subProgram',
                select: 'program steps paymentPlans hourlyPaymentPlans archivedAt',
                populate: [
                  { path: 'program', select: 'learningGoals' },
                  {
                    path: 'steps',
                    select: 'name type theoreticalDuration durationCountedPerTrainer',
                    populate: { path: 'activities', select: 'name type' },
                  },
                  { path: 'hourlyPaymentPlans.prices.step', select: 'name' },
                ],
              },
              {
                path: 'tutors',
                select: 'identity.firstname identity.lastname contact local.email picture.link '
                  + 'firstMobileConnectionDate loginCode',
              },
              {
                path: 'slots',
                select: 'step startDate endDate address meetingLink trainees trainers trainerBillings',
                populate: [
                  { path: 'trainers', select: 'identity' },
                  { path: 'missingAttendances', select: 'trainee', options: { isVendorUser: true } },
                ],
              },
              { path: 'slotsToPlan', select: '_id step' },
              {
                path: 'trainers',
                select: 'identity.firstname identity.lastname contact local.email picture.link',
              },
              { path: 'accessRules', select: 'name' },
              {
                path: 'billingPurchaseList',
                select: 'billingItem',
                populate: { path: 'billingItem', select: 'name type' },
              },
              {
                path: 'operationsRepresentative',
                select: 'identity.firstname identity.lastname contact local.email picture.link',
              },
              {
                path: 'salesRepresentative',
                select: 'identity.firstname identity.lastname contact local.email picture.link',
              },
              { path: 'contact', select: 'identity.firstname identity.lastname contact' },
              { path: 'questionnaires' },
              { path: 'trainerMissions', select: '_id trainer', options: { isVendorUser: true } },
              {
                path: 'bills',
                select: '_id companies hourlyPaymentPlan maturityDate',
                options: { isVendorUser: true },
              },
            ]],
          },
          { query: 'lean' },
        ]
      );
      sinon.assert.calledOnceWithExactly(
        getCompanyAtCourseRegistrationList,
        { key: COURSE, value: course._id },
        { key: TRAINEE, value: [traineeIds[0], traineeIds[1]] }
      );
      sinon.assert.notCalled(formatCourseWithProgress);
      sinon.assert.notCalled(attendanceCountDocuments);
    });

    it('should return single course with generic operations representative infos (webapp)', async () => {
      const operationsRepresentative = {
        _id: new ObjectId(),
        identity: { firstname: 'Jean', lastname: 'Opération' },
        local: { email: 'jean.operation@compani.fr' },
        contact: { phone: '0123456789', countryCode: '+33' },
        picture: { link: 'link' },
      };
      const course = {
        _id: new ObjectId(),
        type: SINGLE,
        format: BLENDED,
        trainees: [{ _id: traineeIds[0] }],
        subProgram: { steps: [{ theoreticalDuration: 'PT3600S' }] },
        slots: [{ step: new ObjectId() }],
        operationsRepresentative,
        contact: {
          _id: operationsRepresentative._id,
          identity: operationsRepresentative.identity,
          contact: operationsRepresentative.contact,
        },
      };
      findOne.returns(SinonMongoose.stubChainedQueries(course));
      getCompanyAtCourseRegistrationList.returns([{ trainee: traineeIds[0], company: authCompanyId }]);

      const result = await CourseHelper.getCourse(
        { action: OPERATIONS, origin: WEBAPP },
        { _id: course._id },
        { role: { vendor: { name: 'vendor_admin' } }, company: { _id: new ObjectId() } }
      );

      expect(result.operationsRepresentative).toEqual({
        _id: operationsRepresentative._id,
        identity: { firstname: 'Jean', lastname: 'Opération' },
        local: { email: 'test@compani.fr' },
        picture: { link: 'link' },
      });
      expect(result.contact).toEqual({ _id: operationsRepresentative._id });
    });

    it('should return single course with only contact id if contact is not operations representative', async () => {
      const contact = {
        _id: new ObjectId(),
        identity: { firstname: 'Paul', lastname: 'Formateur' },
        contact: { phone: '0123456789', countryCode: '+33' },
      };
      const course = {
        _id: new ObjectId(),
        type: SINGLE,
        format: BLENDED,
        trainees: [{ _id: traineeIds[0] }],
        subProgram: { steps: [{ theoreticalDuration: 'PT3600S' }] },
        slots: [{ step: new ObjectId() }],
        operationsRepresentative: {
          _id: new ObjectId(),
          identity: { firstname: 'Jean', lastname: 'Opération' },
          local: { email: 'jean.operation@compani.fr' },
          contact: { phone: '0987654321', countryCode: '+33' },
        },
        contact,
      };
      findOne.returns(SinonMongoose.stubChainedQueries(course));
      getCompanyAtCourseRegistrationList.returns([{ trainee: traineeIds[0], company: authCompanyId }]);

      const result = await CourseHelper.getCourse(
        { action: OPERATIONS, origin: WEBAPP },
        { _id: course._id },
        { role: { vendor: { name: 'vendor_admin' } }, company: { _id: new ObjectId() } }
      );

      expect(result.operationsRepresentative).toEqual({
        _id: course.operationsRepresentative._id,
        identity: { firstname: 'Jean', lastname: 'Opération' },
        local: { email: 'test@compani.fr' },
      });
      expect(result.contact).toEqual({ _id: contact._id });
    });

    it('should return inter b2b course with trainees filtering on company (webapp)', async () => {
      const course = {
        _id: new ObjectId(),
        type: INTER_B2B,
        format: BLENDED,
        trainees: [{ _id: traineeIds[0] }, { _id: traineeIds[1] }],
        subProgram: { steps: [] },
        slots: [{ step: new ObjectId() }, { step: new ObjectId(), trainees: [traineeIds[1]] }],
      };

      const courseWithFilteredTrainees = {
        type: INTER_B2B,
        trainees: [{ _id: traineeIds[0], registrationCompany: authCompanyId }],
        totalTheoreticalDuration: 'PT0S',
        slots: [course.slots[0]],
      };

      findOne.returns(SinonMongoose.stubChainedQueries(course));
      getCompanyAtCourseRegistrationList.returns([
        { trainee: traineeIds[0], company: authCompanyId },
        { trainee: traineeIds[1], company: otherCompanyId },
      ]);

      const result = await CourseHelper.getCourse(
        { action: OPERATIONS, origin: WEBAPP },
        { _id: course._id },
        { role: { client: { name: 'client_admin' } }, company: { _id: authCompanyId } }
      );

      expect(result).toMatchObject(courseWithFilteredTrainees);
      SinonMongoose.calledOnceWithExactly(
        findOne,
        [
          { query: 'findOne', args: [{ _id: course._id }] },
          {
            query: 'populate',
            args: [
              [
                {
                  path: 'companies',
                  select: 'name',
                  populate: { path: 'holding', populate: { path: 'holding', select: 'name' } },
                },
                {
                  path: 'trainees',
                  select: 'identity.firstname identity.lastname local.email contact picture.link '
                    + 'firstMobileConnectionDate loginCode',
                  populate: { path: 'company' },
                },
                {
                  path: 'companyRepresentative',
                  select: 'identity.firstname identity.lastname contact local.email picture.link',
                },
                {
                  path: 'subProgram',
                  select: 'program steps paymentPlans hourlyPaymentPlans archivedAt',
                  populate: [
                    { path: 'program', select: 'learningGoals' },
                    {
                      path: 'steps',
                      select: 'name type theoreticalDuration durationCountedPerTrainer',
                      populate: { path: 'activities', select: 'name type' },
                    },
                    { path: 'hourlyPaymentPlans.prices.step', select: 'name' },
                  ],
                },
                {
                  path: 'tutors',
                  select: 'identity.firstname identity.lastname contact local.email picture.link '
                    + 'firstMobileConnectionDate loginCode',
                },
                {
                  path: 'slots',
                  select: 'step startDate endDate address meetingLink trainees trainers trainerBillings',
                  populate: [{ path: 'trainers', select: 'identity' }],
                },
                { path: 'slotsToPlan', select: '_id step' },
                {
                  path: 'trainers',
                  select: 'identity.firstname identity.lastname contact local.email picture.link',
                },
                { path: 'accessRules', select: 'name' },
                {
                  path: 'billingPurchaseList',
                  select: 'billingItem',
                  populate: { path: 'billingItem', select: 'name type' },
                },
                {
                  path: 'operationsRepresentative',
                  select: 'identity.firstname identity.lastname contact local.email picture.link',
                },
                {
                  path: 'salesRepresentative',
                  select: 'identity.firstname identity.lastname contact local.email picture.link',
                },
                { path: 'contact', select: 'identity.firstname identity.lastname contact' },
              ]],
          },
          { query: 'lean' },
        ]
      );
      sinon.assert.calledOnceWithExactly(
        getCompanyAtCourseRegistrationList,
        { key: COURSE, value: course._id },
        { key: TRAINEE, value: [traineeIds[0], traineeIds[1]] }
      );
      sinon.assert.notCalled(formatCourseWithProgress);
      sinon.assert.notCalled(attendanceCountDocuments);
    });

    it('should return inter b2b course with trainees filtering on holding (webapp)', async () => {
      const course = {
        _id: new ObjectId(),
        type: INTER_B2B,
        format: BLENDED,
        trainees: [{ _id: traineeIds[0] }, { _id: traineeIds[1] }],
        subProgram: { steps: [] },
        slots: [{ step: new ObjectId() }],
      };

      const courseWithFilteredTrainees = {
        type: INTER_B2B,
        trainees: [{ _id: traineeIds[0], registrationCompany: authCompanyId }],
        totalTheoreticalDuration: 'PT0S',
      };

      findOne.returns(SinonMongoose.stubChainedQueries(course));
      getCompanyAtCourseRegistrationList.returns([
        { trainee: traineeIds[0], company: authCompanyId },
        { trainee: traineeIds[1], company: otherCompanyId },
      ]);

      const result = await CourseHelper.getCourse(
        { action: OPERATIONS, origin: WEBAPP },
        { _id: course._id },
        { role: { holding: { name: 'holding_admin' } }, holding: { _id: new ObjectId(), companies: [authCompanyId] } }
      );

      expect(result).toMatchObject(courseWithFilteredTrainees);
      SinonMongoose.calledOnceWithExactly(
        findOne,
        [
          { query: 'findOne', args: [{ _id: course._id }] },
          {
            query: 'populate',
            args: [
              [
                {
                  path: 'companies',
                  select: 'name',
                  populate: { path: 'holding', populate: { path: 'holding', select: 'name' } },
                },
                {
                  path: 'trainees',
                  select: 'identity.firstname identity.lastname local.email contact picture.link '
                    + 'firstMobileConnectionDate',
                  populate: { path: 'company' },
                },
                {
                  path: 'companyRepresentative',
                  select: 'identity.firstname identity.lastname contact local.email picture.link',
                },
                {
                  path: 'subProgram',
                  select: 'program steps paymentPlans hourlyPaymentPlans archivedAt',
                  populate: [
                    { path: 'program', select: 'learningGoals' },
                    {
                      path: 'steps',
                      select: 'name type theoreticalDuration durationCountedPerTrainer',
                      populate: { path: 'activities', select: 'name type' },
                    },
                    { path: 'hourlyPaymentPlans.prices.step', select: 'name' },
                  ],
                },
                {
                  path: 'tutors',
                  select: 'identity.firstname identity.lastname contact local.email picture.link '
                    + 'firstMobileConnectionDate',
                },
                {
                  path: 'slots',
                  select: 'step startDate endDate address meetingLink trainees trainers trainerBillings',
                  populate: [{ path: 'trainers', select: 'identity' }],
                },
                { path: 'slotsToPlan', select: '_id step' },
                {
                  path: 'trainers',
                  select: 'identity.firstname identity.lastname contact local.email picture.link',
                },
                { path: 'accessRules', select: 'name' },
                {
                  path: 'billingPurchaseList',
                  select: 'billingItem',
                  populate: { path: 'billingItem', select: 'name type' },
                },
                {
                  path: 'operationsRepresentative',
                  select: 'identity.firstname identity.lastname contact local.email picture.link',
                },
                {
                  path: 'salesRepresentative',
                  select: 'identity.firstname identity.lastname contact local.email picture.link',
                },
                { path: 'contact', select: 'identity.firstname identity.lastname contact' },
              ]],
          },
          { query: 'lean' },
        ]
      );
      sinon.assert.calledOnceWithExactly(
        getCompanyAtCourseRegistrationList,
        { key: COURSE, value: course._id },
        { key: TRAINEE, value: [traineeIds[0], traineeIds[1]] }
      );
      sinon.assert.notCalled(formatCourseWithProgress);
      sinon.assert.notCalled(attendanceCountDocuments);
    });

    it('should return course for trainer (mobile)', async () => {
      const course = {
        _id: new ObjectId(),
        type: INTER_B2B,
        format: BLENDED,
        trainees: [{ _id: traineeIds[0] }, { _id: traineeIds[1] }],
        subProgram: { steps: [{ theoreticalDuration: 'PT3600S' }, { theoreticalDuration: 'PT1800S' }] },
      };
      findOne.returns(SinonMongoose.stubChainedQueries(course));
      getCompanyAtCourseRegistrationList.returns([
        { trainee: traineeIds[0], company: authCompanyId },
        { trainee: traineeIds[1], company: otherCompanyId },
      ]);

      const result = await CourseHelper.getCourse(
        { action: OPERATIONS, origin: MOBILE },
        { _id: course._id },
        { role: { vendor: { name: 'trainer' } }, company: { _id: new ObjectId() } }
      );
      expect(result).toMatchObject({
        ...course,
        totalTheoreticalDuration: 'PT5400S',
        trainees: [
          { _id: traineeIds[0], registrationCompany: authCompanyId },
          { _id: traineeIds[1], registrationCompany: otherCompanyId },
        ],
      });

      SinonMongoose.calledOnceWithExactly(
        findOne,
        [
          { query: 'findOne', args: [{ _id: course._id }] },
          {
            query: 'populate',
            args: [[
              { path: 'companies', select: 'name' },
              {
                path: 'trainees',
                select: 'identity.firstname identity.lastname local.email contact picture.link '
                  + 'firstMobileConnectionDate loginCode',
                populate: { path: 'company' },
              },
              {
                path: 'companyRepresentative',
                select: 'identity.firstname identity.lastname contact local.email picture.link',
              },
              {
                path: 'subProgram',
                select: 'program steps',
                populate: [
                  { path: 'program', select: 'learningGoals' },
                  { path: 'steps', select: 'name' },
                ],
              },
              {
                path: 'slots',
                select: 'step startDate endDate trainees trainers',
                options: { sort: { startDate: 1 } },
                populate: { path: 'missingAttendances', select: 'trainee', options: { isVendorUser: true } },
              },
            ]],
          },
          { query: 'lean' },
        ]
      );
      sinon.assert.calledOnceWithExactly(
        getCompanyAtCourseRegistrationList,
        { key: COURSE, value: course._id },
        { key: TRAINEE, value: [traineeIds[0], traineeIds[1]] }
      );
      sinon.assert.notCalled(formatCourseWithProgress);
      sinon.assert.notCalled(attendanceCountDocuments);
    });

    it('should return eLearning course with trainees filtering (webapp)', async () => {
      const course = {
        _id: new ObjectId(),
        type: INTER_B2C,
        format: E_LEARNING,
        trainees: [{ _id: new ObjectId(), company: authCompanyId }],
        subProgram: {
          steps: [{
            _id: new ObjectId(),
            activities: [],
            name: 'Développement personnel',
            type: 'e_learning',
            theoreticalDuration: 'PT5400S',
            areActivitiesValid: false,
          }],
        },
      };
      findOne.returns(SinonMongoose.stubChainedQueries(course));

      const result = await CourseHelper.getCourse(
        { action: OPERATIONS, origin: WEBAPP },
        { _id: course._id },
        { role: { client: { name: 'client_admin' } }, company: { _id: authCompanyId } }
      );
      expect(result).toMatchObject({
        ...course,
        totalTheoreticalDuration: 'PT5400S',
      });

      SinonMongoose.calledOnceWithExactly(
        findOne,
        [
          { query: 'findOne', args: [{ _id: course._id }] },
          {
            query: 'populate',
            args: [[
              {
                path: 'companies',
                select: 'name',
                populate: { path: 'holding', populate: { path: 'holding', select: 'name' } },
              },
              {
                path: 'trainees',
                select: 'identity.firstname identity.lastname local.email contact picture.link '
                  + 'firstMobileConnectionDate loginCode',
                populate: { path: 'company' },

              },
              {
                path: 'companyRepresentative',
                select: 'identity.firstname identity.lastname contact local.email picture.link',
              },
              {
                path: 'subProgram',
                select: 'program steps paymentPlans hourlyPaymentPlans archivedAt',
                populate: [
                  { path: 'program', select: 'learningGoals' },
                  {
                    path: 'steps',
                    select: 'name type theoreticalDuration durationCountedPerTrainer',
                    populate: { path: 'activities', select: 'name type' },
                  },
                  { path: 'hourlyPaymentPlans.prices.step', select: 'name' },
                ],
              },
              {
                path: 'tutors',
                select: 'identity.firstname identity.lastname contact local.email picture.link '
                  + 'firstMobileConnectionDate loginCode',
              },
              {
                path: 'slots',
                select: 'step startDate endDate address meetingLink trainees trainers trainerBillings',
                populate: [{ path: 'trainers', select: 'identity' }],
              },
              { path: 'slotsToPlan', select: '_id step' },
              {
                path: 'trainers',
                select: 'identity.firstname identity.lastname contact local.email picture.link',
              },
              { path: 'accessRules', select: 'name' },
              {
                path: 'billingPurchaseList',
                select: 'billingItem',
                populate: { path: 'billingItem', select: 'name type' },
              },
              {
                path: 'operationsRepresentative',
                select: 'identity.firstname identity.lastname contact local.email picture.link',
              },
              {
                path: 'salesRepresentative',
                select: 'identity.firstname identity.lastname contact local.email picture.link',
              },
              { path: 'contact', select: 'identity.firstname identity.lastname contact' },
            ]],
          },
          { query: 'lean' },
        ]
      );
      sinon.assert.notCalled(getCompanyAtCourseRegistrationList);
      sinon.assert.notCalled(formatCourseWithProgress);
      sinon.assert.notCalled(attendanceCountDocuments);
    });
  });

  describe('PEDAGOGY', () => {
    beforeEach(() => {
      process.env.MANAGEMENT_COMPANI_EMAIL = 'test@compani.fr';
    });

    afterEach(() => {
      process.env.MANAGEMENT_COMPANI_EMAIL = '';
    });

    it('should return elearning course for trainee', async () => {
      const authCompanyId = new ObjectId();
      const loggedUser = {
        _id: new ObjectId(),
        role: { client: { name: 'client_admin' } },
        company: { _id: authCompanyId },
      };
      const course = {
        _id: new ObjectId(),
        type: INTER_B2C,
        subProgram: {
          isStrictlyELearning: true,
          steps: [{
            _id: new ObjectId(),
            activities: [{ activityHistories: [{}, {}] }],
            name: 'Développement personnel full stack',
            type: 'e_learning',
            areActivitiesValid: false,
            theoreticalDuration: 'PT1800S',
          },
          ],
        },
        trainers: [
          { _id: new ObjectId(), identity: { firstname: 'Paul', lastName: 'Durand' }, biography: 'voici ma bio' },
        ],
        trainees: [new ObjectId(), new ObjectId()],
        tutors: [{ _id: new ObjectId(), identity: { firstname: 'Pauline', lastName: 'Durand' } }],
      };

      findOne.returns(SinonMongoose.stubChainedQueries(course, ['populate', 'select', 'lean']));

      formatCourseWithProgress.returns({
        ...omit(course, 'trainees'),
        subProgram: {
          ...course.subProgram,
          steps: [{ ...course.subProgram.steps[0], progress: { eLearning: 1 } }],
        },
        progress: { eLearning: 1 },
      });

      const result = await CourseHelper.getCourse({ action: PEDAGOGY }, { _id: course._id }, loggedUser);
      expect(result).toMatchObject({
        ...omit(course, 'trainees'),
        subProgram: {
          ...course.subProgram,
          steps: [{ ...course.subProgram.steps[0], progress: { eLearning: 1 } }],
        },
        progress: { eLearning: 1 },
      });

      SinonMongoose.calledOnceWithExactly(
        findOne,
        [
          { query: 'findOne', args: [{ _id: course._id }] },
          {
            query: 'populate',
            args: [{
              path: 'subProgram',
              select: 'program steps',
              populate: [
                { path: 'program', select: 'name image description learningGoals' },
                {
                  path: 'steps',
                  select: 'name type activities theoreticalDuration',
                  populate: {
                    path: 'activities',
                    select: 'name type cards activityHistories',
                    populate: [
                      { path: 'activityHistories', match: { user: loggedUser._id } },
                      { path: 'cards', select: 'template' },
                    ],
                  },
                },
              ],
            }],
          },
          {
            query: 'populate',
            args: [
              {
                path: 'slots',
                select: 'startDate endDate step address meetingLink trainees trainers',
                populate: { path: 'step', select: 'type durationCountedPerTrainer' },
                options: { sort: { startDate: 1 } },
              },
            ],
          },
          { query: 'populate', args: [{ path: 'slotsToPlan', select: '_id' }] },
          {
            query: 'populate',
            args: [{ path: 'trainers', select: 'identity.firstname identity.lastname biography picture' }],
          },
          { query: 'populate', args: [{ path: 'tutors', select: 'identity.firstname identity.lastname picture' }] },
          {
            query: 'populate',
            args: [{ path: 'contact', select: 'identity.firstname identity.lastname contact local.email' }],
          },
          {
            query: 'populate',
            args: [{
              path: 'attendanceSheets',
              match: { $or: [{ trainee: loggedUser._id }, { 'slots.traineesSignature.traineeId': loggedUser._id }] },
              options: { requestingOwnInfos: true },
              populate: [
                { path: 'slots.slotId', select: 'startDate endDate step' }, { path: 'trainer', select: 'identity' },
              ],
            }],
          },
          {
            query: 'populate',
            args: [{ path: 'questionnaires' }],
          },
          {
            query: 'select',
            args: [
              '_id misc format type trainees gSheetId certificateGenerationMode tradeName operationsRepresentative',
            ],
          },
          { query: 'lean', args: [{ virtuals: true, autopopulate: true }] },
        ]
      );

      sinon.assert.calledOnceWithExactly(formatCourseWithProgress, course, null, false, true);
      sinon.assert.notCalled(attendanceCountDocuments);
    });

    it('should return blended course for trainee (no attendance on last slot)', async () => {
      const authCompanyId = new ObjectId();
      const loggedUser = {
        _id: new ObjectId(),
        role: { client: { name: 'client_admin' } },
        company: { _id: authCompanyId },
      };
      const stepId = new ObjectId();
      const slotIds = [new ObjectId(), new ObjectId()];
      const course = {
        _id: new ObjectId(),
        type: INTRA,
        certificateGenerationMode: GLOBAL,
        subProgram: {
          isStrictlyELearning: false,
          steps: [{
            _id: new ObjectId(),
            activities: [{ activityHistories: [{}, {}] }],
            name: 'Développement personnel full stack',
            type: 'e_learning',
            areActivitiesValid: false,
            theoreticalDuration: 'PT1800S',
          },
          {
            _id: stepId,
            activities: [],
            name: 'Développer des équipes agiles et autonomes',
            type: 'on_site',
            areActivitiesValid: true,
            theoreticalDuration: 'PT12600S',
          },
          ],
        },
        slots: [
          {
            _id: slotIds[0],
            startDate: '2020-11-03T09:00:00.000Z',
            endDate: '2020-11-03T12:00:00.000Z',
            step: stepId,
            attendances: [{ _id: loggedUser._id }],
          },
          {
            _id: slotIds[1],
            startDate: '2020-11-04T09:00:00.000Z',
            endDate: '2020-11-04T16:01:00.000Z',
            step: stepId,
            attendances: [],
          },
        ],
        slotsToPlan: [],
        trainers: [
          { _id: new ObjectId(), identity: { firstname: 'Paul', lastName: 'Durand' }, biography: 'voici ma bio' },
        ],
        trainees: [new ObjectId(), new ObjectId()],

      };

      findOne.returns(SinonMongoose.stubChainedQueries(course, ['populate', 'select', 'lean']));
      attendanceCountDocuments.returns(1);

      formatCourseWithProgress.returns({
        ...omit(course, 'trainees'),
        subProgram: {
          ...course.subProgram,
          steps: [
            { ...course.subProgram.steps[0], progress: { eLearning: 1 } },
            {
              ...course.subProgram.steps[1],
              progress: { live: 1 },
            },
          ],
        },
        progress: { eLearning: 1, blended: 1 },
        slots: ['Mar. 3 nov. 2020', 'Mer. 4 nov. 2020'],
      });

      const result = await CourseHelper.getCourse({ action: PEDAGOGY }, { _id: course._id }, loggedUser);

      expect(result).toMatchObject({
        ...omit(course, 'trainees'),
        areLastSlotAttendancesValidated: false,
        subProgram: {
          ...course.subProgram,
          steps: [
            { ...course.subProgram.steps[0], progress: { eLearning: 1 } },
            {
              ...course.subProgram.steps[1],
              progress: { live: 1 },
            },
          ],
        },
        progress: { eLearning: 1, blended: 1 },
        slots: ['Mar. 3 nov. 2020', 'Mer. 4 nov. 2020'],
      });

      SinonMongoose.calledOnceWithExactly(
        findOne,
        [
          { query: 'findOne', args: [{ _id: course._id }] },
          {
            query: 'populate',
            args: [{
              path: 'subProgram',
              select: 'program steps',
              populate: [
                { path: 'program', select: 'name image description learningGoals' },
                {
                  path: 'steps',
                  select: 'name type activities theoreticalDuration',
                  populate: {
                    path: 'activities',
                    select: 'name type cards activityHistories',
                    populate: [
                      { path: 'activityHistories', match: { user: loggedUser._id } },
                      { path: 'cards', select: 'template' },
                    ],
                  },
                },
              ],
            }],
          },
          {
            query: 'populate',
            args: [
              {
                path: 'slots',
                select: 'startDate endDate step address meetingLink trainees trainers',
                populate: { path: 'step', select: 'type durationCountedPerTrainer' },
                options: { sort: { startDate: 1 } },
              },
            ],
          },
          { query: 'populate', args: [{ path: 'slotsToPlan', select: '_id' }] },
          {
            query: 'populate',
            args: [{ path: 'trainers', select: 'identity.firstname identity.lastname biography picture' }],
          },
          { query: 'populate', args: [{ path: 'tutors', select: 'identity.firstname identity.lastname picture' }] },
          {
            query: 'populate',
            args: [{ path: 'contact', select: 'identity.firstname identity.lastname contact local.email' }],
          },
          {
            query: 'populate',
            args: [{
              path: 'attendanceSheets',
              match: { $or: [{ trainee: loggedUser._id }, { 'slots.traineesSignature.traineeId': loggedUser._id }] },
              options: { requestingOwnInfos: true },
              populate: [
                { path: 'slots.slotId', select: 'startDate endDate step' }, { path: 'trainer', select: 'identity' },
              ],
            }],
          },
          {
            query: 'populate',
            args: [{ path: 'questionnaires' }],
          },
          {
            query: 'select',
            args: [
              '_id misc format type trainees gSheetId certificateGenerationMode tradeName operationsRepresentative',
            ],
          },
          { query: 'lean', args: [{ virtuals: true, autopopulate: true }] },
        ]
      );

      sinon.assert.calledOnceWithExactly(formatCourseWithProgress, course, loggedUser._id, false, true);
      sinon.assert.calledOnceWithExactly(
        attendanceCountDocuments,
        { trainee: loggedUser._id, courseSlot: { $in: slotIds } });
    });

    it('should return blended course for trainee (attendance on last concerned slot)', async () => {
      const authCompanyId = new ObjectId();
      const loggedUser = {
        _id: new ObjectId(),
        role: { client: { name: 'client_admin' } },
        company: { _id: authCompanyId },
      };
      const stepId = new ObjectId();
      const slotIds = [new ObjectId(), new ObjectId(), new ObjectId()];
      const course = {
        _id: new ObjectId(),
        type: INTRA,
        certificateGenerationMode: GLOBAL,
        subProgram: {
          isStrictlyELearning: false,
          steps: [{
            _id: new ObjectId(),
            activities: [{ activityHistories: [{}, {}] }],
            name: 'Développement personnel full stack',
            type: 'e_learning',
            areActivitiesValid: false,
            theoreticalDuration: 'PT1800S',
          },
          {
            _id: stepId,
            activities: [],
            name: 'Développer des équipes agiles et autonomes',
            type: 'on_site',
            areActivitiesValid: true,
            theoreticalDuration: 'PT12600S',
          },
          ],
        },
        slots: [
          {
            _id: slotIds[0],
            startDate: '2020-11-03T09:00:00.000Z',
            endDate: '2020-11-03T12:00:00.000Z',
            step: stepId,
            attendances: [{ _id: loggedUser._id }],
          },
          {
            _id: slotIds[1],
            startDate: '2020-11-04T09:00:00.000Z',
            endDate: '2020-11-04T16:01:00.000Z',
            step: stepId,
            attendances: [{ _id: loggedUser._id }],
          },
          {
            _id: slotIds[2],
            startDate: '2022-11-04T09:00:00.000Z',
            endDate: '2022-11-04T16:01:00.000Z',
            step: stepId,
            trainees: [new ObjectId()],
          },
        ],
        slotsToPlan: [],
        trainers: [
          { _id: new ObjectId(), identity: { firstname: 'Paul', lastName: 'Durand' }, biography: 'voici ma bio' },
        ],
        trainees: [new ObjectId(), new ObjectId()],
      };

      findOne.returns(SinonMongoose.stubChainedQueries(course, ['populate', 'select', 'lean']));
      attendanceCountDocuments.returns(2);

      formatCourseWithProgress.returns({
        ...omit(course, 'trainees'),
        subProgram: {
          ...course.subProgram,
          steps: [
            { ...course.subProgram.steps[0], progress: { eLearning: 1 } },
            {
              ...course.subProgram.steps[1],
              progress: { live: 1 },
            },
          ],
        },
        progress: { eLearning: 1, blended: 1 },
        slots: ['Mar. 3 nov. 2020', 'Mer. 4 nov. 2020'],
      });

      const result = await CourseHelper.getCourse({ action: PEDAGOGY }, { _id: course._id }, loggedUser);

      expect(result).toMatchObject({
        ...omit(course, 'trainees'),
        areLastSlotAttendancesValidated: true,
        subProgram: {
          ...course.subProgram,
          steps: [
            { ...course.subProgram.steps[0], progress: { eLearning: 1 } },
            {
              ...course.subProgram.steps[1],
              progress: { live: 1 },
            },
          ],
        },
        progress: { eLearning: 1, blended: 1 },
        slots: ['Mar. 3 nov. 2020', 'Mer. 4 nov. 2020'],
      });

      SinonMongoose.calledOnceWithExactly(
        findOne,
        [
          { query: 'findOne', args: [{ _id: course._id }] },
          {
            query: 'populate',
            args: [{
              path: 'subProgram',
              select: 'program steps',
              populate: [
                { path: 'program', select: 'name image description learningGoals' },
                {
                  path: 'steps',
                  select: 'name type activities theoreticalDuration',
                  populate: {
                    path: 'activities',
                    select: 'name type cards activityHistories',
                    populate: [
                      { path: 'activityHistories', match: { user: loggedUser._id } },
                      { path: 'cards', select: 'template' },
                    ],
                  },
                },
              ],
            }],
          },
          {
            query: 'populate',
            args: [
              {
                path: 'slots',
                select: 'startDate endDate step address meetingLink trainees trainers',
                populate: { path: 'step', select: 'type durationCountedPerTrainer' },
                options: { sort: { startDate: 1 } },
              },
            ],
          },
          { query: 'populate', args: [{ path: 'slotsToPlan', select: '_id' }] },
          {
            query: 'populate',
            args: [{ path: 'trainers', select: 'identity.firstname identity.lastname biography picture' }],
          },
          { query: 'populate', args: [{ path: 'tutors', select: 'identity.firstname identity.lastname picture' }] },
          {
            query: 'populate',
            args: [{ path: 'contact', select: 'identity.firstname identity.lastname contact local.email' }],
          },
          {
            query: 'populate',
            args: [{
              path: 'attendanceSheets',
              match: { $or: [{ trainee: loggedUser._id }, { 'slots.traineesSignature.traineeId': loggedUser._id }] },
              options: { requestingOwnInfos: true },
              populate: [
                { path: 'slots.slotId', select: 'startDate endDate step' }, { path: 'trainer', select: 'identity' },
              ],
            }],
          },
          {
            query: 'populate',
            args: [{ path: 'questionnaires' }],
          },
          {
            query: 'select',
            args: [
              '_id misc format type trainees gSheetId certificateGenerationMode tradeName operationsRepresentative',
            ],
          },
          { query: 'lean', args: [{ virtuals: true, autopopulate: true }] },
        ]
      );

      sinon.assert.calledOnceWithExactly(formatCourseWithProgress, course, loggedUser._id, false, true);
      sinon.assert.calledOnceWithExactly(
        attendanceCountDocuments,
        { trainee: loggedUser._id, courseSlot: { $in: [slotIds[0], slotIds[1]] } }
      );
    });

    it('should return course as trainer', async () => {
      const authCompanyId = new ObjectId();
      const loggedUser = {
        _id: new ObjectId(),
        role: { vendor: { name: 'trainer' } },
        company: { _id: authCompanyId },
      };
      const courseId = new ObjectId();
      const stepId = new ObjectId();
      const course = {
        _id: courseId,
        type: INTRA,
        certificateGenerationMode: GLOBAL,
        subProgram: {
          isStrictlyELearning: false,
          steps: [{
            activities: [{ activityHistories: [{ user: loggedUser._id }, { user: loggedUser._id }] }],
            name: 'Développement personnel full stack',
            type: 'e_learning',
            areActivitiesValid: false,
            theoreticalDuration: 'PT1800S',
          },
          {
            _id: stepId,
            activities: [],
            name: 'Développer des équipes agiles et autonomes',
            type: 'on_site',
            areActivitiesValid: true,
            theoreticalDuration: 'PT12600S',
          },
          ],
        },
        slots: [{ step: { _id: stepId }, startDate: '2020-11-03T09:00:00.000Z', endDate: '2020-11-03T12:00:00.000Z' }],
        slotsToPlan: [],
        trainers: [{ _id: loggedUser._id }],
        trainees: [new ObjectId(), new ObjectId()],
      };

      findOne.returns(SinonMongoose.stubChainedQueries(course, ['populate', 'select', 'lean']));

      const result = await CourseHelper.getCourse({ action: PEDAGOGY }, { _id: course._id }, loggedUser);

      expect(result).toMatchObject({
        _id: courseId,
        subProgram: {
          isStrictlyELearning: false,
          steps: [{
            activities: [{ }],
            name: 'Développement personnel full stack',
            type: 'e_learning',
            areActivitiesValid: false,
            theoreticalDuration: 'PT1800S',
          },
          {
            _id: stepId,
            activities: [],
            name: 'Développer des équipes agiles et autonomes',
            type: 'on_site',
            areActivitiesValid: true,
            theoreticalDuration: 'PT12600S',
            slots: [
              { step: { _id: stepId }, startDate: '2020-11-03T09:00:00.000Z', endDate: '2020-11-03T12:00:00.000Z' },
            ],
          },
          ],
        },
        slots: ['Mar. 3 nov. 2020'],
        trainers: [{ _id: loggedUser._id }],
      });

      SinonMongoose.calledOnceWithExactly(
        findOne,
        [
          { query: 'findOne', args: [{ _id: course._id }] },
          {
            query: 'populate',
            args: [{
              path: 'subProgram',
              select: 'program steps',
              populate: [
                { path: 'program', select: 'name image description learningGoals' },
                {
                  path: 'steps',
                  select: 'name type activities theoreticalDuration',
                  populate: {
                    path: 'activities',
                    select: 'name type cards activityHistories',
                    populate: [
                      { path: 'activityHistories', match: { user: loggedUser._id } },
                      { path: 'cards', select: 'template' },
                    ],
                  },
                },
              ],
            }],
          },
          {
            query: 'populate',
            args: [
              {
                path: 'slots',
                select: 'startDate endDate step address meetingLink trainees trainers',
                populate: { path: 'step', select: 'type durationCountedPerTrainer' },
                options: { sort: { startDate: 1 } },
              },
            ],
          },
          { query: 'populate', args: [{ path: 'slotsToPlan', select: '_id' }] },
          {
            query: 'populate',
            args: [{ path: 'trainers', select: 'identity.firstname identity.lastname biography picture' }],
          },
          { query: 'populate', args: [{ path: 'tutors', select: 'identity.firstname identity.lastname picture' }] },
          {
            query: 'populate',
            args: [{ path: 'contact', select: 'identity.firstname identity.lastname contact local.email' }],
          },
          {
            query: 'populate',
            args: [{
              path: 'attendanceSheets',
              match: { $or: [{ trainee: loggedUser._id }, { 'slots.traineesSignature.traineeId': loggedUser._id }] },
              options: { requestingOwnInfos: true },
              populate: [
                { path: 'slots.slotId', select: 'startDate endDate step' }, { path: 'trainer', select: 'identity' },
              ],
            }],
          },
          {
            query: 'populate',
            args: [{ path: 'questionnaires' }],
          },
          {
            query: 'select',
            args: [
              '_id misc format type trainees gSheetId certificateGenerationMode tradeName operationsRepresentative',
            ],
          },
          { query: 'lean', args: [{ virtuals: true, autopopulate: true }] },
        ]
      );

      sinon.assert.notCalled(formatCourseWithProgress);
      sinon.assert.notCalled(attendanceCountDocuments);
    });

    it('should return generic contact infos if contact is operations representative of single course', async () => {
      const loggedUser = { _id: new ObjectId(), company: { _id: new ObjectId() } };
      const operationsRepresentativeId = new ObjectId();
      const course = {
        _id: new ObjectId(),
        type: SINGLE,
        subProgram: { isStrictlyELearning: false, steps: [] },
        slots: [],
        slotsToPlan: [],
        trainers: [{ _id: loggedUser._id }],
        trainees: [new ObjectId()],
        operationsRepresentative: operationsRepresentativeId,
        contact: {
          _id: operationsRepresentativeId,
          identity: { firstname: 'Jean', lastname: 'Opération' },
          local: { email: 'jean.operation@compani.fr' },
          contact: { phone: '0123456789', countryCode: '+33' },
        },
      };

      findOne.returns(SinonMongoose.stubChainedQueries(course, ['populate', 'select', 'lean']));

      const result = await CourseHelper.getCourse({ action: PEDAGOGY }, { _id: course._id }, loggedUser);

      expect(result.contact).toEqual({
        _id: operationsRepresentativeId,
        identity: { firstname: 'Jean', lastname: 'Opération' },
        local: { email: 'test@compani.fr' },
      });
      expect(result.operationsRepresentative).toBeUndefined();
      SinonMongoose.calledOnceWithExactly(
        findOne,
        [
          { query: 'findOne', args: [{ _id: course._id }] },
          {
            query: 'populate',
            args: [{
              path: 'subProgram',
              select: 'program steps',
              populate: [
                { path: 'program', select: 'name image description learningGoals' },
                {
                  path: 'steps',
                  select: 'name type activities theoreticalDuration',
                  populate: {
                    path: 'activities',
                    select: 'name type cards activityHistories',
                    populate: [
                      { path: 'activityHistories', match: { user: loggedUser._id } },
                      { path: 'cards', select: 'template' },
                    ],
                  },
                },
              ],
            }],
          },
          {
            query: 'populate',
            args: [
              {
                path: 'slots',
                select: 'startDate endDate step address meetingLink trainees trainers',
                populate: { path: 'step', select: 'type durationCountedPerTrainer' },
                options: { sort: { startDate: 1 } },
              },
            ],
          },
          { query: 'populate', args: [{ path: 'slotsToPlan', select: '_id' }] },
          {
            query: 'populate',
            args: [{ path: 'trainers', select: 'identity.firstname identity.lastname biography picture' }],
          },
          { query: 'populate', args: [{ path: 'tutors', select: 'identity.firstname identity.lastname picture' }] },
          {
            query: 'populate',
            args: [{ path: 'contact', select: 'identity.firstname identity.lastname contact local.email' }],
          },
          {
            query: 'populate',
            args: [{
              path: 'attendanceSheets',
              match: { $or: [{ trainee: loggedUser._id }, { 'slots.traineesSignature.traineeId': loggedUser._id }] },
              options: { requestingOwnInfos: true },
              populate: [
                { path: 'slots.slotId', select: 'startDate endDate step' }, { path: 'trainer', select: 'identity' },
              ],
            }],
          },
          { query: 'populate', args: [{ path: 'questionnaires' }] },
          {
            query: 'select',
            args: [
              '_id misc format type trainees gSheetId certificateGenerationMode tradeName operationsRepresentative',
            ],
          },
          { query: 'lean', args: [{ virtuals: true, autopopulate: true }] },
        ]
      );
    });

    it('should return contact infos if contact is not operations representative of single course', async () => {
      const loggedUser = { _id: new ObjectId(), company: { _id: new ObjectId() } };
      const contact = {
        _id: loggedUser._id,
        identity: { firstname: 'Paul', lastname: 'Formateur' },
        local: { email: 'paul.formateur@compani.fr' },
        contact: { phone: '0123456789', countryCode: '+33' },
      };
      const course = {
        _id: new ObjectId(),
        type: SINGLE,
        subProgram: { isStrictlyELearning: false, steps: [] },
        slots: [],
        slotsToPlan: [],
        trainers: [{ _id: loggedUser._id }],
        trainees: [new ObjectId()],
        operationsRepresentative: new ObjectId(),
        contact,
      };

      findOne.returns(SinonMongoose.stubChainedQueries(course, ['populate', 'select', 'lean']));

      const result = await CourseHelper.getCourse({ action: PEDAGOGY }, { _id: course._id }, loggedUser);

      expect(result.contact).toEqual(contact);
      expect(result.operationsRepresentative).toBeUndefined();
    });

    it('should return course as tutor', async () => {
      const authCompanyId = new ObjectId();
      const loggedUser = {
        _id: new ObjectId(),
        company: { _id: authCompanyId },
      };
      const courseId = new ObjectId();
      const stepId = new ObjectId();
      const traineeId = new ObjectId();
      const course = {
        _id: courseId,
        type: INTRA,
        certificateGenerationMode: MONTHLY,
        subProgram: {
          isStrictlyELearning: false,
          steps: [{
            activities: [{ activityHistories: [{ user: loggedUser._id }, { user: loggedUser._id }] }],
            name: 'Développement personnel full stack',
            type: 'e_learning',
            areActivitiesValid: false,
            theoreticalDuration: 'PT1800S',
          },
          {
            _id: stepId,
            activities: [],
            name: 'Développer des équipes agiles et autonomes',
            type: 'on_site',
            areActivitiesValid: true,
            theoreticalDuration: 'PT12600S',
          },
          ],
        },
        slots: [{ step: stepId, startDate: '2020-11-03T09:00:00.000Z', endDate: '2020-11-03T12:00:00.000Z' }],
        slotsToPlan: [],
        tutors: [{ _id: loggedUser._id }],
        trainees: [traineeId],
        gSheetId: '1234',
      };

      findOne.returns(SinonMongoose.stubChainedQueries(course, ['populate', 'select', 'lean']));

      formatCourseWithProgress.returns({
        ...course,
        subProgram: {
          ...course.subProgram,
          steps: [
            { ...course.subProgram.steps[0], progress: { eLearning: 1 } },
            { ...course.subProgram.steps[1], progress: { live: 1 } },
          ],
        },
        progress: { eLearning: 1, blended: 1 },
        slots: ['Mar. 3 nov. 2020'],
        tutors: [{ _id: loggedUser._id }],
      });

      const result = await CourseHelper.getCourse({ action: PEDAGOGY }, { _id: course._id }, loggedUser);

      expect(result).toMatchObject({
        ...course,
        areLastSlotAttendancesValidated: false,
        subProgram: {
          ...course.subProgram,
          steps: [
            { ...course.subProgram.steps[0], progress: { eLearning: 1 } },
            { ...course.subProgram.steps[1], progress: { live: 1 } },
          ],
        },
        progress: { eLearning: 1, blended: 1 },
        slots: ['Mar. 3 nov. 2020'],
        tutors: [{ _id: loggedUser._id }],
      });

      SinonMongoose.calledOnceWithExactly(
        findOne,
        [
          { query: 'findOne', args: [{ _id: course._id }] },
          {
            query: 'populate',
            args: [{
              path: 'subProgram',
              select: 'program steps',
              populate: [
                { path: 'program', select: 'name image description learningGoals' },
                {
                  path: 'steps',
                  select: 'name type activities theoreticalDuration',
                  populate: {
                    path: 'activities',
                    select: 'name type cards activityHistories',
                    populate: [
                      { path: 'activityHistories', match: { user: loggedUser._id } },
                      { path: 'cards', select: 'template' },
                    ],
                  },
                },
              ],
            }],
          },
          {
            query: 'populate',
            args: [
              {
                path: 'slots',
                select: 'startDate endDate step address meetingLink trainees trainers',
                populate: { path: 'step', select: 'type durationCountedPerTrainer' },
                options: { sort: { startDate: 1 } },
              },
            ],
          },
          { query: 'populate', args: [{ path: 'slotsToPlan', select: '_id' }] },
          {
            query: 'populate',
            args: [{ path: 'trainers', select: 'identity.firstname identity.lastname biography picture' }],
          },
          { query: 'populate', args: [{ path: 'tutors', select: 'identity.firstname identity.lastname picture' }] },
          {
            query: 'populate',
            args: [{ path: 'contact', select: 'identity.firstname identity.lastname contact local.email' }],
          },
          {
            query: 'populate',
            args: [{
              path: 'attendanceSheets',
              match: { $or: [{ trainee: loggedUser._id }, { 'slots.traineesSignature.traineeId': loggedUser._id }] },
              options: { requestingOwnInfos: true },
              populate: [
                { path: 'slots.slotId', select: 'startDate endDate step' }, { path: 'trainer', select: 'identity' },
              ],
            }],
          },
          {
            query: 'populate',
            args: [{ path: 'questionnaires' }],
          },
          {
            query: 'select',
            args: [
              '_id misc format type trainees gSheetId certificateGenerationMode tradeName operationsRepresentative',
            ],
          },
          { query: 'lean', args: [{ virtuals: true, autopopulate: true }] },
        ]
      );

      sinon.assert.calledOnceWithExactly(formatCourseWithProgress, course, null, false, true);
      sinon.assert.notCalled(attendanceCountDocuments);
    });
  });

  describe('QUESTIONNAIRE', () => {
    it('should return blended course', async () => {
      const course = {
        _id: new ObjectId(),
        tradeName: 'Savoir évoluer en équipe autonome',
        trainers: [{ identity: { firstname: 'super', lastname: 'formateur' } }],
        trainees: [
          { identity: { firstname: 'titi', lastname: 'grosminet' }, local: { email: 'titi@compa.fr' } },
          { identity: { firstname: 'asterix', lastname: 'obelix' }, local: { email: 'aasterix@compa.fr' } },
        ],
        subProgram: { _id: new ObjectId(), program: { _id: new ObjectId() } },
      };

      findOne.returns(SinonMongoose.stubChainedQueries(course));

      const result = await CourseHelper.getCourse({ action: QUESTIONNAIRE }, { _id: course._id });

      expect(result).toMatchObject(course);

      SinonMongoose.calledOnceWithExactly(
        findOne,
        [
          {
            query: 'findOne',
            args: [{ _id: course._id }, { subProgram: 1, type: 1, trainers: 1, trainees: 1, misc: 1, tradeName: 1 }],
          },
          {
            query: 'populate',
            args: [{ path: 'trainers', select: 'identity.firstname identity.lastname' }],
          },
          {
            query: 'populate',
            args: [{ path: 'trainees', select: 'identity.firstname identity.lastname local.email' }],
          },
          {
            query: 'populate',
            args: [{ path: 'subProgram', select: 'program', populate: [{ path: 'program', select: '_id' }] }],
          },
          { query: 'lean', args: [{ virtuals: true }] },
        ]
      );
    });
  });
});

describe('selectUserHistory', () => {
  it('should return only the last history for each user', () => {
    const user1 = new ObjectId();
    const user2 = new ObjectId();
    const histories = [
      { user: user2.toHexString(), createdAt: '2020-10-03T10:00:00' },
      { user: user1.toHexString(), createdAt: '2020-09-03T10:00:00' },
      { user: user2.toHexString(), createdAt: '2020-08-03T10:00:00' },
      { user: user1.toHexString(), createdAt: '2020-11-03T10:00:00' },
      { user: user2.toHexString(), createdAt: '2020-01-03T10:00:00' },
      { user: user2.toHexString(), createdAt: '2020-02-03T10:00:00' },
    ];

    const result = CourseHelper.selectUserHistory(histories);

    expect(result).toStrictEqual([
      { user: user2.toHexString(), createdAt: '2020-10-03T10:00:00' },
      { user: user1.toHexString(), createdAt: '2020-11-03T10:00:00' },
    ]);
  });
});

describe('formatActivity', () => {
  let selectUserHistory;
  beforeEach(() => {
    selectUserHistory = sinon.stub(CourseHelper, 'selectUserHistory');
  });
  afterEach(() => {
    selectUserHistory.restore();
  });

  it('should return empty follow up if no history', () => {
    const activity = { activityHistories: [] };
    selectUserHistory.returns(activity.activityHistories);
    const result = CourseHelper.formatActivity(activity);

    expect(result).toEqual({ activityHistories: [], followUp: [] });
  });

  it('should return format activity with histories', () => {
    const userIds = [new ObjectId(), new ObjectId(), new ObjectId()];
    const historyIds = [new ObjectId(), new ObjectId(), new ObjectId()];
    const activity = {
      activityHistories: [
        {
          _id: historyIds[0],
          user: userIds[0],
          questionnaireAnswersList: [
            { card: { _id: '1234567', title: 'Bonjour' }, answerList: ['2'] },
            { card: { _id: '0987654', title: 'Hello' }, answerList: ['3'] },
          ],
        },
        {
          _id: historyIds[1],
          user: userIds[1],
          questionnaireAnswersList: [
            { card: { _id: '1234567', title: 'Bonjour' }, answerList: ['3'] },
            { card: { _id: '0987654', title: 'Hello' }, answerList: ['', '4'] },
          ],
        },
        {
          _id: historyIds[2],
          user: userIds[2],
          questionnaireAnswersList: [
            { card: { _id: '1234567', title: 'Bonjour' }, answerList: ['1'] },
            { card: { _id: '0987654', title: 'Hello' }, answerList: ['4'] },
            { card: { _id: '0987622', title: 'Coucou' }, answerList: [''] },
          ],
        },
      ],
    };
    selectUserHistory.returns(activity.activityHistories);
    const result = CourseHelper.formatActivity(activity);

    expect(result).toEqual({
      activityHistories: historyIds,
      followUp: [
        {
          _id: '1234567',
          title: 'Bonjour',
          answers: [
            { answer: '2', trainee: userIds[0], history: historyIds[0] },
            { answer: '3', trainee: userIds[1], history: historyIds[1] },
            { answer: '1', trainee: userIds[2], history: historyIds[2] },

          ],
        },
        {
          _id: '0987654',
          title: 'Hello',
          answers: [
            { answer: '3', trainee: userIds[0], history: historyIds[0] },
            { answer: '', trainee: userIds[1], history: historyIds[1] },
            { answer: '4', trainee: userIds[1], history: historyIds[1] },
            { answer: '4', trainee: userIds[2], history: historyIds[2] },
          ],
        },
      ],
    });
  });
});

describe('formatStep', () => {
  let formatActivity;
  beforeEach(() => {
    formatActivity = sinon.stub(CourseHelper, 'formatActivity');
  });
  afterEach(() => {
    formatActivity.restore();
  });

  it('should format step', () => {
    const step = { name: 'Je suis une etape', activities: [{ _id: 'abc' }, { _id: 'def' }, { _id: 'ghi' }] };
    formatActivity.callsFake(a => a._id);
    const result = CourseHelper.formatStep(step);

    expect(result).toEqual({ name: 'Je suis une etape', activities: ['abc', 'def', 'ghi'] });
  });
});

describe('getCourseFollowUp', () => {
  let findOne;
  let formatStep;
  let getTraineesWithElearningProgress;
  let getCompanyAtCourseRegistrationList;
  beforeEach(() => {
    findOne = sinon.stub(Course, 'findOne');
    formatStep = sinon.stub(CourseHelper, 'formatStep');
    getTraineesWithElearningProgress = sinon.stub(CourseHelper, 'getTraineesWithElearningProgress');
    getCompanyAtCourseRegistrationList = sinon
      .stub(CourseHistoriesHelper, 'getCompanyAtCourseRegistrationList');
  });
  afterEach(() => {
    findOne.restore();
    formatStep.restore();
    getTraineesWithElearningProgress.restore();
    getCompanyAtCourseRegistrationList.restore();
  });

  it('should return course follow up', async () => {
    const credentials = { role: { vendor: { _id: new ObjectId() } } };
    const companyId = new ObjectId();
    const course = {
      _id: '1234567890',
      subProgram: { name: 'je suis un sous programme', steps: [{ _id: 'abc' }, { _id: 'def' }, { _id: 'ghi' }] },
      trainees: [
        { _id: '123213123', identity: { firstname: 'papi', lastname: 'Jojo' }, loginCode: '1234' },
        {
          _id: '123213124',
          identity: { firstname: 'mamie', lastname: 'Francine' },
          firstMobileConnectionDate: '2022-11-18T10:20:00.000Z',
        },

      ],
    };
    const trainees = [1, 2, 3, 4, 5];

    findOne.onCall(0).returns(SinonMongoose.stubChainedQueries({ trainees, format: BLENDED }, ['lean']));
    findOne.onCall(1).returns(SinonMongoose.stubChainedQueries(course));

    formatStep.callsFake(s => s);
    getTraineesWithElearningProgress.returns([
      {
        _id: '123213123',
        identity: { firstname: 'papi', lastname: 'Jojo' },
        loginCode: '1234',
        steps: { progress: 1 },
        progress: 1,
        company: companyId,
      },
      {
        _id: '123213124',
        identity: { firstname: 'mamie', lastname: 'Francine' },
        firstMobileConnectionDate: '2022-11-18T10:20:00.000Z',
        steps: { progress: 1 },
        progress: 1,
        company: companyId,
      },
    ]);
    const result = await CourseHelper.getCourseFollowUp(course._id, {}, credentials);

    expect(result).toEqual({
      _id: '1234567890',
      subProgram: { name: 'je suis un sous programme', steps: [{ _id: 'abc' }, { _id: 'def' }, { _id: 'ghi' }] },
      trainees: [
        {
          _id: '123213123',
          identity: { firstname: 'papi', lastname: 'Jojo' },
          loginCode: '1234',
          company: companyId,
          steps: { progress: 1 },
          progress: 1,
        },
        {
          _id: '123213124',
          identity: { firstname: 'mamie', lastname: 'Francine' },
          firstMobileConnectionDate: '2022-11-18T10:20:00.000Z',
          company: companyId,
          steps: { progress: 1 },
          progress: 1,
        },
      ],
    });

    SinonMongoose.calledWithExactly(
      findOne,
      [{ query: 'findOne', args: [{ _id: course._id }, { trainees: 1, format: 1 }] }, { query: 'lean' }],
      0
    );
    SinonMongoose.calledWithExactly(
      findOne,
      [
        { query: 'findOne', args: [{ _id: course._id }, { subProgram: 1 }] },
        {
          query: 'populate',
          args: [{
            path: 'subProgram',
            select: 'name steps',
            populate:
              {
                path: 'steps',
                select: 'name activities type',
                populate: {
                  path: 'activities',
                  select: 'name type',
                  populate: { path: 'activityHistories', match: { user: { $in: trainees } } },
                },
              },
          }],
        },
        {
          query: 'populate',
          args: [{
            path: 'trainees',
            select: 'identity.firstname identity.lastname firstMobileConnectionDate loginCode',
            populate: { path: 'company' },
          }],
        },
        { query: 'lean' },
      ],
      1
    );
    sinon.assert.calledOnceWithExactly(getTraineesWithElearningProgress, course.trainees, course.subProgram.steps);
    sinon.assert.notCalled(getCompanyAtCourseRegistrationList);
  });

  it('should return blended course follow up from company', async () => {
    const companyId = new ObjectId();
    const credentials = { role: { client: { _id: new ObjectId() } }, company: companyId };
    const course = {
      _id: '1234567890',
      subProgram: { name: 'je suis un sous programme', steps: [{ _id: 'abc' }, { _id: 'def' }, { _id: 'ghi' }] },
      trainees: [{ _id: '123213123' }, { _id: '123213342' }],
      slots: [{ _id: '123456789' }],
    };
    const trainees = [1, 2, 3, 4, 5];

    findOne.onCall(0).returns(SinonMongoose.stubChainedQueries({ trainees, format: BLENDED }, ['lean']));
    findOne.onCall(1).returns(SinonMongoose.stubChainedQueries(course));
    formatStep.callsFake(s => s);
    getTraineesWithElearningProgress.returns([
      { _id: '123213123', steps: { progress: 1 }, progress: 1, company: companyId },
    ]);
    getCompanyAtCourseRegistrationList.returns(
      [{ trainee: '123213123', company: companyId }, { trainee: '123213342', company: new ObjectId() }]
    );

    const result = await CourseHelper.getCourseFollowUp(course._id, { company: companyId }, credentials);

    expect(result).toEqual({
      _id: '1234567890',
      subProgram: { name: 'je suis un sous programme', steps: [{ _id: 'abc' }, { _id: 'def' }, { _id: 'ghi' }] },
      trainees: [{ _id: '123213123', steps: { progress: 1 }, progress: 1, company: companyId }],
      slots: [{ _id: '123456789' }],
    });

    SinonMongoose.calledWithExactly(
      findOne,
      [{ query: 'findOne', args: [{ _id: course._id }, { trainees: 1, format: 1 }] }, { query: 'lean' }],
      0
    );
    SinonMongoose.calledWithExactly(
      findOne,
      [
        { query: 'findOne', args: [{ _id: course._id }, { subProgram: 1 }] },
        {
          query: 'populate',
          args: [{
            path: 'subProgram',
            select: 'name steps',
            populate: {
              path: 'steps',
              select: 'name activities type',
              populate: {
                path: 'activities',
                select: 'name type',
                populate: { path: 'activityHistories', match: { user: { $in: trainees } } },
              },
            },
          }],
        },
        {
          query: 'populate',
          args: [{
            path: 'trainees',
            select: 'identity.firstname identity.lastname firstMobileConnectionDate loginCode',
            populate: { path: 'company' },
          }],
        },
        { query: 'lean' },
      ],
      1
    );
    sinon.assert.calledOnceWithExactly(getTraineesWithElearningProgress, [course.trainees[0]], course.subProgram.steps);
    sinon.assert.calledOnceWithExactly(
      getCompanyAtCourseRegistrationList,
      { key: COURSE, value: course._id },
      { key: TRAINEE, value: ['123213123', '123213342'] }
    );
  });

  it('should return blended course follow up from holding', async () => {
    const companyId = new ObjectId();
    const otherCompanyId = new ObjectId();
    const holdingId = new ObjectId();
    const credentials = {
      role: { holding: { _id: new ObjectId() } },
      holding: { _id: holdingId, companies: [companyId, otherCompanyId] },
    };

    const course = {
      _id: '1234567890',
      subProgram: { name: 'je suis un sous programme', steps: [{ _id: 'abc' }, { _id: 'def' }, { _id: 'ghi' }] },
      trainees: [{ _id: '123213123' }, { _id: '123213342' }, { _id: '123213346' }],
      slots: [{ _id: '123456789' }],
    };
    const trainees = [1, 2, 3, 4, 5];

    findOne.onCall(0).returns(SinonMongoose.stubChainedQueries({ trainees, format: BLENDED }, ['lean']));
    findOne.onCall(1).returns(SinonMongoose.stubChainedQueries(course));
    formatStep.callsFake(s => s);
    getTraineesWithElearningProgress.returns([
      { _id: '123213123', steps: { progress: 1 }, progress: 1, company: companyId },
      { _id: '123213346', steps: { progress: 1 }, progress: 1, company: otherCompanyId },
    ]);
    getCompanyAtCourseRegistrationList.returns(
      [
        { trainee: '123213123', company: companyId },
        { trainee: '123213342', company: new ObjectId() },
        { trainee: '123213346', company: otherCompanyId },
      ]
    );

    const result = await CourseHelper.getCourseFollowUp(course._id, { holding: holdingId }, credentials);

    expect(result).toEqual({
      _id: '1234567890',
      subProgram: { name: 'je suis un sous programme', steps: [{ _id: 'abc' }, { _id: 'def' }, { _id: 'ghi' }] },
      trainees: [
        { _id: '123213123', steps: { progress: 1 }, progress: 1, company: companyId },
        { _id: '123213346', steps: { progress: 1 }, progress: 1, company: otherCompanyId },
      ],
      slots: [{ _id: '123456789' }],
    });

    SinonMongoose.calledWithExactly(
      findOne,
      [{ query: 'findOne', args: [{ _id: course._id }, { trainees: 1, format: 1 }] }, { query: 'lean' }],
      0
    );
    SinonMongoose.calledWithExactly(
      findOne,
      [
        { query: 'findOne', args: [{ _id: course._id }, { subProgram: 1 }] },
        {
          query: 'populate',
          args: [{
            path: 'subProgram',
            select: 'name steps',
            populate: {
              path: 'steps',
              select: 'name activities type',
              populate: {
                path: 'activities',
                select: 'name type',
                populate: { path: 'activityHistories', match: { user: { $in: trainees } } },
              },
            },
          }],
        },
        {
          query: 'populate',
          args: [{
            path: 'trainees',
            select: 'identity.firstname identity.lastname firstMobileConnectionDate loginCode',
            populate: { path: 'company' },
          }],
        },
        { query: 'lean' },
      ],
      1
    );
    sinon.assert.calledOnceWithExactly(
      getTraineesWithElearningProgress,
      [course.trainees[0], course.trainees[2]],
      course.subProgram.steps
    );
    sinon.assert.calledOnceWithExactly(
      getCompanyAtCourseRegistrationList,
      { key: COURSE, value: course._id },
      { key: TRAINEE, value: ['123213123', '123213342', '123213346'] }
    );
  });

  it('should return elearning course follow up from company', async () => {
    const companyId = new ObjectId();
    const credentials = { role: { client: { _id: new ObjectId() } }, company: companyId };
    const course = {
      _id: '1234567890',
      subProgram: { name: 'je suis un sous programme', steps: [{ _id: 'abc' }, { _id: 'def' }, { _id: 'ghi' }] },
      trainees: [{ _id: '123213123', company: companyId }, { _id: '123213342', company: new ObjectId() }],
    };
    const trainees = [1, 2, 3, 4, 5];

    findOne.onCall(0).returns(SinonMongoose.stubChainedQueries({ trainees, format: STRICTLY_E_LEARNING }, ['lean']));
    findOne.onCall(1).returns(SinonMongoose.stubChainedQueries(course));
    formatStep.callsFake(s => s);
    getTraineesWithElearningProgress.returns([
      { _id: '123213123', steps: { progress: 1 }, progress: 1, company: companyId },
    ]);

    const result = await CourseHelper.getCourseFollowUp(course._id, { company: companyId }, credentials);

    expect(result).toEqual({
      _id: '1234567890',
      subProgram: { name: 'je suis un sous programme', steps: [{ _id: 'abc' }, { _id: 'def' }, { _id: 'ghi' }] },
      trainees: [{ _id: '123213123', steps: { progress: 1 }, progress: 1, company: companyId }],
    });

    SinonMongoose.calledWithExactly(
      findOne,
      [{ query: 'findOne', args: [{ _id: course._id }, { trainees: 1, format: 1 }] }, { query: 'lean' }],
      0
    );
    SinonMongoose.calledWithExactly(
      findOne,
      [
        { query: 'findOne', args: [{ _id: course._id }, { subProgram: 1 }] },
        {
          query: 'populate',
          args: [{
            path: 'subProgram',
            select: 'name steps',
            populate: {
              path: 'steps',
              select: 'name activities type',
              populate: {
                path: 'activities',
                select: 'name type',
                populate: { path: 'activityHistories', match: { user: { $in: trainees } } },
              },
            },
          }],
        },
        {
          query: 'populate',
          args: [{
            path: 'trainees',
            select: 'identity.firstname identity.lastname firstMobileConnectionDate loginCode',
            populate: { path: 'company' },
          }],
        },
        { query: 'lean' },
      ],
      1
    );
    sinon.assert.calledOnceWithExactly(getTraineesWithElearningProgress, [course.trainees[0]], course.subProgram.steps);
    sinon.assert.notCalled(getCompanyAtCourseRegistrationList);
  });

  it('should return elearning course follow up from trainee', async () => {
    const companyId = new ObjectId();
    const credentials = { company: companyId };
    const traineeId = new ObjectId();
    const course = {
      _id: new ObjectId(),
      subProgram: { name: 'je suis un sous programme', steps: [{ _id: 'abc' }, { _id: 'def' }, { _id: 'ghi' }] },
      trainees: [{ _id: traineeId, company: companyId }],
    };

    findOne.returns(SinonMongoose.stubChainedQueries(course));
    formatStep.callsFake(s => s);
    getTraineesWithElearningProgress.returns([
      { _id: traineeId, steps: { progress: 1 }, progress: 1, company: companyId },
    ]);

    const result = await CourseHelper.getCourseFollowUp(course._id, { trainee: traineeId }, credentials);

    expect(result).toEqual({
      trainee: { _id: traineeId, steps: { progress: 1 }, progress: 1, company: companyId },
    });

    SinonMongoose.calledOnceWithExactly(
      findOne,
      [
        { query: 'findOne', args: [{ _id: course._id }, { subProgram: 1 }] },
        {
          query: 'populate',
          args: [{
            path: 'subProgram',
            select: 'name steps',
            populate: {
              path: 'steps',
              select: 'name activities type',
              populate: {
                path: 'activities',
                select: 'name type',
                populate: { path: 'activityHistories', match: { user: { $in: [traineeId] } } },
              },
            },
          }],
        },
        {
          query: 'populate',
          args: [{
            path: 'trainees',
            select: 'identity.firstname identity.lastname firstMobileConnectionDate',
            populate: { path: 'company' },
          }],
        },
        { query: 'lean' },
      ]
    );
    sinon.assert.calledOnceWithExactly(getTraineesWithElearningProgress, course.trainees, course.subProgram.steps);
    sinon.assert.notCalled(getCompanyAtCourseRegistrationList);
  });
});

describe('getQuestionnaireAnswers', () => {
  let findOneCourse;
  let formatActivity;
  beforeEach(() => {
    findOneCourse = sinon.stub(Course, 'findOne');
    formatActivity = sinon.stub(CourseHelper, 'formatActivity');
  });
  afterEach(() => {
    findOneCourse.restore();
    formatActivity.restore();
  });

  it('should return questionnaire answers', async () => {
    const courseId = new ObjectId();
    const userId = new ObjectId();
    const activities = [
      { activityHistories: [{ _id: new ObjectId(), user: userId, questionnaireAnswersList: { card: {} } }] },
      { activityHistories: [{ _id: new ObjectId(), user: userId, questionnaireAnswersList: { card: {} } }] },
    ];

    const followUps = [
      { question: 'test', answers: ['1', '2'] },
      { question: 'test2', answers: ['3', '4'] },
    ];

    const course = {
      _id: courseId,
      misc: 'Groupe 3',
      trainees: [userId],
      subProgram: {
        steps: [
          { _id: new ObjectId(), program: { name: 'nom du programme' }, activities: [activities[0]] },
          { _id: new ObjectId(), program: { name: 'nom du programme' }, activities: [activities[1]] },
        ],
      },
    };

    findOneCourse.returns(SinonMongoose.stubChainedQueries(course));
    formatActivity.onCall(0).returns({ followUp: [followUps[0]] });
    formatActivity.onCall(1).returns({ followUp: [followUps[1]] });

    const result = await CourseHelper.getQuestionnaireAnswers(courseId);

    expect(result).toMatchObject(followUps);
    SinonMongoose.calledOnceWithExactly(
      findOneCourse,
      [
        { query: 'findOne', args: [{ _id: courseId }] },
        {
          query: 'populate',
          args: [{
            path: 'subProgram',
            select: 'steps',
            populate: [{
              path: 'steps',
              select: 'activities',
              populate: {
                path: 'activities',
                populate: {
                  path: 'activityHistories',
                  populate: { path: 'questionnaireAnswersList.card', select: '-createdAt -updatedAt' },
                },
              },
            }],
          }],
        },
        { query: 'lean' },
      ]
    );
    sinon.assert.calledWithExactly(formatActivity.getCall(0), activities[0]);
    sinon.assert.calledWithExactly(formatActivity.getCall(1), activities[1]);
  });

  it('should return [] if no followUp', async () => {
    const courseId = new ObjectId();
    const userId = new ObjectId();
    const activities = [{ activityHistories: [] }, { activityHistories: [] }];

    const course = {
      _id: courseId,
      misc: 'Groupe 3',
      trainees: [userId],
      subProgram: {
        steps: [
          { _id: new ObjectId(), program: { name: 'nom du programme' }, activities: [activities[0]] },
          { _id: new ObjectId(), program: { name: 'nom du programme' }, activities: [activities[1]] },
        ],
      },
    };

    findOneCourse.returns(SinonMongoose.stubChainedQueries(course));
    formatActivity.onCall(0).returns({ followUp: [] });
    formatActivity.onCall(1).returns({ followUp: [] });

    const result = await CourseHelper.getQuestionnaireAnswers(courseId);

    expect(result).toMatchObject([]);
    SinonMongoose.calledOnceWithExactly(
      findOneCourse,
      [
        { query: 'findOne', args: [{ _id: courseId }] },
        {
          query: 'populate',
          args: [{
            path: 'subProgram',
            select: 'steps',
            populate: [{
              path: 'steps',
              select: 'activities',
              populate: {
                path: 'activities',
                populate: {
                  path: 'activityHistories',
                  populate: { path: 'questionnaireAnswersList.card', select: '-createdAt -updatedAt' },
                },
              },
            }],
          }],
        },
        { query: 'lean' },
      ]
    );
    sinon.assert.calledWithExactly(formatActivity.getCall(0), activities[0]);
    sinon.assert.calledWithExactly(formatActivity.getCall(1), activities[1]);
  });

  it('should return [] if no step', async () => {
    const courseId = new ObjectId();
    const userId = new ObjectId();

    const course = {
      _id: courseId,
      misc: 'Groupe 3',
      trainees: [userId],
      subProgram: {},
    };

    findOneCourse.returns(SinonMongoose.stubChainedQueries(course));

    const result = await CourseHelper.getQuestionnaireAnswers(courseId);

    expect(result).toMatchObject([]);
    SinonMongoose.calledOnceWithExactly(
      findOneCourse,
      [
        { query: 'findOne', args: [{ _id: courseId }] },
        {
          query: 'populate',
          args: [{
            path: 'subProgram',
            select: 'steps',
            populate: [{
              path: 'steps',
              select: 'activities',
              populate: {
                path: 'activities',
                populate: {
                  path: 'activityHistories',
                  populate: { path: 'questionnaireAnswersList.card', select: '-createdAt -updatedAt' },
                },
              },
            }],
          }],
        },
        { query: 'lean' },
      ]
    );
    sinon.assert.notCalled(formatActivity);
  });
});

describe('getTraineesWithElearningProgress', () => {
  let getProgress;
  let getCourseProgress;
  beforeEach(() => {
    getProgress = sinon.stub(StepsHelper, 'getProgress');
    getCourseProgress = sinon.stub(CourseHelper, 'getCourseProgress');
  });
  afterEach(() => {
    getProgress.restore();
    getCourseProgress.restore();
  });

  it('should return formatted steps and course progress', () => {
    const traineeId = new ObjectId();
    const otherTraineeId = new ObjectId();
    const steps = [
      {
        activities: [{ activityHistories: [{ user: traineeId }, { user: otherTraineeId }] }],
        type: ON_SITE,
      },
      {
        activities: [{ activityHistories: [{ user: traineeId }, { user: otherTraineeId }] }],
        type: E_LEARNING,
      },
    ];

    const formattedSteps = [{
      activities: [{ activityHistories: [{ user: traineeId }] }],
      type: E_LEARNING,
      progress: 1,
    }];

    getProgress.returns(1);
    getCourseProgress.returns(1);

    const result = CourseHelper.getTraineesWithElearningProgress([{ _id: traineeId }], steps);

    expect(result).toEqual([
      {
        _id: traineeId,
        steps: [{ activities: [{ activityHistories: [{ user: traineeId }] }], type: E_LEARNING, progress: 1 }],
        progress: 1,
      },
    ]);
    sinon.assert.calledOnceWithExactly(
      getProgress,
      { activities: [{ activityHistories: [{ user: traineeId }] }], type: E_LEARNING }
    );
    sinon.assert.calledOnceWithExactly(getCourseProgress, formattedSteps);
  });
});

describe('updateCourse', () => {
  let courseFindOneAndUpdate;
  let createHistoryOnEstimatedStartDateEdition;
  let courseFindOne;
  let createHistoryOnCourseInterruptionOrRestart;
  let courseBillFind;
  let courseBillUpdateOne;
  const credentials = { _id: new ObjectId() };
  beforeEach(() => {
    courseFindOneAndUpdate = sinon.stub(Course, 'findOneAndUpdate');
    createHistoryOnEstimatedStartDateEdition = sinon.stub(
      CourseHistoriesHelper,
      'createHistoryOnEstimatedStartDateEdition'
    );
    courseFindOne = sinon.stub(Course, 'findOne');
    createHistoryOnCourseInterruptionOrRestart = sinon
      .stub(CourseHistoriesHelper, 'createHistoryOnCourseInterruptionOrRestart');
    courseBillFind = sinon.stub(CourseBill, 'find');
    courseBillUpdateOne = sinon.stub(CourseBill, 'updateOne');
  });
  afterEach(() => {
    courseFindOneAndUpdate.restore();
    createHistoryOnEstimatedStartDateEdition.restore();
    courseFindOne.restore();
    createHistoryOnCourseInterruptionOrRestart.restore();
    courseBillFind.restore();
    courseBillUpdateOne.restore();
  });

  it('should update a field in intra course', async () => {
    const courseId = new ObjectId();
    const payload = { misc: 'groupe 4' };
    const courseFromDb = { _id: courseId, misc: '' };

    courseFindOneAndUpdate.returns(SinonMongoose.stubChainedQueries(courseFromDb, ['lean']));

    await CourseHelper.updateCourse(courseId, payload, credentials);

    sinon.assert.notCalled(createHistoryOnEstimatedStartDateEdition);
    sinon.assert.notCalled(createHistoryOnCourseInterruptionOrRestart);
    SinonMongoose.calledOnceWithExactly(
      courseFindOneAndUpdate,
      [
        { query: 'findOneAndUpdate', args: [{ _id: courseId }, { $set: payload }] },
        { query: 'lean' },
      ]
    );
    sinon.assert.notCalled(courseBillFind);
    sinon.assert.notCalled(courseBillUpdateOne);
  });

  it('should remove contact field in intra course', async () => {
    const courseId = new ObjectId();
    const operationsRepresentative = new ObjectId();
    const payload = { contact: '', operationsRepresentative };
    const courseFromDb = { _id: courseId, contact: operationsRepresentative, operationsRepresentative };

    courseFindOneAndUpdate.returns(SinonMongoose.stubChainedQueries(courseFromDb, ['lean']));

    await CourseHelper.updateCourse(courseId, payload, credentials);

    sinon.assert.notCalled(createHistoryOnEstimatedStartDateEdition);
    sinon.assert.notCalled(createHistoryOnCourseInterruptionOrRestart);
    SinonMongoose.calledOnceWithExactly(
      courseFindOneAndUpdate,
      [
        {
          query: 'findOneAndUpdate',
          args: [{ _id: courseId }, { $set: { operationsRepresentative }, $unset: { contact: '' } }],
        },
        { query: 'lean' },
      ]
    );
    sinon.assert.notCalled(courseBillFind);
    sinon.assert.notCalled(courseBillUpdateOne);
  });

  it('should remove certified trainees', async () => {
    const courseId = new ObjectId();
    const payload = { certifiedTrainees: [] };
    const courseFromDb = { _id: courseId, hasCertifyingTest: true, certifiedTrainees: [new ObjectId()] };

    courseFindOneAndUpdate.returns(SinonMongoose.stubChainedQueries(courseFromDb, ['lean']));

    await CourseHelper.updateCourse(courseId, payload, credentials);

    sinon.assert.notCalled(createHistoryOnEstimatedStartDateEdition);
    sinon.assert.notCalled(createHistoryOnCourseInterruptionOrRestart);
    SinonMongoose.calledOnceWithExactly(
      courseFindOneAndUpdate,
      [
        {
          query: 'findOneAndUpdate',
          args: [{ _id: courseId }, { $unset: { certifiedTrainees: '' } }],
        },
        { query: 'lean' },
      ]
    );
    sinon.assert.notCalled(courseBillFind);
    sinon.assert.notCalled(courseBillUpdateOne);
  });

  it('should unarchive course', async () => {
    const courseId = new ObjectId();
    const payload = { archivedAt: '' };
    const courseFromDb = { _id: courseId, archivedAt: '2022-11-18T10:20:00.000Z' };

    courseFindOneAndUpdate.returns(SinonMongoose.stubChainedQueries(courseFromDb, ['lean']));

    await CourseHelper.updateCourse(courseId, payload, credentials);

    sinon.assert.notCalled(createHistoryOnEstimatedStartDateEdition);
    sinon.assert.notCalled(createHistoryOnCourseInterruptionOrRestart);
    SinonMongoose.calledOnceWithExactly(
      courseFindOneAndUpdate,
      [
        {
          query: 'findOneAndUpdate',
          args: [{ _id: courseId }, { $unset: { archivedAt: '', isAbandoned: '' } }],
        },
        { query: 'lean' },
      ]
    );
    sinon.assert.notCalled(courseBillFind);
    sinon.assert.notCalled(courseBillUpdateOne);
  });

  it('should update estimatedStartDate and create history', async () => {
    const courseId = new ObjectId();
    const payload = { estimatedStartDate: '2022-11-18T10:20:00.000Z' };
    const courseFromDb = { _id: courseId, estimatedStartDate: '2022-11-02T18:00:43.000Z' };

    courseFindOneAndUpdate.returns(SinonMongoose.stubChainedQueries(courseFromDb, ['lean']));

    await CourseHelper.updateCourse(courseId, payload, credentials);

    sinon.assert.notCalled(createHistoryOnCourseInterruptionOrRestart);
    SinonMongoose.calledOnceWithExactly(
      courseFindOneAndUpdate,
      [
        {
          query: 'findOneAndUpdate',
          args: [{ _id: courseId }, { $set: { estimatedStartDate: '2022-11-18T10:20:00.000Z' } }],
        },
        { query: 'lean' },
      ]
    );
    sinon.assert.calledOnceWithExactly(
      createHistoryOnEstimatedStartDateEdition,
      courseId,
      credentials._id,
      '2022-11-18T10:20:00.000Z',
      '2022-11-02T18:00:43.000Z'
    );
    sinon.assert.notCalled(courseBillFind);
    sinon.assert.notCalled(courseBillUpdateOne);
  });

  it('should update estimatedStartDate with same value and NOT create history', async () => {
    const courseId = new ObjectId();
    const payload = { estimatedStartDate: '2022-11-18T10:20:00.000Z' };
    const courseFromDb = { _id: courseId, estimatedStartDate: '2022-11-18T10:20:00.000Z' };

    courseFindOneAndUpdate.returns(SinonMongoose.stubChainedQueries(courseFromDb, ['lean']));

    await CourseHelper.updateCourse(courseId, payload, credentials);

    sinon.assert.notCalled(createHistoryOnCourseInterruptionOrRestart);
    SinonMongoose.calledOnceWithExactly(
      courseFindOneAndUpdate,
      [
        {
          query: 'findOneAndUpdate',
          args: [{ _id: courseId }, { $set: { estimatedStartDate: '2022-11-18T10:20:00.000Z' } }],
        },
        { query: 'lean' },
      ]
    );
    sinon.assert.notCalled(createHistoryOnEstimatedStartDateEdition);
    sinon.assert.notCalled(courseBillFind);
    sinon.assert.notCalled(courseBillUpdateOne);
  });

  it('should remove salesRepresentative field', async () => {
    const courseId = new ObjectId();
    const payload = { salesRepresentative: '' };
    const courseFromDb = { _id: courseId, salesRepresentative: new ObjectId() };

    courseFindOneAndUpdate.returns(SinonMongoose.stubChainedQueries(courseFromDb, ['lean']));

    await CourseHelper.updateCourse(courseId, payload, credentials);

    sinon.assert.notCalled(createHistoryOnEstimatedStartDateEdition);
    sinon.assert.notCalled(createHistoryOnCourseInterruptionOrRestart);
    SinonMongoose.calledOnceWithExactly(
      courseFindOneAndUpdate,
      [
        {
          query: 'findOneAndUpdate',
          args: [{ _id: courseId }, { $unset: { salesRepresentative: '' } }],
        },
        { query: 'lean' },
      ]
    );
    sinon.assert.notCalled(courseBillFind);
    sinon.assert.notCalled(courseBillUpdateOne);
  });

  it('should push new price for company', async () => {
    const courseId = new ObjectId();
    const companyId = new ObjectId();
    const courseFromDb = { _id: courseId };
    const payload = { prices: { company: companyId, global: 2500, trainerFees: 300 } };

    courseFindOne.returns(SinonMongoose.stubChainedQueries(courseFromDb, ['lean']));

    courseFindOneAndUpdate.returns(SinonMongoose.stubChainedQueries(
      { ...courseFromDb, prices: [{ company: companyId, global: 2500, trainerFees: 300 }] },
      ['lean']
    ));

    await CourseHelper.updateCourse(courseId, payload, credentials);

    sinon.assert.notCalled(createHistoryOnCourseInterruptionOrRestart);
    SinonMongoose.calledOnceWithExactly(
      courseFindOne,
      [{ query: 'findOne', args: [{ _id: courseId }, { prices: 1 }] }, { query: 'lean' }]
    );

    SinonMongoose.calledOnceWithExactly(
      courseFindOneAndUpdate,
      [
        { query: 'findOneAndUpdate', args: [{ _id: courseId }, { $push: payload }] },
        { query: 'lean' },
      ]
    );
    sinon.assert.notCalled(courseBillFind);
    sinon.assert.notCalled(courseBillUpdateOne);
  });

  it('should update price for company', async () => {
    const courseId = new ObjectId();
    const companyId = new ObjectId();
    const courseFromDb = { _id: courseId, prices: [{ company: companyId, global: 2000, trainerFees: 200 }] };
    const payload = { prices: { company: companyId, global: 2500, trainerFees: '' } };

    courseFindOne.returns(SinonMongoose.stubChainedQueries(courseFromDb, ['lean']));

    courseFindOneAndUpdate.returns(SinonMongoose.stubChainedQueries(
      { ...courseFromDb, prices: [{ company: companyId, global: 2500 }] },
      ['lean']
    ));
    await CourseHelper.updateCourse(courseId, payload, credentials);

    sinon.assert.notCalled(createHistoryOnCourseInterruptionOrRestart);
    SinonMongoose.calledOnceWithExactly(
      courseFindOne,
      [{ query: 'findOne', args: [{ _id: courseId }, { prices: 1 }] }, { query: 'lean' }]
    );

    SinonMongoose.calledOnceWithExactly(
      courseFindOneAndUpdate,
      [
        {
          query: 'findOneAndUpdate',
          args: [{ _id: courseId }, { $set: { prices: [{ company: companyId, global: 2500 }] } }],
        },
        { query: 'lean' },
      ]
    );
    sinon.assert.notCalled(courseBillFind);
    sinon.assert.notCalled(courseBillUpdateOne);
  });

  it('should interrupt the course', async () => {
    const courseId = new ObjectId();
    const payload = { interruptionDate: '2025-01-06T10:20:00.000Z' };
    const courseFromDb = { _id: courseId };

    courseFindOne.returns(SinonMongoose.stubChainedQueries(courseFromDb, ['lean']));
    courseFindOneAndUpdate.returns(SinonMongoose.stubChainedQueries(courseFromDb, ['lean']));

    await CourseHelper.updateCourse(courseId, payload, credentials);

    sinon.assert.notCalled(createHistoryOnEstimatedStartDateEdition);
    SinonMongoose.calledOnceWithExactly(
      courseFindOne,
      [
        { query: 'findOne', args: [{ _id: courseId }, { interruptionDates: 1 }] },
        { query: 'lean' },
      ]);
    SinonMongoose.calledOnceWithExactly(
      courseFindOneAndUpdate,
      [
        {
          query: 'findOneAndUpdate',
          args: [{ _id: courseId }, { $set: { interruptionDates: [{ startDate: '2025-01-06T10:20:00.000Z' }] } }],
        },
        { query: 'lean' },
      ]
    );
    sinon.assert.calledOnceWithExactly(
      createHistoryOnCourseInterruptionOrRestart,
      { courseId, action: COURSE_INTERRUPTION },
      credentials._id
    );
    sinon.assert.notCalled(courseBillFind);
    sinon.assert.notCalled(courseBillUpdateOne);
  });

  it('should restart an interrupted course (without bills on interruption period)', async () => {
    const courseId = new ObjectId();
    const payload = { interruptionDate: '2025-04-22T10:20:00.000Z' };
    const courseFromDb = {
      _id: courseId,
      interruptionDates: [
        { startDate: '2024-01-06T10:20:00.000Z', endDate: '2024-01-12T10:20:00.000Z' },
        { startDate: '2025-03-22T10:20:00.000Z' },
      ],
    };

    courseFindOne.returns(SinonMongoose.stubChainedQueries(courseFromDb, ['lean']));
    courseBillFind.returns(SinonMongoose.stubChainedQueries([], ['setOptions', 'lean']));
    courseFindOneAndUpdate.returns(SinonMongoose.stubChainedQueries(courseFromDb, ['lean']));

    await CourseHelper.updateCourse(courseId, payload, credentials);

    sinon.assert.notCalled(createHistoryOnEstimatedStartDateEdition);
    SinonMongoose.calledOnceWithExactly(
      courseFindOne,
      [
        { query: 'findOne', args: [{ _id: courseId }, { interruptionDates: 1 }] },
        { query: 'lean' },
      ]);
    SinonMongoose.calledOnceWithExactly(
      courseFindOneAndUpdate,
      [
        {
          query: 'findOneAndUpdate',
          args: [
            { _id: courseId },
            {
              $set: {
                interruptionDates: [
                  { startDate: '2024-01-06T10:20:00.000Z', endDate: '2024-01-12T10:20:00.000Z' },
                  { startDate: '2025-03-22T10:20:00.000Z', endDate: '2025-04-22T10:20:00.000Z' },
                ],
              },
            },
          ],
        },
        { query: 'lean' },
      ]
    );
    sinon.assert.calledOnceWithExactly(
      createHistoryOnCourseInterruptionOrRestart,
      { courseId, action: COURSE_RESTART },
      credentials._id
    );
    SinonMongoose.calledOnceWithExactly(
      courseBillFind,
      [
        {
          query: 'find',
          args: [{ course: courseId, maturityDate: { $gte: '2025-03-21T23:00:00.000Z' } }],
        },
        { query: 'setOptions', args: [{ isVendorUser: true }] },
        { query: 'lean' },
      ]
    );
    sinon.assert.notCalled(courseBillUpdateOne);
  });

  it('should restart an interrupted course (with bills on interruption period)', async () => {
    const courseId = new ObjectId();
    const payload = { interruptionDate: '2025-04-22T10:20:00.000Z' };
    const courseFromDb = {
      _id: courseId,
      interruptionDates: [
        { startDate: '2024-01-06T10:20:00.000Z', endDate: '2024-01-12T10:20:00.000Z' },
        { startDate: '2025-03-22T10:20:00.000Z' },
      ],
    };
    const billIds = [new ObjectId(), new ObjectId()];
    const bills = [
      { _id: billIds[0], course: courseId, maturityDate: '2025-04-01T10:20:00.000Z' },
      { _id: billIds[1], course: courseId, maturityDate: '2025-05-03T10:20:00.000Z' },
    ];

    courseFindOne.returns(SinonMongoose.stubChainedQueries(courseFromDb, ['lean']));
    courseBillFind.returns(SinonMongoose.stubChainedQueries(bills, ['setOptions', 'lean']));
    courseFindOneAndUpdate.returns(SinonMongoose.stubChainedQueries(courseFromDb, ['lean']));

    await CourseHelper.updateCourse(courseId, payload, credentials);

    sinon.assert.notCalled(createHistoryOnEstimatedStartDateEdition);
    SinonMongoose.calledOnceWithExactly(
      courseFindOne,
      [
        { query: 'findOne', args: [{ _id: courseId }, { interruptionDates: 1 }] },
        { query: 'lean' },
      ]);
    SinonMongoose.calledOnceWithExactly(
      courseFindOneAndUpdate,
      [
        {
          query: 'findOneAndUpdate',
          args: [
            { _id: courseId },
            {
              $set: {
                interruptionDates: [
                  { startDate: '2024-01-06T10:20:00.000Z', endDate: '2024-01-12T10:20:00.000Z' },
                  { startDate: '2025-03-22T10:20:00.000Z', endDate: '2025-04-22T10:20:00.000Z' },
                ],
              },
            },
          ],
        },
        { query: 'lean' },
      ]
    );
    sinon.assert.calledOnceWithExactly(
      createHistoryOnCourseInterruptionOrRestart,
      { courseId, action: COURSE_RESTART },
      credentials._id
    );
    SinonMongoose.calledOnceWithExactly(
      courseBillFind,
      [
        {
          query: 'find',
          args: [{ course: courseId, maturityDate: { $gte: '2025-03-21T23:00:00.000Z' } }],
        },
        { query: 'setOptions', args: [{ isVendorUser: true }] },
        { query: 'lean' },
      ]
    );
    sinon.assert.calledWithExactly(
      courseBillUpdateOne.getCall(0),
      { _id: billIds[0] },
      { $set: { maturityDate: '2025-05-02T21:40:00.000Z' } }
    );
    sinon.assert.calledWithExactly(
      courseBillUpdateOne.getCall(1),
      { _id: billIds[1] },
      { $set: { maturityDate: '2025-06-03T21:40:00.000Z' } }
    );
  });

  it('should restart an interrupted SINGLE course (with bills on interruption period)', async () => {
    const courseId = new ObjectId();
    const traineeId = new ObjectId();
    const trainerId = new ObjectId();
    const payload = { interruptionDate: '2025-04-22T10:20:00.000Z' };
    const courseFromDb = {
      _id: courseId,
      type: SINGLE,
      interruptionDates: [
        { startDate: '2024-01-06T10:20:00.000Z', endDate: '2024-01-12T10:20:00.000Z' },
        { startDate: '2025-03-22T10:20:00.000Z' },
      ],
    };
    const billIds = [new ObjectId(), new ObjectId()];
    const bills = [
      { _id: billIds[0], course: courseId, maturityDate: '2025-04-01T10:20:00.000Z' },
      { _id: billIds[1], course: courseId, maturityDate: '2025-05-03T10:20:00.000Z' },
    ];
    const courseWithTraineesAndTrainers = {
      _id: courseId,
      trainees: [{ _id: traineeId, identity: { firstname: 'Jean', lastname: 'Dupont' } }],
      trainers: [{ _id: trainerId, identity: { firstname: 'Marie', lastname: 'Martin' } }],
    };

    courseFindOne.onCall(0).returns(SinonMongoose.stubChainedQueries(courseFromDb, ['lean']));
    courseFindOne.onCall(1).returns(SinonMongoose.stubChainedQueries(courseWithTraineesAndTrainers));
    courseBillFind.returns(SinonMongoose.stubChainedQueries(bills, ['setOptions', 'lean']));
    courseFindOneAndUpdate.returns(SinonMongoose.stubChainedQueries(courseFromDb, ['lean']));

    await CourseHelper.updateCourse(courseId, payload, credentials);

    sinon.assert.calledOnceWithExactly(
      createHistoryOnCourseInterruptionOrRestart,
      { courseId, action: COURSE_RESTART },
      credentials._id
    );
    SinonMongoose.calledOnceWithExactly(
      courseBillFind,
      [
        {
          query: 'find',
          args: [{ course: courseId, maturityDate: { $gte: '2025-03-21T23:00:00.000Z' } }],
        },
        { query: 'setOptions', args: [{ isVendorUser: true }] },
        { query: 'lean' },
      ]
    );
    SinonMongoose.calledWithExactly(
      courseFindOne,
      [
        { query: 'findOne', args: [{ _id: courseId }, { trainees: 1, trainers: 1 }] },
        { query: 'populate', args: [{ path: 'trainees', select: 'identity' }] },
        { query: 'populate', args: [{ path: 'trainers', select: 'identity' }] },
        { query: 'lean' },
      ],
      1
    );
    sinon.assert.calledWithExactly(
      courseBillUpdateOne.getCall(0),
      { _id: billIds[0] },
      {
        $set: {
          maturityDate: '2025-05-02T21:40:00.000Z',
          'mainFee.description': 'Facture liée à des frais pédagogiques \r\n'
            + 'Contrat de professionnalisation \r\n'
            + 'ACCOMPAGNEMENT mai 2025 \r\n'
            + 'Nom de l\'apprenant·e: Jean DUPONT \r\n'
            + 'Nom du / des intervenants: Marie MARTIN',
        },
      }
    );
    sinon.assert.calledWithExactly(
      courseBillUpdateOne.getCall(1),
      { _id: billIds[1] },
      {
        $set: {
          maturityDate: '2025-06-03T21:40:00.000Z',
          'mainFee.description': 'Facture liée à des frais pédagogiques \r\n'
            + 'Contrat de professionnalisation \r\n'
            + 'ACCOMPAGNEMENT juin 2025 \r\n'
            + 'Nom de l\'apprenant·e: Jean DUPONT \r\n'
            + 'Nom du / des intervenants: Marie MARTIN',
        },
      }
    );
  });
});

describe('deleteCourse', () => {
  let courseFindOne;
  let deleteStudyTrack;
  let deleteCourse;
  let deleteCourseBill;
  let deleteCourseSmsHistory;
  let deleteCourseHistory;
  let deleteCourseSlot;
  let deleteQuestionnaireHistory;
  let findTrainingContract;
  let findTrainerMission;
  let deleteManyTrainingContract;
  let deleteTrainerMission;
  let deleteCourseFile;

  beforeEach(() => {
    courseFindOne = sinon.stub(Course, 'findOne');
    deleteStudyTrack = sinon.stub(StudyTrack, 'deleteOne');
    deleteCourse = sinon.stub(Course, 'deleteOne');
    deleteCourseBill = sinon.stub(CourseBill, 'deleteMany');
    deleteCourseSmsHistory = sinon.stub(CourseSmsHistory, 'deleteMany');
    deleteCourseHistory = sinon.stub(CourseHistory, 'deleteMany');
    deleteCourseSlot = sinon.stub(CourseSlot, 'deleteMany');
    deleteQuestionnaireHistory = sinon.stub(QuestionnaireHistory, 'deleteMany');
    findTrainingContract = sinon.stub(TrainingContract, 'find');
    deleteManyTrainingContract = sinon.stub(TrainingContractsHelper, 'deleteMany');
    findTrainerMission = sinon.stub(TrainerMission, 'find');
    deleteTrainerMission = sinon.stub(TrainerMission, 'deleteMany');
    deleteCourseFile = sinon.stub(GCloudStorageHelper, 'deleteCourseFile');
  });
  afterEach(() => {
    courseFindOne.restore();
    deleteStudyTrack.restore();
    deleteCourse.restore();
    deleteCourseBill.restore();
    deleteCourseSmsHistory.restore();
    deleteCourseHistory.restore();
    deleteCourseSlot.restore();
    deleteQuestionnaireHistory.restore();
    findTrainingContract.restore();
    deleteManyTrainingContract.restore();
    findTrainerMission.restore();
    deleteTrainerMission.restore();
    deleteCourseFile.restore();
  });

  it('should delete course and sms history', async () => {
    const courseId = new ObjectId();
    const studyTrackId = new ObjectId();
    const trainingContractList = [{ _id: new ObjectId() }, { _id: new ObjectId() }];
    const trainerMissionIds = [new ObjectId(), new ObjectId()];
    const trainerMissions = [
      { _id: trainerMissionIds[0], file: { publicId: '1234' } },
      { _id: trainerMissionIds[1], file: { publicId: '5678' } },
    ];

    courseFindOne.returns(SinonMongoose.stubChainedQueries({ _id: courseId, studyTrack: studyTrackId }, ['lean']));
    findTrainingContract.returns(SinonMongoose.stubChainedQueries(trainingContractList, ['setOptions', 'lean']));
    findTrainerMission.returns(SinonMongoose.stubChainedQueries(trainerMissions, ['lean']));

    await CourseHelper.deleteCourse(courseId);

    SinonMongoose.calledOnceWithExactly(
      courseFindOne,
      [{ query: 'findOne', args: [{ _id: courseId }, { studyTrack: 1 }] }, { query: 'lean' }]
    );
    sinon.assert.calledOnceWithExactly(deleteStudyTrack, { _id: studyTrackId, isReusable: { $ne: true } });
    sinon.assert.calledOnceWithExactly(deleteCourse, { _id: courseId });
    sinon.assert.calledOnceWithExactly(
      deleteCourseBill,
      { course: courseId, $or: [{ billedAt: { $exists: false } }, { billedAt: { $not: { $type: 'date' } } }] }
    );
    sinon.assert.calledOnceWithExactly(deleteCourseSmsHistory, { course: courseId });
    sinon.assert.calledOnceWithExactly(deleteCourseHistory, { course: courseId });
    sinon.assert.calledOnceWithExactly(deleteCourseSlot, { course: courseId });
    sinon.assert.calledOnceWithExactly(deleteQuestionnaireHistory, { course: courseId });
    sinon.assert.calledOnceWithExactly(deleteManyTrainingContract, trainingContractList.map(tc => tc._id));
    sinon.assert.calledOnceWithExactly(
      deleteTrainerMission,
      { _id: { $in: trainerMissionIds } }
    );
    SinonMongoose.calledOnceWithExactly(
      findTrainingContract,
      [
        { query: 'find', args: [{ course: courseId }, { _id: 1 }] },
        { query: 'setOptions', args: [{ isVendorUser: true }] },
        { query: 'lean' },
      ]
    );
    SinonMongoose.calledOnceWithExactly(
      findTrainerMission,
      [
        {
          query: 'find',
          args: [{ courses: courseId, cancelledAt: { $exists: true } }, { _id: 1, file: 1 }],
        },
        { query: 'lean' },
      ]
    );
    sinon.assert.calledTwice(deleteCourseFile);
    sinon.assert.calledWithExactly(deleteCourseFile.getCall(0), '1234');
    sinon.assert.calledWithExactly(deleteCourseFile.getCall(1), '5678');
  });
});

describe('sendSMS', () => {
  const courseId = new ObjectId();
  const trainees = [
    {
      contact: { countryCode: '+33', phone: '0123456789' },
      identity: { firstname: 'non', lasname: 'ok' },
      _id: 'qwertyuio',
    },
    {
      contact: { countryCode: '+33', phone: '0987654321' },
      identity: { firstname: 'test', lasname: 'ok' },
      _id: 'asdfghjkl',
    },
    { contact: {}, identity: { firstname: 'test', lasname: 'ko' }, _id: 'poiuytrewq' },
  ];
  const payload = { content: 'Ceci est un test.' };
  const credentials = { _id: new ObjectId() };

  let courseFindById;
  let courseSmsHistoryCreate;
  let sendStub;
  beforeEach(() => {
    courseFindById = sinon.stub(Course, 'findById');
    courseSmsHistoryCreate = sinon.stub(CourseSmsHistory, 'create');
    sendStub = sinon.stub(SmsHelper, 'send');
  });
  afterEach(() => {
    courseFindById.restore();
    courseSmsHistoryCreate.restore();
    sendStub.restore();
  });

  it('should send SMS to trainees and save missing phone trainee id', async () => {
    courseFindById.returns(SinonMongoose.stubChainedQueries({ trainees }));
    sendStub.onCall(0).returns();
    sendStub.onCall(1).returns(new Promise(() => { throw Boom.badRequest(); }));

    await CourseHelper.sendSMS(courseId, payload, credentials);

    SinonMongoose.calledOnceWithExactly(
      courseFindById,
      [
        { query: 'findById', args: [courseId] },
        { query: 'populate', args: [{ path: 'trainees', select: '_id contact' }] },
        { query: 'lean' },
      ]
    );
    sinon.assert.calledOnceWithExactly(
      courseSmsHistoryCreate,
      {
        type: payload.type,
        course: courseId,
        message: payload.content,
        sender: credentials._id,
        missingPhones: ['poiuytrewq'],
      }
    );
    sinon.assert.calledWith(
      sendStub.getCall(0),
      {
        recipient: '+33123456789',
        sender: 'Compani',
        content: payload.content,
        tag: COURSE_SMS,
      }
    );
    sinon.assert.calledWithExactly(
      sendStub.getCall(1),
      {
        recipient: '+33987654321',
        sender: 'Compani',
        content: payload.content,
        tag: COURSE_SMS,
      }
    );
  });

  it('should not save coursesmshistory if no sms is sent', async () => {
    try {
      courseFindById.returns(SinonMongoose.stubChainedQueries({ trainees }));
      sendStub.returns(new Promise(() => { throw Boom.badRequest(); }));

      await CourseHelper.sendSMS(courseId, payload, credentials);

      expect(false).toBe(true);
    } catch (e) {
      sinon.assert.notCalled(courseSmsHistoryCreate);
      expect(e).toEqual(Boom.badRequest());
    }
  });

  it('should do nothing if no phone numbers', async () => {
    const traineesWithoutPhoneNumbers = [
      { contact: {}, identity: { firstname: 'non', lasname: 'ok' }, _id: 'qwertyuio' },
      { contact: {}, identity: { firstname: 'test', lasname: 'ok' }, _id: 'asdfghjkl' },
      { contact: {}, identity: { firstname: 'test', lasname: 'ko' }, _id: 'poiuytrewq' },
    ];

    courseFindById.returns(SinonMongoose.stubChainedQueries({ trainees: traineesWithoutPhoneNumbers }));

    await CourseHelper.sendSMS(courseId, payload, credentials);

    sinon.assert.notCalled(sendStub);
    sinon.assert.notCalled(courseSmsHistoryCreate);
  });
});

describe('getSMSHistory', () => {
  const courseId = new ObjectId();
  const sms = [{ type: 'convocation', message: 'Hello, this is a test' }];
  let courseSmsHistoryFind;
  beforeEach(() => {
    courseSmsHistoryFind = sinon.stub(CourseSmsHistory, 'find');
  });
  afterEach(() => {
    courseSmsHistoryFind.restore();
  });

  it('should get SMS history', async () => {
    courseSmsHistoryFind.returns(SinonMongoose.stubChainedQueries(sms));

    const result = await CourseHelper.getSMSHistory(courseId);

    expect(result).toEqual(sms);
    SinonMongoose.calledOnceWithExactly(
      courseSmsHistoryFind,
      [
        { query: 'find', args: [{ course: courseId }] },
        { query: 'populate', args: [{ path: 'sender', select: 'identity.firstname identity.lastname' }] },
        { query: 'populate', args: [{ path: 'missingPhones', select: 'identity.firstname identity.lastname' }] },
        { query: 'lean' },
      ]
    );
  });
});

describe('addTrainee', () => {
  let courseFindOneAndUpdate;
  let userFindOne;
  let userUpdateOne;
  let createHistoryOnTraineeAddition;
  let sendBlendedCourseRegistrationNotification;
  beforeEach(() => {
    courseFindOneAndUpdate = sinon.stub(Course, 'findOneAndUpdate');
    userFindOne = sinon.stub(User, 'findOne');
    userUpdateOne = sinon.stub(User, 'updateOne');
    createHistoryOnTraineeAddition = sinon.stub(CourseHistoriesHelper, 'createHistoryOnTraineeAddition');
    sendBlendedCourseRegistrationNotification = sinon.stub(
      NotificationHelper,
      'sendBlendedCourseRegistrationNotification'
    );
  });
  afterEach(() => {
    courseFindOneAndUpdate.restore();
    userFindOne.restore();
    userUpdateOne.restore();
    createHistoryOnTraineeAddition.restore();
    sendBlendedCourseRegistrationNotification.restore();
  });

  it('should register an existing user who is connected to the mobile app (INTER course)', async () => {
    const user = {
      _id: new ObjectId(),
      formationExpoTokenList: 'ExponentPushToken[bla]',
      firstMobileConnectionDate: '2022-01-21T12:00:00.000Z',
    };
    const course = { _id: new ObjectId(), misc: 'Test', type: INTER_B2B };
    const payload = { trainee: user._id, company: new ObjectId(), isCertified: true };
    const credentials = { _id: new ObjectId(), company: { _id: new ObjectId() } };

    userFindOne.returns(user);
    userFindOne.returns(SinonMongoose.stubChainedQueries(user, ['lean']));
    courseFindOneAndUpdate.returns(course);

    await CourseHelper.addTrainee(course._id, payload, credentials);

    sinon.assert.calledOnceWithExactly(
      courseFindOneAndUpdate,
      { _id: course._id },
      { $addToSet: { trainees: user._id, certifiedTrainees: user._id } },
      { projection: { companies: 1, type: 1 } }
    );
    SinonMongoose.calledOnceWithExactly(
      userFindOne,
      [
        {
          query: 'findOne',
          args: [
            { _id: user._id },
            { formationExpoTokenList: 1, firstMobileConnectionDate: 1, loginCode: 1, 'local.password': 1 },
          ],
        },
        { query: 'lean' },
      ]
    );
    sinon.assert.calledOnceWithExactly(
      createHistoryOnTraineeAddition,
      { course: course._id, traineeId: user._id, company: payload.company },
      credentials._id
    );
    sinon.assert.calledOnceWithExactly(sendBlendedCourseRegistrationNotification, user, course._id);
    sinon.assert.notCalled(userUpdateOne);
  });

  it('should register an existing user who has already registered for a course and is NOT connected to the'
    + 'mobile app (INTER course)', async () => {
    const user = {
      _id: new ObjectId(),
      formationExpoTokenList: 'ExponentPushToken[bla]',
      loginCode: '6789',
    };
    const course = { _id: new ObjectId(), misc: 'Test', type: INTER_B2B };
    const payload = { trainee: user._id, company: new ObjectId() };
    const credentials = { _id: new ObjectId(), company: { _id: new ObjectId() } };

    userFindOne.returns(user);
    userFindOne.returns(SinonMongoose.stubChainedQueries(user, ['lean']));
    courseFindOneAndUpdate.returns(course);

    await CourseHelper.addTrainee(course._id, payload, credentials);

    sinon.assert.calledOnceWithExactly(
      courseFindOneAndUpdate,
      { _id: course._id },
      { $addToSet: { trainees: user._id } },
      { projection: { companies: 1, type: 1 } }
    );
    SinonMongoose.calledOnceWithExactly(
      userFindOne,
      [
        {
          query: 'findOne',
          args: [
            { _id: user._id },
            { formationExpoTokenList: 1, firstMobileConnectionDate: 1, loginCode: 1, 'local.password': 1 },
          ],
        },
        { query: 'lean' },
      ]
    );
    sinon.assert.calledOnceWithExactly(
      createHistoryOnTraineeAddition,
      { course: course._id, traineeId: user._id, company: payload.company },
      credentials._id
    );
    sinon.assert.calledOnceWithExactly(sendBlendedCourseRegistrationNotification, user, course._id);
    sinon.assert.notCalled(userUpdateOne);
  });

  it('should register an existing user with a password to course and not create loginCode', async () => {
    const user = { _id: new ObjectId(), formationExpoTokenList: 'ExponentPushToken[bla]', local: { password: 'hash' } };
    const course = { _id: new ObjectId(), misc: 'Test', type: INTRA, companies: [new ObjectId()] };
    const payload = { trainee: user._id };
    const credentials = { _id: new ObjectId(), company: { _id: new ObjectId() } };

    userFindOne.returns(SinonMongoose.stubChainedQueries(user, ['lean']));
    courseFindOneAndUpdate.returns(course);

    await CourseHelper.addTrainee(course._id, payload, credentials);

    sinon.assert.notCalled(userUpdateOne);
    sinon.assert.calledOnceWithExactly(sendBlendedCourseRegistrationNotification, user, course._id);
  });

  it('should register an existing user to course (INTRA) and create loginCode in db', async () => {
    const user = { _id: new ObjectId(), formationExpoTokenList: 'ExponentPushToken[bla]' };
    const course = { _id: new ObjectId(), misc: 'Test', type: INTRA, companies: [new ObjectId()] };
    const payload = { trainee: user._id };
    const credentials = { _id: new ObjectId(), company: { _id: new ObjectId() } };

    userFindOne.returns(user);
    userFindOne.returns(SinonMongoose.stubChainedQueries(user, ['lean']));
    courseFindOneAndUpdate.returns(course);

    await CourseHelper.addTrainee(course._id, payload, credentials);

    sinon.assert.calledOnceWithExactly(
      courseFindOneAndUpdate,
      { _id: course._id },
      { $addToSet: { trainees: user._id } },
      { projection: { companies: 1, type: 1 } }
    );
    SinonMongoose.calledOnceWithExactly(
      userFindOne,
      [
        {
          query: 'findOne',
          args: [
            { _id: user._id },
            { formationExpoTokenList: 1, firstMobileConnectionDate: 1, loginCode: 1, 'local.password': 1 },
          ],
        },
        { query: 'lean' },
      ]
    );
    sinon.assert.calledOnceWithExactly(
      userUpdateOne,
      { _id: user._id },
      { $set: { loginCode: sinon.match(/^\d{4}$/) } }
    );
    sinon.assert.calledOnceWithExactly(
      createHistoryOnTraineeAddition,
      { course: course._id, traineeId: user._id, company: course.companies[0] },
      credentials._id
    );
    sinon.assert.calledOnceWithExactly(sendBlendedCourseRegistrationNotification, user, course._id);
  });
});

describe('registerToELearningCourse', () => {
  let updateOne;
  beforeEach(() => {
    updateOne = sinon.stub(Course, 'updateOne');
  });
  afterEach(() => {
    updateOne.restore();
  });

  it('should add a course trainee using existing user', async () => {
    const courseId = new ObjectId();
    const credentials = { _id: new ObjectId() };
    await CourseHelper.registerToELearningCourse(courseId, credentials);
    sinon.assert.calledOnceWithExactly(updateOne, { _id: courseId }, { $addToSet: { trainees: credentials._id } });
  });
});

describe('removeCourseTrainee', () => {
  let updateOne;
  let createHistoryOnTraineeDeletion;
  let slotsFind;
  let attendanceDeleteMany;
  beforeEach(() => {
    updateOne = sinon.stub(Course, 'updateOne');
    createHistoryOnTraineeDeletion = sinon.stub(CourseHistoriesHelper, 'createHistoryOnTraineeDeletion');
    slotsFind = sinon.stub(CourseSlot, 'find');
    attendanceDeleteMany = sinon.stub(Attendance, 'deleteMany');
  });
  afterEach(() => {
    updateOne.restore();
    createHistoryOnTraineeDeletion.restore();
    slotsFind.restore();
    attendanceDeleteMany.restore();
  });

  it('should remove a course trainee', async () => {
    const course = new ObjectId();
    const traineeId = new ObjectId();
    const removedBy = { _id: new ObjectId() };
    const slotsIds = [new ObjectId(), new ObjectId()];
    const slots = [{ _id: slotsIds[0] }, { _id: slotsIds[1] }];

    slotsFind.returns(SinonMongoose.stubChainedQueries(slots, ['lean']));

    await CourseHelper.removeCourseTrainee(course, traineeId, removedBy);
    SinonMongoose.calledOnceWithExactly(
      slotsFind,
      [{ query: 'find', args: [{ course }, { _id: 1 }] }, { query: 'lean' }]
    );
    sinon.assert.calledOnceWithExactly(
      updateOne,
      { _id: course },
      { $pull: { trainees: traineeId, certifiedTrainees: traineeId } }
    );
    sinon.assert.calledOnceWithExactly(createHistoryOnTraineeDeletion, { course, traineeId }, removedBy._id);
    sinon.assert.calledOnceWithExactly(
      attendanceDeleteMany,
      { courseSlot: { $in: slotsIds }, trainee: traineeId, status: MISSING }
    );
  });
});

describe('formatInterCourseSlotsForPdf', () => {
  it('should format slot for pdf', () => {
    const slot = {
      startDate: '2020-03-20T09:00:00',
      endDate: '2020-03-20T11:00:00',
      address: { fullAddress: 'je suis une adress' },
    };

    const result = CourseHelper.formatInterCourseSlotsForPdf(slot);

    expect(result).toEqual({
      address: 'je suis une adress',
      date: '20/03/2020',
      startHour: '09:00',
      endHour: '11:00',
      duration: '2h',
    });
  });
});

describe('groupSlotsByDate', () => {
  it('should group slots by date', () => {
    const slots = [
      {
        startDate: '2020-03-20T09:00:00',
        endDate: '2020-03-20T11:00:00',
        address: { fullAddress: '37 rue de Ponthieu 75008 Paris' },
      },
      { startDate: '2020-04-12T09:00:00', endDate: '2020-04-12T11:30:00' },
      { startDate: '2020-04-12T14:00:00', endDate: '2020-04-12T17:30:00' },
    ];

    const result = CourseHelper.groupSlotsByDate(slots);

    expect(result).toEqual([
      [{
        startDate: '2020-03-20T09:00:00',
        endDate: '2020-03-20T11:00:00',
        address: { fullAddress: '37 rue de Ponthieu 75008 Paris' },
      }], [
        { startDate: '2020-04-12T09:00:00', endDate: '2020-04-12T11:30:00' },
        { startDate: '2020-04-12T14:00:00', endDate: '2020-04-12T17:30:00' },
      ],
    ]);
  });
});

describe('formatIntraCourseForPdf', () => {
  let formatIdentity;
  let groupSlotsByDate;
  let formatIntraCourseSlotsForPdf;
  let getCompanyAtCourseRegistrationList;
  let findCompanies;
  beforeEach(() => {
    formatIdentity = sinon.stub(UtilsHelper, 'formatIdentity');
    groupSlotsByDate = sinon.stub(CourseHelper, 'groupSlotsByDate');
    formatIntraCourseSlotsForPdf = sinon.stub(CourseHelper, 'formatIntraCourseSlotsForPdf');
    getCompanyAtCourseRegistrationList = sinon
      .stub(CourseHistoriesHelper, 'getCompanyAtCourseRegistrationList');
    findCompanies = sinon.stub(Company, 'find');
  });
  afterEach(() => {
    formatIdentity.restore();
    groupSlotsByDate.restore();
    formatIntraCourseSlotsForPdf.restore();
    getCompanyAtCourseRegistrationList.restore();
    findCompanies.restore();
  });

  it('should format course for pdf (intra)', async () => {
    const course = {
      misc: 'des infos en plus',
      tradeName: 'programme',
      trainers: [
        { identity: { lastname: 'MasterClass' } },
        { identity: { lastname: 'MasterCompani' } },
      ],
      subProgram: {
        steps: [
          { type: 'on_site', theoreticalDuration: 'PT7200S' },
          { type: 'on_site', theoreticalDuration: 'PT9000S' },
          { type: 'on_site', theoreticalDuration: 'PT12600S' },
          { type: 'remote', theoreticalDuration: 'PT5400S' },
          { type: 'e_learning', theoreticalDuration: 'PT3600S' },
        ],
      },
      slots: [
        {
          startDate: '2020-03-20T09:00:00',
          endDate: '2020-03-20T11:00:00',
          address: { fullAddress: '37 rue de Ponthieu 75008 Paris' },
        },
        { startDate: '2020-04-12T09:00:00', endDate: '2020-04-12T11:30:00' },
        { startDate: '2020-04-12T14:00:00', endDate: '2020-04-12T17:30:00' },
        { startDate: '2020-04-14T18:00:00', endDate: '2020-04-14T19:30:00' },
      ],
      companies: [{ name: 'alenvi' }],
      type: INTRA,
      trainees: [],
      maxTrainees: 5,
    };

    groupSlotsByDate.returns([
      [{
        startDate: '2020-03-20T09:00:00',
        endDate: '2020-03-20T11:00:00',
        address: { fullAddress: '37 rue de Ponthieu 75008 Paris' },
      }], [
        { startDate: '2020-04-12T09:00:00', endDate: '2020-04-12T11:30:00' },
        { startDate: '2020-04-12T14:00:00', endDate: '2020-04-12T17:30:00' },
      ],
      [{ startDate: '2020-04-14T18:00:00', endDate: '2020-04-14T19:30:00' }],
    ]);
    formatIntraCourseSlotsForPdf.onCall(0).returns({ startHour: 'slot1' });
    formatIntraCourseSlotsForPdf.onCall(1).returns({ startHour: 'slot2' });
    formatIntraCourseSlotsForPdf.onCall(2).returns({ startHour: 'slot3' });
    formatIntraCourseSlotsForPdf.onCall(3).returns({ startHour: 'slot4' });

    const result = await CourseHelper.formatIntraCourseForPdf(course);

    expect(result).toEqual({
      dates: [
        {
          course: {
            name: 'programme - des infos en plus',
            duration: '9h30',
            company: 'alenvi',
            trainer: '',
            type: INTRA,
            maxTrainees: 5,
          },
          address: '37 rue de Ponthieu 75008 Paris',
          slots: [{ startHour: 'slot1' }],
          date: '20/03/2020',
        },
        {
          course: {
            name: 'programme - des infos en plus',
            duration: '9h30',
            company: 'alenvi',
            trainer: '',
            type: INTRA,
            maxTrainees: 5,
          },
          address: '',
          slots: [{ startHour: 'slot2' }, { startHour: 'slot3' }],
          date: '12/04/2020',
        },
        {
          course: {
            name: 'programme - des infos en plus',
            duration: '9h30',
            company: 'alenvi',
            trainer: '',
            type: INTRA,
            maxTrainees: 5,
          },
          address: '',
          slots: [{ startHour: 'slot4' }],
          date: '14/04/2020',
        },
      ],
      trainees: [],
    });
    sinon.assert.notCalled(formatIdentity);
    sinon.assert.calledOnceWithExactly(groupSlotsByDate, [
      {
        startDate: '2020-03-20T09:00:00',
        endDate: '2020-03-20T11:00:00',
        address: { fullAddress: '37 rue de Ponthieu 75008 Paris' },
      },
      { startDate: '2020-04-12T09:00:00', endDate: '2020-04-12T11:30:00' },
      { startDate: '2020-04-12T14:00:00', endDate: '2020-04-12T17:30:00' },
      { startDate: '2020-04-14T18:00:00', endDate: '2020-04-14T19:30:00' },
    ]);
    sinon.assert.calledWithExactly(formatIntraCourseSlotsForPdf.getCall(0), course.slots[0]);
    sinon.assert.calledWithExactly(formatIntraCourseSlotsForPdf.getCall(1), course.slots[1]);
    sinon.assert.calledWithExactly(formatIntraCourseSlotsForPdf.getCall(2), course.slots[2]);
    sinon.assert.calledWithExactly(formatIntraCourseSlotsForPdf.getCall(3), course.slots[3]);
    sinon.assert.callCount(formatIntraCourseSlotsForPdf, 4);
    sinon.assert.notCalled(getCompanyAtCourseRegistrationList);
    sinon.assert.notCalled(findCompanies);
  });

  it('should format course for pdf (intra_holding)', async () => {
    const traineeIds = [new ObjectId(), new ObjectId()];
    const companyIds = [new ObjectId(), new ObjectId()];
    const course = {
      misc: 'des infos en plus',
      tradeName: 'programme',
      trainers: [{ identity: { lastname: 'MasterClass' } }],
      subProgram: {
        steps: [
          { type: 'on_site', theoreticalDuration: 'PT7200S' },
          { type: 'on_site', theoreticalDuration: 'PT9000S' },
          { type: 'on_site', theoreticalDuration: 'PT12600S' },
          { type: 'e_learning', theoreticalDuration: 'PT3600S' },
        ],
      },
      slots: [
        {
          startDate: '2020-03-20T09:00:00',
          endDate: '2020-03-20T11:00:00',
          address: { fullAddress: '37 rue de Ponthieu 75008 Paris' },
        },
        { startDate: '2020-04-12T09:00:00', endDate: '2020-04-12T11:30:00' },
        { startDate: '2020-04-12T14:00:00', endDate: '2020-04-12T17:30:00' },
      ],
      trainees: [
        { _id: traineeIds[0], identity: { firstname: 'Alain', lastname: 'Ducas' } },
        { _id: traineeIds[1], identity: { firstname: 'Philippe', lastname: 'Etchebest' } },
      ],
      companies: [{ _id: companyIds[0], name: 'alenvi' }, { _id: companyIds[1], name: 'biens communs' }],
      maxTrainees: 5,
      type: INTRA_HOLDING,
    };

    formatIdentity.onCall(0).returns('MasterClass');
    groupSlotsByDate.returns([[{
      startDate: '2020-03-20T09:00:00',
      endDate: '2020-03-20T11:00:00',
      address: { fullAddress: '37 rue de Ponthieu 75008 Paris' },
    }], [
      { startDate: '2020-04-12T09:00:00', endDate: '2020-04-12T11:30:00' },
      { startDate: '2020-04-12T14:00:00', endDate: '2020-04-12T17:30:00' },
    ]]);
    getCompanyAtCourseRegistrationList.returns([
      { trainee: traineeIds[0], company: companyIds[0] },
      { trainee: traineeIds[1], company: companyIds[1] },
    ]);
    findCompanies.returns(
      SinonMongoose.stubChainedQueries(
        [{ _id: companyIds[0], name: 'alenvi' }, { _id: companyIds[1], name: 'biens communs' }],
        ['lean'])
    );
    formatIdentity.onCall(1).returns('Alain DUCAS');
    formatIdentity.onCall(2).returns('Philippe ETCHEBEST');
    formatIntraCourseSlotsForPdf.onCall(0).returns({ startHour: 'slot1' });
    formatIntraCourseSlotsForPdf.onCall(1).returns({ startHour: 'slot2' });
    formatIntraCourseSlotsForPdf.onCall(2).returns({ startHour: 'slot3' });

    const result = await CourseHelper.formatIntraCourseForPdf(course);

    expect(result).toEqual({
      dates: [{
        course: {
          name: 'programme - des infos en plus',
          duration: '8h',
          company: 'alenvi, biens communs',
          trainer: 'MasterClass',
          type: INTRA_HOLDING,
          maxTrainees: 5,
        },
        address: '37 rue de Ponthieu 75008 Paris',
        slots: [{ startHour: 'slot1' }],
        date: '20/03/2020',
      }, {
        course: {
          name: 'programme - des infos en plus',
          duration: '8h',
          company: 'alenvi, biens communs',
          trainer: 'MasterClass',
          type: INTRA_HOLDING,
          maxTrainees: 5,
        },
        address: '',
        slots: [{ startHour: 'slot2' }, { startHour: 'slot3' }],
        date: '12/04/2020',
      }],
      trainees: [
        { _id: traineeIds[0], traineeName: 'Alain DUCAS', registrationCompany: 'alenvi' },
        { _id: traineeIds[1], traineeName: 'Philippe ETCHEBEST', registrationCompany: 'biens communs' },
      ],
    });
    sinon.assert.calledWithExactly(formatIdentity.getCall(0), { lastname: 'MasterClass' }, 'FL');
    sinon.assert.calledOnceWithExactly(groupSlotsByDate, [
      {
        startDate: '2020-03-20T09:00:00',
        endDate: '2020-03-20T11:00:00',
        address: { fullAddress: '37 rue de Ponthieu 75008 Paris' },
      },
      { startDate: '2020-04-12T09:00:00', endDate: '2020-04-12T11:30:00' },
      { startDate: '2020-04-12T14:00:00', endDate: '2020-04-12T17:30:00' },
    ]);
    sinon.assert.calledOnceWithExactly(
      getCompanyAtCourseRegistrationList,
      { key: COURSE, value: course._id },
      { key: TRAINEE, value: course.trainees }
    );
    SinonMongoose.calledOnceWithExactly(
      findCompanies,
      [
        { query: 'find', args: [{ _id: { $in: companyIds } }, { name: 1 }] },
        { query: 'lean' },
      ]
    );
    sinon.assert.calledWithExactly(formatIdentity.getCall(1), { firstname: 'Alain', lastname: 'Ducas' }, 'FL');
    sinon.assert.calledWithExactly(formatIdentity.getCall(2), { firstname: 'Philippe', lastname: 'Etchebest' }, 'FL');
    sinon.assert.calledWithExactly(formatIntraCourseSlotsForPdf.getCall(0), course.slots[0]);
    sinon.assert.calledWithExactly(formatIntraCourseSlotsForPdf.getCall(1), course.slots[1]);
    sinon.assert.calledWithExactly(formatIntraCourseSlotsForPdf.getCall(2), course.slots[2]);
    sinon.assert.callCount(formatIntraCourseSlotsForPdf, 3);
  });
});

describe('formatInterCourseForPdf', () => {
  let formatIdentity;
  let formatInterCourseSlotsForPdf;
  let getCompanyAtCourseRegistrationList;
  let findCompanies;
  beforeEach(() => {
    formatIdentity = sinon.stub(UtilsHelper, 'formatIdentity');
    formatInterCourseSlotsForPdf = sinon.stub(CourseHelper, 'formatInterCourseSlotsForPdf');
    getCompanyAtCourseRegistrationList = sinon
      .stub(CourseHistoriesHelper, 'getCompanyAtCourseRegistrationList');
    findCompanies = sinon.stub(Company, 'find');
  });
  afterEach(() => {
    formatIdentity.restore();
    formatInterCourseSlotsForPdf.restore();
    getCompanyAtCourseRegistrationList.restore();
    findCompanies.restore();
  });

  it('should format course for pdf', async () => {
    const traineeIds = [new ObjectId(), new ObjectId()];
    const companyId = new ObjectId();
    const course = {
      _id: new ObjectId(),
      slots: [
        { startDate: '2020-03-20T09:00:00', endDate: '2020-03-20T11:00:00' },
        { startDate: '2020-04-21T09:00:00', endDate: '2020-04-21T11:30:00' },
        { startDate: '2020-04-12T09:00:00', endDate: '2020-04-12T11:30:00', trainees: [traineeIds[0]] },
        { startDate: '2020-04-15T09:00:00', endDate: '2020-04-15T11:30:00', trainees: [traineeIds[1]] },
      ],
      misc: 'des infos en plus',
      tradeName: 'programme de formation',
      trainers: [
        { identity: { lastname: 'MasterClass' } },
        { identity: { lastname: 'MasterCompani' } },
      ],
      trainees: [
        { _id: traineeIds[0], identity: { lastname: 'trainee 1' } },
        { _id: traineeIds[1], identity: { lastname: 'trainee 2' } },
      ],
      subProgram: {
        steps: [
          { type: 'on_site', theoreticalDuration: 'PT7200S' },
          { type: 'on_site', theoreticalDuration: 'PT9000S' },
          { type: 'on_site', theoreticalDuration: 'PT9000S' },
          { type: 'remote', theoreticalDuration: 'PT9000S' },
          { type: 'e_learning', theoreticalDuration: 'PT3600S' },
        ],
      },
    };

    formatInterCourseSlotsForPdf.returns('slot');
    formatIdentity.onCall(0).returns('trainee 1');
    formatIdentity.onCall(1).returns('trainee 2');
    getCompanyAtCourseRegistrationList
      .returns([{ trainee: traineeIds[0], company: companyId }, { trainee: traineeIds[1], company: companyId }]);
    findCompanies.returns(SinonMongoose.stubChainedQueries([{ _id: companyId, name: 'alenvi' }], ['lean']));

    const result = await CourseHelper.formatInterCourseForPdf(course);

    expect(result).toEqual({
      trainees: [
        {
          _id: traineeIds[0],
          traineeName: 'trainee 1',
          registrationCompany: 'alenvi',
          course: {
            name: 'programme de formation - des infos en plus',
            slots: ['slot', 'slot', 'slot', 'slot'],
            trainer: '',
            firstDate: '20/03/2020',
            lastDate: '21/04/2020',
            duration: '9h30',
          },
        },
        {
          _id: traineeIds[1],
          traineeName: 'trainee 2',
          registrationCompany: 'alenvi',
          course: {
            name: 'programme de formation - des infos en plus',
            slots: ['slot', 'slot', 'slot', 'slot'],
            trainer: '',
            firstDate: '20/03/2020',
            lastDate: '21/04/2020',
            duration: '9h30',
          },
        },
      ],
    });
    sinon.assert.calledWithExactly(formatIdentity.getCall(0), { lastname: 'trainee 1' }, 'FL');
    sinon.assert.calledWithExactly(formatIdentity.getCall(1), { lastname: 'trainee 2' }, 'FL');
    sinon.assert.calledOnceWithExactly(
      getCompanyAtCourseRegistrationList,
      { key: COURSE, value: course._id },
      { key: TRAINEE, value: course.trainees }
    );
    sinon.assert.callCount(formatInterCourseSlotsForPdf, 4);
    SinonMongoose.calledOnceWithExactly(
      findCompanies,
      [
        { query: 'find', args: [{ _id: { $in: [companyId] } }, { name: 1 }] },
        { query: 'lean' },
      ]
    );
  });

  it('should format course without trainees', async () => {
    const course = {
      _id: new ObjectId(),
      slots: [
        { startDate: '2020-03-20T09:00:00', endDate: '2020-03-20T11:00:00' },
        { startDate: '2020-04-21T09:00:00', endDate: '2020-04-21T11:30:00' },
        { startDate: '2020-04-12T09:00:00', endDate: '2020-04-12T11:30:00' },
      ],
      misc: 'des infos en plus',
      tradeName: 'programme de formation',
      trainers: [{ identity: { lastname: 'MasterClass' } }],
      trainees: [],
      subProgram: {
        steps: [
          { type: 'on_site', theoreticalDuration: 'PT7200S' },
          { type: 'on_site', theoreticalDuration: 'PT9000S' },
          { type: 'on_site', theoreticalDuration: 'PT9000S' },
          { type: 'e_learning', theoreticalDuration: 'PT3600S' },
        ],
      },
    };

    formatInterCourseSlotsForPdf.returns('slot');
    formatIdentity.returns('MasterClass');
    getCompanyAtCourseRegistrationList.returns([]);
    findCompanies.returns(SinonMongoose.stubChainedQueries([], ['lean']));

    const result = await CourseHelper.formatInterCourseForPdf(course);

    expect(result).toEqual({
      trainees: [
        {
          traineeName: '',
          registrationCompany: '',
          course: {
            name: 'programme de formation - des infos en plus',
            slots: ['slot', 'slot', 'slot'],
            trainer: 'MasterClass',
            firstDate: '20/03/2020',
            lastDate: '21/04/2020',
            duration: '7h',
          },
        },
      ],
    });
    sinon.assert.calledOnceWithExactly(formatIdentity, { lastname: 'MasterClass' }, 'FL');
    sinon.assert.calledOnceWithExactly(
      getCompanyAtCourseRegistrationList,
      { key: COURSE, value: course._id },
      { key: TRAINEE, value: course.trainees }
    );
    sinon.assert.callCount(formatInterCourseSlotsForPdf, 3);
    SinonMongoose.calledOnceWithExactly(
      findCompanies,
      [
        { query: 'find', args: [{ _id: { $in: [] } }, { name: 1 }] },
        { query: 'lean' },
      ]
    );
  });
});

describe('generateAttendanceSheets', () => {
  let courseFindOne;
  let formatInterCourseForPdf;
  let formatIntraCourseForPdf;
  let generatePdf;
  let interAttendanceSheetGetPdf;
  let intraAttendanceSheetGetPdf;
  beforeEach(() => {
    courseFindOne = sinon.stub(Course, 'findOne');
    formatInterCourseForPdf = sinon.stub(CourseHelper, 'formatInterCourseForPdf');
    formatIntraCourseForPdf = sinon.stub(CourseHelper, 'formatIntraCourseForPdf');
    generatePdf = sinon.stub(PdfHelper, 'generatePdf');
    interAttendanceSheetGetPdf = sinon.stub(InterAttendanceSheet, 'getPdf');
    intraAttendanceSheetGetPdf = sinon.stub(IntraAttendanceSheet, 'getPdf');
  });
  afterEach(() => {
    courseFindOne.restore();
    formatInterCourseForPdf.restore();
    formatIntraCourseForPdf.restore();
    generatePdf.restore();
    interAttendanceSheetGetPdf.restore();
    intraAttendanceSheetGetPdf.restore();
  });

  it('should download attendance sheet for inter b2b course', async () => {
    const courseId = new ObjectId();
    const course = { misc: 'des infos en plus', type: INTER_B2B };

    courseFindOne.returns(SinonMongoose.stubChainedQueries(course));

    formatInterCourseForPdf.returns({ name: 'la formation - des infos en plus' });
    interAttendanceSheetGetPdf.returns('pdf');

    await CourseHelper.generateAttendanceSheets(courseId, {});

    SinonMongoose.calledOnceWithExactly(courseFindOne, [
      { query: 'findOne', args: [{ _id: courseId }, { misc: 1, type: 1, maxTrainees: 1, tradeName: 1 }] },
      { query: 'populate', args: [{ path: 'companies', select: 'name' }] },
      {
        query: 'populate',
        args: [{ path: 'slots', select: 'startDate endDate address trainees' }],
      },
      { query: 'populate', args: [{ path: 'trainees', select: 'identity' }] },
      { query: 'populate', args: [{ path: 'trainers', select: 'identity' }] },
      {
        query: 'populate',
        args: [{
          path: 'subProgram',
          select: 'steps',
          populate: { path: 'steps', select: 'type theoreticalDuration' },
        }],
      },
      { query: 'lean' },
    ]);
    sinon.assert.calledOnceWithExactly(formatInterCourseForPdf, course);
    sinon.assert.notCalled(formatIntraCourseForPdf);
    sinon.assert.notCalled(intraAttendanceSheetGetPdf);
    sinon.assert.calledOnceWithExactly(interAttendanceSheetGetPdf, { name: 'la formation - des infos en plus' });
  });

  it('should download attendance sheet for intra course (prefilled)', async () => {
    const courseId = new ObjectId();
    const course = { misc: 'des infos en plus', type: INTRA };

    courseFindOne.returns(SinonMongoose.stubChainedQueries(course));

    formatIntraCourseForPdf.returns({ name: 'la formation - des infos en plus' });
    intraAttendanceSheetGetPdf.returns('pdf');

    await CourseHelper.generateAttendanceSheets(courseId, { isPreFilled: true });

    SinonMongoose.calledOnceWithExactly(courseFindOne, [
      { query: 'findOne', args: [{ _id: courseId }, { misc: 1, type: 1, maxTrainees: 1, tradeName: 1 }] },
      { query: 'populate', args: [{ path: 'companies', select: 'name' }] },
      {
        query: 'populate',
        args: [{ path: 'slots', select: 'startDate endDate address trainees' }],
      },
      { query: 'populate', args: [{ path: 'trainees', select: 'identity' }] },
      { query: 'populate', args: [{ path: 'trainers', select: 'identity' }] },
      {
        query: 'populate',
        args: [{
          path: 'subProgram',
          select: 'steps',
          populate: { path: 'steps', select: 'type theoreticalDuration' },
        }],
      },
      { query: 'lean' },
    ]);
    sinon.assert.calledOnceWithExactly(formatIntraCourseForPdf, course);
    sinon.assert.notCalled(formatInterCourseForPdf);
    sinon.assert.calledOnceWithExactly(intraAttendanceSheetGetPdf, { name: 'la formation - des infos en plus' });
  });

  it('should download attendance sheet for intra_holding course (empty)', async () => {
    const courseId = new ObjectId();
    const course = {
      misc: 'des infos en plus',
      type: INTRA_HOLDING,
      trainees: [{ identity: { lastname: 'A', firstname: 'B' } }],
    };

    courseFindOne.returns(SinonMongoose.stubChainedQueries(course));

    formatIntraCourseForPdf.returns({ name: 'la formation - des infos en plus' });
    intraAttendanceSheetGetPdf.returns('pdf');

    await CourseHelper.generateAttendanceSheets(courseId, { isPreFilled: false });

    SinonMongoose.calledOnceWithExactly(courseFindOne, [
      { query: 'findOne', args: [{ _id: courseId }, { misc: 1, type: 1, maxTrainees: 1, tradeName: 1 }] },
      { query: 'populate', args: [{ path: 'companies', select: 'name' }] },
      {
        query: 'populate',
        args: [{ path: 'slots', select: 'startDate endDate address trainees' }],
      },
      { query: 'populate', args: [{ path: 'trainees', select: 'identity' }] },
      { query: 'populate', args: [{ path: 'trainers', select: 'identity' }] },
      {
        query: 'populate',
        args: [{
          path: 'subProgram',
          select: 'steps',
          populate: { path: 'steps', select: 'type theoreticalDuration' },
        }],
      },
      { query: 'lean' },
    ]);
    sinon.assert.calledOnceWithExactly(
      formatIntraCourseForPdf,
      { misc: 'des infos en plus', type: INTRA_HOLDING, trainees: [] }
    );
    sinon.assert.notCalled(formatInterCourseForPdf);
    sinon.assert.calledOnceWithExactly(intraAttendanceSheetGetPdf, { name: 'la formation - des infos en plus' });
  });
});

describe('formatCourseForDocuments', () => {
  let getTotalDuration;
  beforeEach(() => {
    getTotalDuration = sinon.stub(UtilsHelper, 'getTotalDuration');
  });
  afterEach(() => {
    getTotalDuration.restore();
  });

  it('should format course for docx (custom certificate)', () => {
    const subProgramId = new ObjectId();
    const traineesIds = [new ObjectId(), new ObjectId()];
    const course = {
      trainees: [{ _id: traineesIds[0] }, { _id: traineesIds[1] }],
      slots: [
        { startDate: '2020-03-20T09:00:00', endDate: '2020-03-20T11:00:00', trainees: [traineesIds[0]] },
        { startDate: '2020-04-12T09:00:00', endDate: '2020-04-12T11:30:00' },
        { startDate: '2020-04-21T09:00:00', endDate: '2020-04-21T11:30:00' },
      ],
      tradeName: 'nom du programme',
      subProgram: {
        _id: subProgramId,
        program: { learningGoals: 'Apprendre' },
        steps: [{ type: E_LEARNING, theoreticalDuration: 'PT3600S' }],
      },
    };
    getTotalDuration.onCall(0).returns('PT25200S');
    getTotalDuration.onCall(1).returns('PT18000S');

    const result = CourseHelper.formatCourseForDocuments(course);

    expect(result).toEqual({
      duration: {
        eLearning: '1h',
        [traineesIds[0]]: { onSite: '7h', total: '8h' },
        [traineesIds[1]]: { onSite: '5h', total: '6h' },
      },
      learningGoals: 'Apprendre',
      subProgramId,
      startDate: '20/03/2020',
      endDate: '21/04/2020',
      programName: 'NOM DU PROGRAMME',
      steps: [{ type: E_LEARNING, theoreticalDuration: 'PT3600S' }],
    });
    sinon.assert.calledWithExactly(
      getTotalDuration.getCall(0),
      [
        { startDate: '2020-03-20T09:00:00', endDate: '2020-03-20T11:00:00', trainees: [traineesIds[0]] },
        { startDate: '2020-04-12T09:00:00', endDate: '2020-04-12T11:30:00' },
        { startDate: '2020-04-21T09:00:00', endDate: '2020-04-21T11:30:00' },
      ],
      false
    );
    sinon.assert.calledWithExactly(
      getTotalDuration.getCall(1),
      [
        { startDate: '2020-04-12T09:00:00', endDate: '2020-04-12T11:30:00' },
        { startDate: '2020-04-21T09:00:00', endDate: '2020-04-21T11:30:00' },
      ],
      false
    );
  });

  it('should format course for docx (official certificate)', () => {
    const subProgramId = new ObjectId();
    const companyId = new ObjectId();
    const otherCompanyId = new ObjectId();
    const companies = [{ _id: companyId, name: 'structure' }, { _id: otherCompanyId, name: 'other structure' }];
    const traineesIds = [new ObjectId(), new ObjectId()];
    const course = {
      trainees: [{ _id: traineesIds[0] }, { _id: traineesIds[1] }],
      slots: [
        { startDate: '2020-03-20T09:00:00', endDate: '2020-03-20T11:00:00', trainees: [traineesIds[0]] },
        { startDate: '2020-04-12T09:00:00', endDate: '2020-04-12T11:30:00' },
        { startDate: '2020-04-21T09:00:00', endDate: '2020-04-21T11:30:00' },
      ],
      tradeName: 'nom du programme',
      subProgram: {
        _id: subProgramId,
        program: { learningGoals: 'Apprendre' },
        steps: [],
      },
      companies,
    };
    getTotalDuration.onCall(0).returns('PT25200S');
    getTotalDuration.onCall(1).returns('PT18000S');

    const result = CourseHelper.formatCourseForDocuments(course, OFFICIAL);

    expect(result).toEqual({
      duration: {
        eLearning: '0h',
        [traineesIds[0]]: { onSite: '7h', total: '7h' },
        [traineesIds[1]]: { onSite: '5h', total: '5h' },
      },
      learningGoals: 'Apprendre',
      subProgramId,
      startDate: '20/03/2020',
      endDate: '21/04/2020',
      programName: 'NOM DU PROGRAMME',
      companyNamesById: { [companyId]: 'structure', [otherCompanyId]: 'other structure' },
      steps: [],
    });
    sinon.assert.calledWithExactly(
      getTotalDuration.getCall(0),
      [
        { startDate: '2020-03-20T09:00:00', endDate: '2020-03-20T11:00:00', trainees: [traineesIds[0]] },
        { startDate: '2020-04-12T09:00:00', endDate: '2020-04-12T11:30:00' },
        { startDate: '2020-04-21T09:00:00', endDate: '2020-04-21T11:30:00' },
      ],
      false
    );
    sinon.assert.calledWithExactly(
      getTotalDuration.getCall(1),
      [
        { startDate: '2020-04-12T09:00:00', endDate: '2020-04-12T11:30:00' },
        { startDate: '2020-04-21T09:00:00', endDate: '2020-04-21T11:30:00' },
      ],
      false
    );
  });
});

describe('generateCompletionCertificates', () => {
  let courseFindOne;
  let courseFind;
  let attendanceFind;
  let formatCourseForDocuments;
  let formatIdentity;
  let getTotalDuration;
  let createDocx;
  let generateZip;
  let createReadStream;
  let downloadFileById;
  let tmpDir;
  let getPdf;
  let getCompanyAtCourseRegistrationList;
  let completionCertificateFind;
  let getVAESupportConfigs;
  let findTrainingContract;
  const REAL_ELEARNING_DURATION_SUBPROGRAM_ID = new ObjectId();
  const PRI_SUBPROGRAM_IDS = new ObjectId();
  const COACHING_STEP_ID = new ObjectId();

  beforeEach(() => {
    courseFindOne = sinon.stub(Course, 'findOne');
    courseFind = sinon.stub(Course, 'find');
    attendanceFind = sinon.stub(Attendance, 'find');
    formatCourseForDocuments = sinon.stub(CourseHelper, 'formatCourseForDocuments');
    formatIdentity = sinon.stub(UtilsHelper, 'formatIdentity');
    getTotalDuration = sinon.stub(UtilsHelper, 'getTotalDuration');
    createDocx = sinon.stub(DocxHelper, 'createDocx');
    generateZip = sinon.stub(ZipHelper, 'generateZip');
    UtilsMock.mockCurrentDate('2020-01-20T07:00:00.000Z');
    createReadStream = sinon.stub(fs, 'createReadStream');
    downloadFileById = sinon.stub(Drive, 'downloadFileById');
    tmpDir = sinon.stub(os, 'tmpdir').returns('/path');
    getPdf = sinon.stub(CompletionCertificatePdf, 'getPdf');
    getCompanyAtCourseRegistrationList = sinon
      .stub(CourseHistoriesHelper, 'getCompanyAtCourseRegistrationList');
    completionCertificateFind = sinon.stub(CompletionCertificate, 'find');
    getVAESupportConfigs = sinon.stub(UtilsHelper, 'getVAESupportConfigs');
    findTrainingContract = sinon.stub(TrainingContract, 'find');
    process.env.REAL_ELEARNING_DURATION_SUBPROGRAM_IDS = REAL_ELEARNING_DURATION_SUBPROGRAM_ID;
    process.env.VAEI_SUBPROGRAM_IDS = REAL_ELEARNING_DURATION_SUBPROGRAM_ID;
    process.env.PRI_SUBPROGRAM_IDS = PRI_SUBPROGRAM_IDS;
    process.env.COACHING_STEP_IDS = COACHING_STEP_ID;
  });
  afterEach(() => {
    courseFindOne.restore();
    courseFind.restore();
    attendanceFind.restore();
    formatCourseForDocuments.restore();
    formatIdentity.restore();
    getTotalDuration.restore();
    createDocx.restore();
    generateZip.restore();
    UtilsMock.unmockCurrentDate();
    createReadStream.restore();
    downloadFileById.restore();
    tmpDir.restore();
    getPdf.restore();
    getCompanyAtCourseRegistrationList.restore();
    completionCertificateFind.restore();
    getVAESupportConfigs.restore();
    findTrainingContract.restore();
    process.env.REAL_ELEARNING_DURATION_SUBPROGRAM_IDS = '';
    process.env.VAEI_SUBPROGRAM_IDS = '';
    process.env.PRI_SUBPROGRAM_IDS = '';
    process.env.COACHING_STEP_IDS = '';
  });

  it(`should download custom completion certificates from webapp (word with eLearning and
      unsubscribed attendances)`, async () => {
    const companyId = new ObjectId();
    const otherCompanyId = new ObjectId();

    const credentials = {
      _id: new ObjectId(),
      role: { vendor: { name: 'vendor_admin' } },
      company: { _id: companyId },
    };
    const courseId = new ObjectId();
    const readable1 = new PassThrough();
    const readable2 = new PassThrough();
    const readable3 = new PassThrough();
    const traineesIds = [new ObjectId(), new ObjectId(), new ObjectId()];
    const subProgramIds = [new ObjectId(), new ObjectId()];
    const course = {
      _id: courseId,
      trainees: [
        { _id: traineesIds[0], identity: { lastname: 'trainee 1' } },
        { _id: traineesIds[1], identity: { lastname: 'trainee 2' } },
        { _id: traineesIds[2], identity: { lastname: 'trainee 3' } },
      ],
      misc: 'Bonjour je suis une formation',
      trainer: new ObjectId(),
      companies: [{ _id: companyId }, { _id: otherCompanyId }],
      subProgram: {
        _id: subProgramIds[0],
        program: {
          learningGoals: 'Apprendre',
          subPrograms: [subProgramIds[0], subProgramIds[1]],
        },
        steps: [
          {
            type: E_LEARNING,
            theoreticalDuration: 'PT7200S',
            activities: [
              { _id: new ObjectId(), activityHistories: [{ user: traineesIds[0] }, { user: traineesIds[1] }] },
              { _id: new ObjectId(), activityHistories: [{ user: traineesIds[0] }] },
            ],
          }],
      },
      slots: [
        { startDate: '2022-01-18T07:00:00.000Z', endDate: '2022-01-18T09:30:00.000Z' },
        { startDate: '2022-01-21T09:30:00.000Z', endDate: '2022-01-21T13:30:00.000Z' },
      ],
    };
    const attendances = [
      {
        trainee: traineesIds[0],
        courseSlot: { startDate: '2022-01-18T07:00:00.000Z', endDate: '2022-01-18T09:30:00.000Z' },
      },
      {
        trainee: traineesIds[0],
        courseSlot: { startDate: '2022-01-21T09:30:00.000Z', endDate: '2022-01-21T13:30:00.000Z' },
      },
      {
        trainee: traineesIds[1],
        courseSlot: { startDate: '2022-01-18T07:00:00.000Z', endDate: '2022-01-18T09:30:00.000Z' },
      },
      {
        company: otherCompanyId,
        trainee: traineesIds[2],
        courseSlot: { startDate: '2022-01-22T07:00:00.000Z', endDate: '2022-01-22T09:30:00.000Z' },
      },
    ];
    const coursesWithSameProgram = [{
      _id: new ObjectId(),
      format: BLENDED,
      subProgram: {
        _id: subProgramIds[1],
        program: {
          learningGoals: 'Apprendre',
          subPrograms: [subProgramIds[0], subProgramIds[1]],
        },
      },
      trainees: [],
      companies: [otherCompanyId],
      slots: [
        {
          startDate: '2022-01-22T07:00:00.000Z',
          endDate: '2022-01-22T09:30:00.000Z',
          attendances: [attendances[3]],
        },
      ],
    }];
    const query = { format: ALL_WORD, type: CUSTOM };

    attendanceFind.returns(
      SinonMongoose.stubChainedQueries(
        [attendances[0], attendances[1], attendances[2]],
        ['populate', 'setOptions', 'lean']
      )
    );
    courseFindOne.onCall(0).returns(SinonMongoose.stubChainedQueries(
      {
        trainees: traineesIds,
        misc: 'Bonjour je suis une formation',
        trainer: new ObjectId(),
        companies: { $in: [companyId, otherCompanyId] },
      },
      ['lean']
    ));
    courseFindOne.onCall(1).returns(SinonMongoose.stubChainedQueries(course));
    courseFind.returns(SinonMongoose.stubChainedQueries(coursesWithSameProgram));
    getCompanyAtCourseRegistrationList.returns([
      { trainee: traineesIds[0], company: companyId },
      { trainee: traineesIds[1], company: companyId },
      { trainee: traineesIds[2], company: otherCompanyId },
    ]);
    formatCourseForDocuments.returns({
      duration: {
        eLearning: '2h',
        [traineesIds[0]]: { onSite: '6h30', total: '8h30' },
        [traineesIds[1]]: { onSite: '6h30', total: '8h30' },
        [traineesIds[2]]: { onSite: '6h30', total: '8h30' },
      },
      learningGoals: 'Apprendre',
      programName: 'nom du programme',
      startDate: '2022-01-18T07:00:00.000Z',
      endDate: '2022-01-21T13:30:00.000Z',
      steps: [{
        type: E_LEARNING,
        theoreticalDuration: 'PT7200S',
        activities: [
          { _id: new ObjectId(), activityHistories: [{ user: traineesIds[0] }, { user: traineesIds[1] }] },
          { _id: new ObjectId(), activityHistories: [{ user: traineesIds[0] }] },
        ],
      }],
    });
    createDocx.onCall(0).returns('1.docx');
    createDocx.onCall(1).returns('2.docx');
    createDocx.onCall(2).returns('3.docx');
    formatIdentity.onCall(0).returns('trainee 1');
    formatIdentity.onCall(1).returns('trainee 2');
    formatIdentity.onCall(2).returns('trainee 3');
    getTotalDuration.onCall(0).returns('PT23400S');
    getTotalDuration.onCall(1).returns('PT9000S');
    getTotalDuration.onCall(2).returns('PT9000S');
    createReadStream.onCall(0).returns(readable1);
    createReadStream.onCall(1).returns(readable2);
    createReadStream.onCall(2).returns(readable3);

    await CourseHelper.generateCompletionCertificates(courseId, credentials, query);

    sinon.assert.calledOnceWithExactly(formatCourseForDocuments, course, query.type);
    sinon.assert.calledWithExactly(formatIdentity.getCall(0), { lastname: 'trainee 1' }, 'FL');
    sinon.assert.calledWithExactly(formatIdentity.getCall(1), { lastname: 'trainee 2' }, 'FL');
    sinon.assert.calledWithExactly(formatIdentity.getCall(2), { lastname: 'trainee 3' }, 'FL');
    sinon.assert.calledWithExactly(
      getTotalDuration.getCall(0),
      [attendances[0].courseSlot, attendances[1].courseSlot],
      false
    );
    sinon.assert.calledWithExactly(getTotalDuration.getCall(1), [attendances[2].courseSlot], false);
    sinon.assert.calledWithExactly(getTotalDuration.getCall(2), [attendances[3].courseSlot], false);
    sinon.assert.calledWithExactly(
      createDocx.getCall(0),
      '/path/certificate_template.docx',
      {
        duration: { onSite: '6h30', total: '8h30' },
        learningGoals: 'Apprendre',
        programName: 'nom du programme',
        startDate: '2022-01-18T07:00:00.000Z',
        endDate: '2022-01-21T13:30:00.000Z',
        trainee: { identity: 'trainee 1', attendanceDuration: '6h30', eLearningDuration: '2h', totalDuration: '8h30' },
        date: '20/01/2020',
      }
    );
    sinon.assert.calledWithExactly(
      createDocx.getCall(1),
      '/path/certificate_template.docx',
      {
        duration: { onSite: '6h30', total: '8h30' },
        learningGoals: 'Apprendre',
        programName: 'nom du programme',
        startDate: '2022-01-18T07:00:00.000Z',
        endDate: '2022-01-21T13:30:00.000Z',
        trainee: { identity: 'trainee 2', attendanceDuration: '2h30', eLearningDuration: '1h', totalDuration: '3h30' },
        date: '20/01/2020',
      }
    );
    sinon.assert.calledWithExactly(
      createDocx.getCall(2),
      '/path/certificate_template.docx',
      {
        duration: { onSite: '6h30', total: '8h30' },
        learningGoals: 'Apprendre',
        programName: 'nom du programme',
        startDate: '2022-01-18T07:00:00.000Z',
        endDate: '2022-01-21T13:30:00.000Z',
        trainee: { identity: 'trainee 3', attendanceDuration: '2h30', eLearningDuration: '0h', totalDuration: '2h30' },
        date: '20/01/2020',
      }
    );
    sinon.assert.calledOnceWithExactly(
      generateZip,
      'attestations_word.zip',
      [
        { name: 'Attestation - trainee 1.docx', file: readable1 },
        { name: 'Attestation - trainee 2.docx', file: readable2 },
        { name: 'Attestation - trainee 3.docx', file: readable3 },
      ]
    );
    sinon.assert.calledWithExactly(createReadStream.getCall(0), '1.docx');
    sinon.assert.calledWithExactly(createReadStream.getCall(1), '2.docx');
    sinon.assert.calledWithExactly(createReadStream.getCall(2), '3.docx');
    sinon.assert.calledOnceWithExactly(
      downloadFileById,
      {
        fileId: process.env.GOOGLE_DRIVE_TRAINING_CERTIFICATE_TEMPLATE_WITH_ELEARNING_ID,
        tmpFilePath: '/path/certificate_template.docx',
      }
    );
    SinonMongoose.calledWithExactly(
      courseFindOne,
      [{ query: 'findOne', args: [{ _id: courseId }, { trainees: 1 }] }, { query: 'lean' }],
      0
    );
    SinonMongoose.calledWithExactly(
      courseFindOne,
      [
        { query: 'findOne', args: [{ _id: courseId }] },
        {
          query: 'populate',
          args: [{
            path: 'slots',
            select: 'startDate endDate trainees trainers step',
            populate: { path: 'step', select: 'name durationCountedPerTrainer' },
          }],
        },
        { query: 'populate', args: [{ path: 'trainees', select: 'identity' }] },
        {
          query: 'populate',
          args: [{
            path: 'subProgram',
            select: 'program steps',
            populate: [
              { path: 'program', select: 'learningGoals subPrograms' },
              {
                path: 'steps',
                select: 'type theoreticalDuration name',
                populate: {
                  path: 'activities',
                  populate: { path: 'activityHistories', match: { user: { $in: traineesIds } } },
                },
              },
            ],
          }],
        },
        { query: 'populate', args: [{ path: 'companies', select: 'name' }] },
        { query: 'lean' },
      ],
      1
    );
    SinonMongoose.calledWithExactly(
      courseFind,
      [
        {
          query: 'find',
          args: [{
            _id: { $ne: courseId },
            format: BLENDED,
            subProgram: { $in: subProgramIds },
            companies: { $in: [companyId, otherCompanyId] },
          }],
        },
        {
          query: 'populate',
          args: [{
            path: 'slots',
            select: 'attendances startDate endDate step trainers',
            populate: [{
              path: 'attendances',
              match: {
                status: PRESENT,
                company: { $in: [companyId, otherCompanyId] },
                trainee: { $in: traineesIds },
              },
              options: { isVendorUser: true },
            }, { path: 'step', select: 'durationCountedPerTrainer' }],
          }],
        },
        { query: 'lean' },
      ]
    );
    SinonMongoose.calledOnceWithExactly(
      attendanceFind,
      [
        {
          query: 'find',
          args: [{ courseSlot: course.slots.map(s => s._id), company: { $in: course.companies }, status: PRESENT }],
        },
        {
          query: 'populate',
          args: [{
            path: 'courseSlot',
            select: 'startDate endDate trainers step',
            populate: { path: 'step', select: 'durationCountedPerTrainer' },
          }],
        },
        { query: 'setOptions', args: [{ isVendorUser: VENDOR_ROLES.includes(get(credentials, 'role.vendor.name')) }] },
        { query: 'lean' },
      ]);
    sinon.assert.calledOnceWithExactly(
      getCompanyAtCourseRegistrationList,
      { key: COURSE, value: course._id },
      {
        key: TRAINEE,
        value: [
          { _id: traineesIds[0], identity: { lastname: 'trainee 1' } },
          { _id: traineesIds[1], identity: { lastname: 'trainee 2' } },
          { _id: traineesIds[2], identity: { lastname: 'trainee 3' } },
        ],
      }
    );
    sinon.assert.notCalled(getPdf);
  });

  it('should download custom completion certificates from webapp (word without eLearning)', async () => {
    const companyId = new ObjectId();
    const otherCompanyId = new ObjectId();

    const credentials = {
      _id: new ObjectId(),
      role: { vendor: { name: 'vendor_admin' } },
      company: { _id: companyId },
    };
    const courseId = new ObjectId();
    const readable1 = new PassThrough();
    const readable2 = new PassThrough();
    const readable3 = new PassThrough();
    const traineesIds = [new ObjectId(), new ObjectId(), new ObjectId()];
    const subProgramIds = [new ObjectId(), new ObjectId()];
    const course = {
      _id: courseId,
      trainees: [
        { _id: traineesIds[0], identity: { lastname: 'trainee 1' } },
        { _id: traineesIds[1], identity: { lastname: 'trainee 2' } },
        { _id: traineesIds[2], identity: { lastname: 'trainee 3' } },
      ],
      misc: 'Bonjour je suis une formation',
      trainer: new ObjectId(),
      companies: [{ _id: companyId }, { _id: otherCompanyId }],
      subProgram: {
        _id: subProgramIds[0],
        program: { learningGoals: 'Apprendre', subPrograms: subProgramIds },
        steps: [],
      },
      slots: [
        { startDate: '2022-01-18T07:00:00.000Z', endDate: '2022-01-18T09:30:00.000Z' },
        { startDate: '2022-01-21T09:30:00.000Z', endDate: '2022-01-21T13:30:00.000Z' },
      ],
    };
    const attendances = [
      {
        trainee: traineesIds[0],
        courseSlot: { startDate: '2022-01-18T07:00:00.000Z', endDate: '2022-01-18T09:30:00.000Z' },
      },
      {
        trainee: traineesIds[0],
        courseSlot: { startDate: '2022-01-21T09:30:00.000Z', endDate: '2022-01-21T13:30:00.000Z' },
      },
      {
        trainee: traineesIds[1],
        courseSlot: { startDate: '2022-01-18T07:00:00.000Z', endDate: '2022-01-18T09:30:00.000Z' },
      },
    ];
    const query = { format: ALL_WORD, type: CUSTOM };

    attendanceFind.returns(SinonMongoose.stubChainedQueries(attendances, ['populate', 'setOptions', 'lean']));
    courseFindOne.onCall(0).returns(SinonMongoose.stubChainedQueries(
      {
        trainees: traineesIds,
        misc: 'Bonjour je suis une formation',
        trainer: new ObjectId(),
        companies: [companyId, otherCompanyId],
      },
      ['lean']
    ));
    courseFindOne.onCall(1).returns(SinonMongoose.stubChainedQueries(course));
    courseFind.returns(SinonMongoose.stubChainedQueries([]));
    getCompanyAtCourseRegistrationList.returns([
      { trainee: traineesIds[0], company: companyId },
      { trainee: traineesIds[1], company: companyId },
      { trainee: traineesIds[2], company: otherCompanyId },
    ]);
    formatCourseForDocuments.returns({
      duration: {
        eLearning: '0h',
        [traineesIds[0]]: { onSite: '6h30', total: '6h30' },
        [traineesIds[1]]: { onSite: '6h30', total: '6h30' },
        [traineesIds[2]]: { onSite: '6h30', total: '6h30' },
      },
      learningGoals: 'Apprendre',
      programName: 'nom du programme',
      startDate: '2022-01-18T07:00:00.000Z',
      endDate: '2022-01-21T13:30:00.000Z',
      steps: [],
    });
    createDocx.onCall(0).returns('1.docx');
    createDocx.onCall(1).returns('2.docx');
    createDocx.onCall(2).returns('3.docx');
    formatIdentity.onCall(0).returns('trainee 1');
    formatIdentity.onCall(1).returns('trainee 2');
    formatIdentity.onCall(2).returns('trainee 3');
    getTotalDuration.onCall(0).returns('PT23400S');
    getTotalDuration.onCall(1).returns('PT9000S');
    getTotalDuration.onCall(2).returns('PT0S');
    createReadStream.onCall(0).returns(readable1);
    createReadStream.onCall(1).returns(readable2);
    createReadStream.onCall(2).returns(readable3);

    await CourseHelper.generateCompletionCertificates(courseId, credentials, query);

    sinon.assert.calledOnceWithExactly(formatCourseForDocuments, course, query.type);
    sinon.assert.calledWithExactly(formatIdentity.getCall(0), { lastname: 'trainee 1' }, 'FL');
    sinon.assert.calledWithExactly(formatIdentity.getCall(1), { lastname: 'trainee 2' }, 'FL');
    sinon.assert.calledWithExactly(formatIdentity.getCall(2), { lastname: 'trainee 3' }, 'FL');
    sinon.assert.calledWithExactly(
      getTotalDuration.getCall(0),
      [attendances[0].courseSlot, attendances[1].courseSlot],
      false
    );
    sinon.assert.calledWithExactly(getTotalDuration.getCall(1), [attendances[2].courseSlot], false);
    sinon.assert.calledWithExactly(getTotalDuration.getCall(2), [], false);
    sinon.assert.calledWithExactly(
      createDocx.getCall(0),
      '/path/certificate_template.docx',
      {
        duration: { onSite: '6h30', total: '6h30' },
        learningGoals: 'Apprendre',
        programName: 'nom du programme',
        startDate: '2022-01-18T07:00:00.000Z',
        endDate: '2022-01-21T13:30:00.000Z',
        trainee: { identity: 'trainee 1', attendanceDuration: '6h30', eLearningDuration: '0h', totalDuration: '6h30' },
        date: '20/01/2020',
      }
    );
    sinon.assert.calledWithExactly(
      createDocx.getCall(1),
      '/path/certificate_template.docx',
      {
        duration: { onSite: '6h30', total: '6h30' },
        learningGoals: 'Apprendre',
        programName: 'nom du programme',
        startDate: '2022-01-18T07:00:00.000Z',
        endDate: '2022-01-21T13:30:00.000Z',
        trainee: { identity: 'trainee 2', attendanceDuration: '2h30', eLearningDuration: '0h', totalDuration: '2h30' },
        date: '20/01/2020',
      }
    );
    sinon.assert.calledWithExactly(
      createDocx.getCall(2),
      '/path/certificate_template.docx',
      {
        duration: { onSite: '6h30', total: '6h30' },
        learningGoals: 'Apprendre',
        programName: 'nom du programme',
        startDate: '2022-01-18T07:00:00.000Z',
        endDate: '2022-01-21T13:30:00.000Z',
        trainee: { identity: 'trainee 3', attendanceDuration: '0h', eLearningDuration: '0h', totalDuration: '0h' },
        date: '20/01/2020',
      }
    );
    sinon.assert.calledOnceWithExactly(
      generateZip,
      'attestations_word.zip',
      [
        { name: 'Attestation - trainee 1.docx', file: readable1 },
        { name: 'Attestation - trainee 2.docx', file: readable2 },
        { name: 'Attestation - trainee 3.docx', file: readable3 },
      ]
    );
    sinon.assert.calledWithExactly(createReadStream.getCall(0), '1.docx');
    sinon.assert.calledWithExactly(createReadStream.getCall(1), '2.docx');
    sinon.assert.calledWithExactly(createReadStream.getCall(2), '3.docx');
    sinon.assert.calledOnceWithExactly(
      downloadFileById,
      {
        fileId: process.env.GOOGLE_DRIVE_TRAINING_CERTIFICATE_TEMPLATE_ID,
        tmpFilePath: '/path/certificate_template.docx',
      }
    );
    SinonMongoose.calledWithExactly(
      courseFindOne,
      [{ query: 'findOne', args: [{ _id: courseId }, { trainees: 1 }] }, { query: 'lean' }],
      0
    );
    SinonMongoose.calledWithExactly(
      courseFindOne,
      [
        { query: 'findOne', args: [{ _id: courseId }] },
        {
          query: 'populate',
          args: [{
            path: 'slots',
            select: 'startDate endDate trainees trainers step',
            populate: { path: 'step', select: 'name durationCountedPerTrainer' },
          }],
        },
        { query: 'populate', args: [{ path: 'trainees', select: 'identity' }] },
        {
          query: 'populate',
          args: [{
            path: 'subProgram',
            select: 'program steps',
            populate: [
              { path: 'program', select: 'learningGoals subPrograms' },
              {
                path: 'steps',
                select: 'type theoreticalDuration name',
                populate: {
                  path: 'activities',
                  populate: { path: 'activityHistories', match: { user: { $in: traineesIds } } },
                },
              },
            ],
          }],
        },
        { query: 'populate', args: [{ path: 'companies', select: 'name' }] },
        { query: 'lean' },
      ],
      1
    );
    SinonMongoose.calledWithExactly(
      courseFind,
      [
        {
          query: 'find',
          args: [{
            _id: { $ne: courseId },
            format: BLENDED,
            subProgram: { $in: subProgramIds },
            companies: { $in: [companyId, otherCompanyId] },
          }],
        },
        {
          query: 'populate',
          args: [{
            path: 'slots',
            select: 'attendances startDate endDate step trainers',
            populate: [
              {
                path: 'attendances',
                match: {
                  status: PRESENT,
                  company: { $in: [companyId, otherCompanyId] },
                  trainee: { $in: traineesIds },
                },
                options: { isVendorUser: true },
              },
              { path: 'step', select: 'durationCountedPerTrainer' },
            ],
          }],
        },
        { query: 'lean' },
      ]
    );
    SinonMongoose.calledOnceWithExactly(
      attendanceFind,
      [
        {
          query: 'find',
          args: [{ courseSlot: course.slots.map(s => s._id), company: { $in: course.companies }, status: PRESENT }],
        },
        {
          query: 'populate',
          args: [{
            path: 'courseSlot',
            select: 'startDate endDate trainers step',
            populate: { path: 'step', select: 'durationCountedPerTrainer' },
          }],
        },
        { query: 'setOptions', args: [{ isVendorUser: VENDOR_ROLES.includes(get(credentials, 'role.vendor.name')) }] },
        { query: 'lean' },
      ]);
    sinon.assert.calledOnceWithExactly(
      getCompanyAtCourseRegistrationList,
      { key: COURSE, value: course._id },
      {
        key: TRAINEE,
        value: [
          { _id: traineesIds[0], identity: { lastname: 'trainee 1' } },
          { _id: traineesIds[1], identity: { lastname: 'trainee 2' } },
          { _id: traineesIds[2], identity: { lastname: 'trainee 3' } },
        ],
      }
    );
    sinon.assert.notCalled(getPdf);
  });

  it('should download official completion certificates from webapp (word with eLearning)', async () => {
    const companyId = new ObjectId();
    const otherCompanyId = new ObjectId();
    const companies = [{ _id: companyId, name: 'structure 1' }, { _id: otherCompanyId, name: 'structure 2' }];

    const credentials = {
      _id: new ObjectId(),
      role: { vendor: { name: 'vendor_admin' } },
      company: { _id: companyId },
    };
    const courseId = new ObjectId();
    const readable1 = new PassThrough();
    const readable2 = new PassThrough();
    const readable3 = new PassThrough();
    const traineesIds = [new ObjectId(), new ObjectId(), new ObjectId()];
    const subProgramIds = [new ObjectId(), new ObjectId()];
    const course = {
      _id: courseId,
      trainees: [
        { _id: traineesIds[0], identity: { lastname: 'trainee 1' } },
        { _id: traineesIds[1], identity: { lastname: 'trainee 2' } },
        { _id: traineesIds[2], identity: { lastname: 'trainee 3' } },
      ],
      misc: 'Bonjour je suis une formation',
      trainer: new ObjectId(),
      companies,
      subProgram: {
        _id: subProgramIds[0],
        program: { learningGoals: 'Objectifs', subPrograms: subProgramIds },
        steps: [
          {
            type: E_LEARNING,
            theoreticalDuration: 'PT7200S',
            activities: [
              { _id: new ObjectId(), activityHistories: [{ user: traineesIds[0] }, { user: traineesIds[1] }] },
              { _id: new ObjectId(), activityHistories: [{ user: traineesIds[0] }] },
            ],
          },
          {
            type: E_LEARNING,
            theoreticalDuration: 'PT3600S',
            activities: [
              { _id: new ObjectId(), activityHistories: [{ user: traineesIds[0] }, { user: traineesIds[1] }] },
              { _id: new ObjectId(), activityHistories: [{ user: traineesIds[0] }, { user: traineesIds[1] }] },
            ],
          },
        ],
      },
      slots: [
        { startDate: '2022-01-18T07:00:00.000Z', endDate: '2022-01-18T10:00:00.000Z' },
        { startDate: '2022-01-21T12:00:00.000Z', endDate: '2022-01-21T13:30:00.000Z' },
      ],
    };
    const attendances = [
      {
        trainee: traineesIds[0],
        courseSlot: { startDate: '2022-01-18T07:00:00.000Z', endDate: '2022-01-18T10:00:00.000Z' },
      },
      {
        trainee: traineesIds[0],
        courseSlot: { startDate: '2022-01-21T12:00:00.000Z', endDate: '2022-01-21T13:30:00.000Z' },
      },
      {
        trainee: traineesIds[1],
        courseSlot: { startDate: '2022-01-18T07:00:00.000Z', endDate: '2022-01-18T10:00:00.000Z' },
      },
    ];
    const query = { format: ALL_WORD, type: OFFICIAL };

    attendanceFind.returns(SinonMongoose.stubChainedQueries(attendances, ['populate', 'setOptions', 'lean']));
    courseFindOne.onCall(0).returns(SinonMongoose.stubChainedQueries(
      {
        trainees: traineesIds,
        misc: 'Bonjour je suis une formation',
        trainer: new ObjectId(),
        companies: companies.map(c => c._id),
      },
      ['lean']
    ));
    courseFindOne.onCall(1).returns(SinonMongoose.stubChainedQueries(course));
    courseFind.returns(SinonMongoose.stubChainedQueries([]));
    getCompanyAtCourseRegistrationList.returns([
      { trainee: traineesIds[0], company: companyId },
      { trainee: traineesIds[1], company: companyId },
      { trainee: traineesIds[2], company: otherCompanyId },
    ]);
    formatCourseForDocuments.returns({
      duration: {
        eLearning: '3h',
        [traineesIds[0]]: { onSite: '6h30', total: '9h30' },
        [traineesIds[1]]: { onSite: '6h30', total: '9h30' },
        [traineesIds[2]]: { onSite: '6h30', total: '9h30' },
      },
      learningGoals: 'Objectifs',
      programName: 'nom du programme',
      startDate: '2022-01-18T07:00:00.000Z',
      endDate: '2022-01-21T13:30:00.000Z',
      companyNamesById: { [companyId]: 'structure 1', [companyId]: 'structure 1', [otherCompanyId]: 'structure 2' },
      steps: course.subProgram.steps,
    });
    createDocx.onCall(0).returns('1.docx');
    createDocx.onCall(1).returns('2.docx');
    createDocx.onCall(2).returns('3.docx');
    formatIdentity.onCall(0).returns('trainee 1');
    formatIdentity.onCall(1).returns('trainee 2');
    formatIdentity.onCall(2).returns('trainee 3');
    getTotalDuration.onCall(0).returns('PT16200S');
    getTotalDuration.onCall(1).returns('PT10800S');
    getTotalDuration.onCall(2).returns('PT0S');
    createReadStream.onCall(0).returns(readable1);
    createReadStream.onCall(1).returns(readable2);
    createReadStream.onCall(2).returns(readable3);

    await CourseHelper.generateCompletionCertificates(courseId, credentials, query);

    sinon.assert.calledOnceWithExactly(formatCourseForDocuments, course, query.type);
    sinon.assert.calledWithExactly(formatIdentity.getCall(0), { lastname: 'trainee 1' }, 'FL');
    sinon.assert.calledWithExactly(formatIdentity.getCall(1), { lastname: 'trainee 2' }, 'FL');
    sinon.assert.calledWithExactly(formatIdentity.getCall(2), { lastname: 'trainee 3' }, 'FL');
    sinon.assert.calledWithExactly(
      getTotalDuration.getCall(0),
      [attendances[0].courseSlot, attendances[1].courseSlot],
      false
    );
    sinon.assert.calledWithExactly(getTotalDuration.getCall(1), [attendances[2].courseSlot], false);
    sinon.assert.calledWithExactly(getTotalDuration.getCall(2), [], false);
    sinon.assert.calledWithExactly(
      createDocx.getCall(0),
      '/path/certificate_template.docx',
      {
        duration: { onSite: '6h30', total: '9h30' },
        learningGoals: 'Objectifs',
        programName: 'nom du programme',
        startDate: '2022-01-18T07:00:00.000Z',
        endDate: '2022-01-21T13:30:00.000Z',
        trainee: {
          identity: 'trainee 1',
          attendanceDuration: '4h30',
          companyName: 'structure 1',
          eLearningDuration: '3h',
          totalDuration: '7h30',
        },
        date: '20/01/2020',
      }
    );
    sinon.assert.calledWithExactly(
      createDocx.getCall(1),
      '/path/certificate_template.docx',
      {
        duration: { onSite: '6h30', total: '9h30' },
        learningGoals: 'Objectifs',
        programName: 'nom du programme',
        startDate: '2022-01-18T07:00:00.000Z',
        endDate: '2022-01-21T13:30:00.000Z',
        trainee: {
          identity: 'trainee 2',
          attendanceDuration: '3h',
          companyName: 'structure 1',
          eLearningDuration: '2h',
          totalDuration: '5h',
        },
        date: '20/01/2020',
      }
    );
    sinon.assert.calledWithExactly(
      createDocx.getCall(2),
      '/path/certificate_template.docx',
      {
        duration: { onSite: '6h30', total: '9h30' },
        learningGoals: 'Objectifs',
        programName: 'nom du programme',
        startDate: '2022-01-18T07:00:00.000Z',
        endDate: '2022-01-21T13:30:00.000Z',
        trainee: {
          identity: 'trainee 3',
          attendanceDuration: '0h',
          companyName: 'structure 2',
          eLearningDuration: '0h',
          totalDuration: '0h',
        },
        date: '20/01/2020',
      }
    );
    sinon.assert.calledOnceWithExactly(
      generateZip,
      'certificats_word.zip',
      [
        { name: 'Certificat - trainee 1.docx', file: readable1 },
        { name: 'Certificat - trainee 2.docx', file: readable2 },
        { name: 'Certificat - trainee 3.docx', file: readable3 },
      ]
    );
    sinon.assert.calledWithExactly(createReadStream.getCall(0), '1.docx');
    sinon.assert.calledWithExactly(createReadStream.getCall(1), '2.docx');
    sinon.assert.calledWithExactly(createReadStream.getCall(2), '3.docx');
    sinon.assert.calledOnceWithExactly(
      downloadFileById,
      {
        fileId: process.env.GOOGLE_DRIVE_OFFICIAL_TRAINING_CERTIFICATE_TEMPLATE_WITH_ELEARNING_ID,
        tmpFilePath: '/path/certificate_template.docx',
      }
    );
    SinonMongoose.calledWithExactly(
      courseFindOne,
      [{ query: 'findOne', args: [{ _id: courseId }, { trainees: 1 }] }, { query: 'lean' }],
      0
    );
    SinonMongoose.calledWithExactly(
      courseFindOne,
      [
        { query: 'findOne', args: [{ _id: courseId }] },
        {
          query: 'populate',
          args: [{
            path: 'slots',
            select: 'startDate endDate trainees trainers step',
            populate: { path: 'step', select: 'name durationCountedPerTrainer' },
          }],
        },
        { query: 'populate', args: [{ path: 'trainees', select: 'identity' }] },
        {
          query: 'populate',
          args: [{
            path: 'subProgram',
            select: 'program steps',
            populate: [
              { path: 'program', select: 'learningGoals subPrograms' },
              {
                path: 'steps',
                select: 'type theoreticalDuration name',
                populate: {
                  path: 'activities',
                  populate: { path: 'activityHistories', match: { user: { $in: traineesIds } } },
                },
              },
            ],
          }],
        },
        { query: 'populate', args: [{ path: 'companies', select: 'name' }] },
        { query: 'lean' },
      ],
      1
    );
    SinonMongoose.calledWithExactly(
      courseFind,
      [
        {
          query: 'find',
          args: [{
            _id: { $ne: courseId },
            format: BLENDED,
            subProgram: { $in: subProgramIds },
            companies: { $in: [companyId, otherCompanyId] },
          }],
        },
        {
          query: 'populate',
          args: [{
            path: 'slots',
            select: 'attendances startDate endDate step trainers',
            populate: [{
              path: 'attendances',
              match: {
                status: PRESENT,
                company: { $in: [companyId, otherCompanyId] },
                trainee: { $in: traineesIds },
              },
              options: { isVendorUser: true },
            }, { path: 'step', select: 'durationCountedPerTrainer' }],
          }],
        },
        { query: 'lean' },
      ]
    );
    SinonMongoose.calledOnceWithExactly(
      attendanceFind,
      [
        {
          query: 'find',
          args: [{ courseSlot: course.slots.map(s => s._id), company: { $in: course.companies }, status: PRESENT }],
        },
        {
          query: 'populate',
          args: [{
            path: 'courseSlot',
            select: 'startDate endDate trainers step',
            populate: { path: 'step', select: 'durationCountedPerTrainer' },
          }],
        },
        { query: 'setOptions', args: [{ isVendorUser: VENDOR_ROLES.includes(get(credentials, 'role.vendor.name')) }] },
        { query: 'lean' },
      ]);
    sinon.assert.calledOnceWithExactly(
      getCompanyAtCourseRegistrationList,
      { key: COURSE, value: course._id },
      {
        key: TRAINEE,
        value: [
          { _id: traineesIds[0], identity: { lastname: 'trainee 1' } },
          { _id: traineesIds[1], identity: { lastname: 'trainee 2' } },
          { _id: traineesIds[2], identity: { lastname: 'trainee 3' } },
        ],
      }
    );
    sinon.assert.notCalled(getPdf);
  });

  it('should download official completion certificates from webapp (word without eLearning)', async () => {
    const companyId = new ObjectId();
    const otherCompanyId = new ObjectId();
    const companies = [{ _id: companyId, name: 'structure 1' }, { _id: otherCompanyId, name: 'structure 2' }];

    const credentials = {
      _id: new ObjectId(),
      role: { vendor: { name: 'vendor_admin' } },
      company: { _id: companyId },
    };
    const courseId = new ObjectId();
    const readable1 = new PassThrough();
    const readable2 = new PassThrough();
    const readable3 = new PassThrough();
    const traineesIds = [new ObjectId(), new ObjectId(), new ObjectId()];
    const subProgramIds = [new ObjectId(), new ObjectId()];
    const course = {
      _id: courseId,
      trainees: [
        { _id: traineesIds[0], identity: { lastname: 'trainee 1' } },
        { _id: traineesIds[1], identity: { lastname: 'trainee 2' } },
        { _id: traineesIds[2], identity: { lastname: 'trainee 3' } },
      ],
      misc: 'Bonjour je suis une formation',
      trainer: new ObjectId(),
      companies,
      subProgram: {
        _id: subProgramIds[0],
        program: { learningGoals: 'Objectifs', subPrograms: subProgramIds },
        steps: [],
      },
      slots: [
        { startDate: '2022-01-18T07:00:00.000Z', endDate: '2022-01-18T10:00:00.000Z' },
        { startDate: '2022-01-21T12:00:00.000Z', endDate: '2022-01-21T13:30:00.000Z' },
      ],
    };
    const attendances = [
      {
        trainee: traineesIds[0],
        courseSlot: { startDate: '2022-01-18T07:00:00.000Z', endDate: '2022-01-18T10:00:00.000Z' },
      },
      {
        trainee: traineesIds[0],
        courseSlot: { startDate: '2022-01-21T12:00:00.000Z', endDate: '2022-01-21T13:30:00.000Z' },
      },
      {
        trainee: traineesIds[1],
        courseSlot: { startDate: '2022-01-18T07:00:00.000Z', endDate: '2022-01-18T10:00:00.000Z' },
      },
    ];
    const query = { format: ALL_WORD, type: OFFICIAL };

    attendanceFind.returns(SinonMongoose.stubChainedQueries(attendances, ['populate', 'setOptions', 'lean']));
    courseFindOne.onCall(0).returns(SinonMongoose.stubChainedQueries(
      {
        trainees: traineesIds,
        misc: 'Bonjour je suis une formation',
        trainer: new ObjectId(),
        companies: companies.map(c => c._id),
      },
      ['lean']
    ));
    courseFindOne.onCall(1).returns(SinonMongoose.stubChainedQueries(course));
    courseFind.returns(SinonMongoose.stubChainedQueries([]));
    getCompanyAtCourseRegistrationList.returns([
      { trainee: traineesIds[0], company: companyId },
      { trainee: traineesIds[1], company: companyId },
      { trainee: traineesIds[2], company: otherCompanyId },
    ]);
    formatCourseForDocuments.returns({
      duration: {
        eLearning: '0h',
        [traineesIds[0]]: { onSite: '6h30', total: '6h30' },
        [traineesIds[1]]: { onSite: '6h30', total: '6h30' },
        [traineesIds[2]]: { onSite: '6h30', total: '6h30' },
      },
      learningGoals: 'Objectifs',
      programName: 'nom du programme',
      startDate: '2022-01-18T07:00:00.000Z',
      endDate: '2022-01-21T13:30:00.000Z',
      companyNamesById: { [companyId]: 'structure 1', [companyId]: 'structure 1', [otherCompanyId]: 'structure 2' },
      steps: [],
    });
    createDocx.onCall(0).returns('1.docx');
    createDocx.onCall(1).returns('2.docx');
    createDocx.onCall(2).returns('3.docx');
    formatIdentity.onCall(0).returns('trainee 1');
    formatIdentity.onCall(1).returns('trainee 2');
    formatIdentity.onCall(2).returns('trainee 3');
    getTotalDuration.onCall(0).returns('PT16200S');
    getTotalDuration.onCall(1).returns('PT10800S');
    getTotalDuration.onCall(2).returns('PT0S');
    createReadStream.onCall(0).returns(readable1);
    createReadStream.onCall(1).returns(readable2);
    createReadStream.onCall(2).returns(readable3);

    await CourseHelper.generateCompletionCertificates(courseId, credentials, query);

    sinon.assert.calledOnceWithExactly(formatCourseForDocuments, course, query.type);
    sinon.assert.calledWithExactly(formatIdentity.getCall(0), { lastname: 'trainee 1' }, 'FL');
    sinon.assert.calledWithExactly(formatIdentity.getCall(1), { lastname: 'trainee 2' }, 'FL');
    sinon.assert.calledWithExactly(formatIdentity.getCall(2), { lastname: 'trainee 3' }, 'FL');
    sinon.assert.calledWithExactly(
      getTotalDuration.getCall(0),
      [attendances[0].courseSlot, attendances[1].courseSlot],
      false
    );
    sinon.assert.calledWithExactly(getTotalDuration.getCall(1), [attendances[2].courseSlot], false);
    sinon.assert.calledWithExactly(getTotalDuration.getCall(2), [], false);
    sinon.assert.calledWithExactly(
      createDocx.getCall(0),
      '/path/certificate_template.docx',
      {
        duration: { onSite: '6h30', total: '6h30' },
        learningGoals: 'Objectifs',
        programName: 'nom du programme',
        startDate: '2022-01-18T07:00:00.000Z',
        endDate: '2022-01-21T13:30:00.000Z',
        trainee: {
          identity: 'trainee 1',
          attendanceDuration: '4h30',
          companyName: 'structure 1',
          eLearningDuration: '0h',
          totalDuration: '4h30',
        },
        date: '20/01/2020',
      }
    );
    sinon.assert.calledWithExactly(
      createDocx.getCall(1),
      '/path/certificate_template.docx',
      {
        duration: { onSite: '6h30', total: '6h30' },
        learningGoals: 'Objectifs',
        programName: 'nom du programme',
        startDate: '2022-01-18T07:00:00.000Z',
        endDate: '2022-01-21T13:30:00.000Z',
        trainee: {
          identity: 'trainee 2',
          attendanceDuration: '3h',
          companyName: 'structure 1',
          eLearningDuration: '0h',
          totalDuration: '3h',
        },
        date: '20/01/2020',
      }
    );
    sinon.assert.calledWithExactly(
      createDocx.getCall(2),
      '/path/certificate_template.docx',
      {
        duration: { onSite: '6h30', total: '6h30' },
        learningGoals: 'Objectifs',
        programName: 'nom du programme',
        startDate: '2022-01-18T07:00:00.000Z',
        endDate: '2022-01-21T13:30:00.000Z',
        trainee: {
          identity: 'trainee 3',
          attendanceDuration: '0h',
          companyName: 'structure 2',
          eLearningDuration: '0h',
          totalDuration: '0h',
        },
        date: '20/01/2020',
      }
    );
    sinon.assert.calledOnceWithExactly(
      generateZip,
      'certificats_word.zip',
      [
        { name: 'Certificat - trainee 1.docx', file: readable1 },
        { name: 'Certificat - trainee 2.docx', file: readable2 },
        { name: 'Certificat - trainee 3.docx', file: readable3 },
      ]
    );
    sinon.assert.calledWithExactly(createReadStream.getCall(0), '1.docx');
    sinon.assert.calledWithExactly(createReadStream.getCall(1), '2.docx');
    sinon.assert.calledWithExactly(createReadStream.getCall(2), '3.docx');
    sinon.assert.calledOnceWithExactly(
      downloadFileById,
      {
        fileId: process.env.GOOGLE_DRIVE_OFFICIAL_TRAINING_CERTIFICATE_TEMPLATE_ID,
        tmpFilePath: '/path/certificate_template.docx',
      }
    );
    SinonMongoose.calledWithExactly(
      courseFindOne,
      [{ query: 'findOne', args: [{ _id: courseId }, { trainees: 1 }] }, { query: 'lean' }],
      0
    );
    SinonMongoose.calledWithExactly(
      courseFindOne,
      [
        { query: 'findOne', args: [{ _id: courseId }] },
        {
          query: 'populate',
          args: [{
            path: 'slots',
            select: 'startDate endDate trainees trainers step',
            populate: { path: 'step', select: 'name durationCountedPerTrainer' },
          }],
        },
        { query: 'populate', args: [{ path: 'trainees', select: 'identity' }] },
        {
          query: 'populate',
          args: [{
            path: 'subProgram',
            select: 'program steps',
            populate: [
              { path: 'program', select: 'learningGoals subPrograms' },
              {
                path: 'steps',
                select: 'type theoreticalDuration name',
                populate: {
                  path: 'activities',
                  populate: { path: 'activityHistories', match: { user: { $in: traineesIds } } },
                },
              },
            ],
          }],
        },
        { query: 'populate', args: [{ path: 'companies', select: 'name' }] },
        { query: 'lean' },
      ],
      1
    );
    SinonMongoose.calledWithExactly(
      courseFind,
      [
        {
          query: 'find',
          args: [{
            _id: { $ne: courseId },
            format: BLENDED,
            subProgram: { $in: subProgramIds },
            companies: { $in: [companyId, otherCompanyId] },
          }],
        },
        {
          query: 'populate',
          args: [{
            path: 'slots',
            select: 'attendances startDate endDate step trainers',
            populate: [{
              path: 'attendances',
              match: {
                status: PRESENT,
                company: { $in: [companyId, otherCompanyId] },
                trainee: { $in: traineesIds },
              },
              options: { isVendorUser: true },
            }, { path: 'step', select: 'durationCountedPerTrainer' }],
          }],
        },
        { query: 'lean' },
      ]
    );
    SinonMongoose.calledOnceWithExactly(
      attendanceFind,
      [
        {
          query: 'find',
          args: [{ courseSlot: course.slots.map(s => s._id), company: { $in: course.companies }, status: PRESENT }],
        },
        {
          query: 'populate',
          args: [{
            path: 'courseSlot',
            select: 'startDate endDate trainers step',
            populate: { path: 'step', select: 'durationCountedPerTrainer' },
          }],
        },
        { query: 'setOptions', args: [{ isVendorUser: VENDOR_ROLES.includes(get(credentials, 'role.vendor.name')) }] },
        { query: 'lean' },
      ]);
    sinon.assert.calledOnceWithExactly(
      getCompanyAtCourseRegistrationList,
      { key: COURSE, value: course._id },
      {
        key: TRAINEE,
        value: [
          { _id: traineesIds[0], identity: { lastname: 'trainee 1' } },
          { _id: traineesIds[1], identity: { lastname: 'trainee 2' } },
          { _id: traineesIds[2], identity: { lastname: 'trainee 3' } },
        ],
      }
    );
    sinon.assert.notCalled(getPdf);
  });

  it('should download completion certificates from webapp (client)', async () => {
    const companyId = new ObjectId();
    const otherCompanyId = new ObjectId();
    const credentials = {
      _id: new ObjectId(),
      role: { client: 'admin', holding: 'holding_admin' },
      company: { _id: companyId },
      holding: { companies: [companyId, otherCompanyId] },
    };
    const courseId = new ObjectId();
    const traineesIds = [new ObjectId(), new ObjectId(), new ObjectId()];
    const subProgramIds = [new ObjectId(), new ObjectId()];
    const course = {
      _id: courseId,
      trainees: [
        { _id: traineesIds[0], identity: { lastname: 'trainee 1' } },
        { _id: traineesIds[1], identity: { lastname: 'trainee 2' } },
        { _id: traineesIds[2], identity: { lastname: 'trainee 3' } },
      ],
      misc: 'Bonjour je suis une formation',
      companies: [{ _id: companyId }, { _id: new ObjectId() }, { _id: otherCompanyId }],
      subProgram: {
        _id: subProgramIds[0],
        program: { learningGoals: 'Apprendre plein de trucs cool', subPrograms: subProgramIds },
        steps: [{
          type: E_LEARNING,
          theoreticalDuration: 'PT3600S',
          activities: [
            { _id: new ObjectId(), activityHistories: [{ user: traineesIds[0] }, { user: traineesIds[1] }] },
            { _id: new ObjectId(), activityHistories: [{ user: traineesIds[0] }] },
          ],
        }],
      },
      slots: [
        { startDate: '2022-01-18T07:00:00.000Z', endDate: '2022-01-18T10:00:00.000Z' },
        { startDate: '2022-01-21T12:00:00.000Z', endDate: '2022-01-21T13:30:00.000Z' },
      ],
    };
    const attendances = [
      {
        trainee: traineesIds[0],
        courseSlot: { startDate: '2022-01-18T07:00:00.000Z', endDate: '2022-01-18T10:00:00.000Z' },
      },
      {
        trainee: traineesIds[0],
        courseSlot: { startDate: '2022-01-21T12:00:00.000Z', endDate: '2022-01-21T13:30:00.000Z' },
      },
      {
        trainee: traineesIds[1],
        courseSlot: { startDate: '2022-01-18T07:00:00.000Z', endDate: '2022-01-18T10:00:00.000Z' },
      },
    ];
    const query = { format: ALL_PDF, type: CUSTOM, isClientInterface: true };

    attendanceFind.returns(SinonMongoose.stubChainedQueries(attendances, ['populate', 'setOptions', 'lean']));
    courseFindOne.onCall(0).returns(SinonMongoose.stubChainedQueries(
      {
        trainees: traineesIds,
        misc: 'Bonjour je suis une formation',
        trainer: new ObjectId(),
        companies: [companyId, new ObjectId(), otherCompanyId],
      },
      ['lean']
    ));
    courseFindOne.onCall(1).returns(SinonMongoose.stubChainedQueries(course));
    courseFind.returns(SinonMongoose.stubChainedQueries([]));
    formatCourseForDocuments.returns({
      duration: {
        eLearning: '1h',
        [traineesIds[0]]: { onSite: '6h30', total: '7h30' },
        [traineesIds[1]]: { onSite: '6h30', total: '7h30' },
        [traineesIds[2]]: { onSite: '6h30', total: '7h30' },
      },
      learningGoals: 'Apprendre plein de trucs cool',
      programName: 'unprogramme',
      startDate: '2022-01-18T07:00:00.000Z',
      endDate: '2022-01-21T13:30:00.000Z',
      steps: course.subProgram.steps,
    });
    getCompanyAtCourseRegistrationList.returns([
      { trainee: traineesIds[0], company: companyId },
      { trainee: traineesIds[1], company: otherCompanyId },
      { trainee: traineesIds[2], company: new ObjectId() },
    ]);
    formatIdentity.onCall(0).returns('trainee 1');
    formatIdentity.onCall(1).returns('trainee 2');
    getTotalDuration.onCall(0).returns('PT16200S');
    getTotalDuration.onCall(1).returns('PT10800S');
    getPdf.onCall(0).returns('pdf 1');
    getPdf.onCall(1).returns('pdf 2');

    await CourseHelper.generateCompletionCertificates(courseId, credentials, query);

    sinon.assert.calledOnceWithExactly(formatCourseForDocuments, course, query.type);
    sinon.assert.calledWithExactly(formatIdentity.getCall(0), { lastname: 'trainee 1' }, 'FL');
    sinon.assert.calledWithExactly(formatIdentity.getCall(1), { lastname: 'trainee 2' }, 'FL');
    sinon.assert.calledWithExactly(
      getTotalDuration.getCall(0),
      [attendances[0].courseSlot, attendances[1].courseSlot],
      false
    );
    sinon.assert.calledWithExactly(getTotalDuration.getCall(1), [attendances[2].courseSlot], false);
    sinon.assert.calledWithExactly(
      getPdf.getCall(0),
      {
        duration: {
          eLearning: '1h',
          [traineesIds[0]]: { onSite: '6h30', total: '7h30' },
          [traineesIds[1]]: { onSite: '6h30', total: '7h30' },
          [traineesIds[2]]: { onSite: '6h30', total: '7h30' },
        },
        learningGoals: 'Apprendre plein de trucs cool',
        programName: 'unprogramme',
        startDate: '2022-01-18T07:00:00.000Z',
        endDate: '2022-01-21T13:30:00.000Z',
        trainee: {
          _id: traineesIds[0],
          identity: 'trainee 1',
          attendanceDuration: '4h30',
          eLearningDuration: '1h',
          totalDuration: '5h30',
        },
        date: '20/01/2020',
      }
    );
    sinon.assert.calledWithExactly(
      getPdf.getCall(1),
      {
        duration: {
          eLearning: '1h',
          [traineesIds[0]]: { onSite: '6h30', total: '7h30' },
          [traineesIds[1]]: { onSite: '6h30', total: '7h30' },
          [traineesIds[2]]: { onSite: '6h30', total: '7h30' },
        },
        learningGoals: 'Apprendre plein de trucs cool',
        programName: 'unprogramme',
        startDate: '2022-01-18T07:00:00.000Z',
        endDate: '2022-01-21T13:30:00.000Z',
        trainee: {
          _id: traineesIds[1],
          identity: 'trainee 2',
          attendanceDuration: '3h',
          eLearningDuration: '0h30',
          totalDuration: '3h30',
        },
        date: '20/01/2020',
      }
    );
    sinon.assert.calledOnceWithExactly(
      generateZip,
      'attestations_pdf.zip',
      [{ name: 'Attestation - trainee 1.pdf', file: 'pdf 1' }, { name: 'Attestation - trainee 2.pdf', file: 'pdf 2' }]
    );
    SinonMongoose.calledWithExactly(
      courseFindOne,
      [{ query: 'findOne', args: [{ _id: courseId }, { trainees: 1 }] }, { query: 'lean' }],
      0
    );
    SinonMongoose.calledWithExactly(
      courseFindOne,
      [
        { query: 'findOne', args: [{ _id: courseId }] },
        {
          query: 'populate',
          args: [{
            path: 'slots',
            select: 'startDate endDate trainees trainers step',
            populate: { path: 'step', select: 'name durationCountedPerTrainer' },
          }],
        },
        { query: 'populate', args: [{ path: 'trainees', select: 'identity' }] },
        {
          query: 'populate',
          args: [{
            path: 'subProgram',
            select: 'program steps',
            populate: [
              { path: 'program', select: 'learningGoals subPrograms' },
              {
                path: 'steps',
                select: 'type theoreticalDuration name',
                populate: {
                  path: 'activities',
                  populate: { path: 'activityHistories', match: { user: { $in: traineesIds } } },
                },
              },
            ],
          }],
        },
        { query: 'populate', args: [{ path: 'companies', select: 'name' }] },
        { query: 'lean' },
      ],
      1
    );
    SinonMongoose.calledWithExactly(
      courseFind,
      [
        {
          query: 'find',
          args: [{
            _id: { $ne: courseId },
            format: BLENDED,
            subProgram: { $in: subProgramIds },
            companies: { $in: course.companies.map(c => c._id) },
          }],
        },
        {
          query: 'populate',
          args: [{
            path: 'slots',
            select: 'attendances startDate endDate step trainers',
            populate: [{
              path: 'attendances',
              match: {
                status: PRESENT,
                company: { $in: course.companies.map(c => c._id) },
                trainee: { $in: traineesIds },
              },
              options: { isVendorUser: false },
            }, { path: 'step', select: 'durationCountedPerTrainer' }],
          }],
        },
        { query: 'lean' },
      ]
    );
    SinonMongoose.calledOnceWithExactly(
      attendanceFind,
      [
        {
          query: 'find',
          args: [{ courseSlot: course.slots.map(s => s._id), company: { $in: course.companies }, status: PRESENT }],
        },
        {
          query: 'populate',
          args: [{
            path: 'courseSlot',
            select: 'startDate endDate trainers step',
            populate: { path: 'step', select: 'durationCountedPerTrainer' },
          }],
        },
        { query: 'setOptions', args: [{ isVendorUser: VENDOR_ROLES.includes(get(credentials, 'role.vendor.name')) }] },
        { query: 'lean' },
      ]);
    sinon.assert.calledOnceWithExactly(
      getCompanyAtCourseRegistrationList,
      { key: COURSE, value: courseId },
      { key: TRAINEE, value: course.trainees }
    );
    sinon.assert.notCalled(createDocx);
    sinon.assert.notCalled(downloadFileById);
    sinon.assert.notCalled(createReadStream);
  });

  it('should download completion certificates from mobile', async () => {
    const companyId = new ObjectId();

    const credentials = { _id: new ObjectId(), company: { _id: companyId } };
    const courseId = new ObjectId();
    const traineesIds = [credentials._id, new ObjectId()];
    const subProgramIds = [new ObjectId(), new ObjectId()];

    const course = {
      _id: courseId,
      trainees: [
        { _id: traineesIds[0], identity: { lastname: 'trainee 1' } },
        { _id: traineesIds[1], identity: { lastname: 'trainee 2' } },
      ],
      misc: 'Bonjour je suis une formation',
      companies: [{ _id: companyId }],
      subProgram: {
        _id: subProgramIds[0],
        program: { learningGoals: 'Apprendre', subPrograms: subProgramIds },
        steps: [{
          type: E_LEARNING,
          theoreticalDuration: 'PT7200S',
          activities: [
            { _id: new ObjectId(), activityHistories: [{ user: traineesIds[0] }, { user: traineesIds[1] }] },
            { _id: new ObjectId(), activityHistories: [{ user: traineesIds[0] }] },
          ],
        }],
      },
      slots: [
        { startDate: '2022-01-18T07:00:00.000Z', endDate: '2022-01-18T10:00:00.000Z' },
        { startDate: '2022-01-21T12:00:00.000Z', endDate: '2022-01-21T13:30:00.000Z' },
      ],
    };
    const attendances = [
      {
        trainee: traineesIds[0],
        courseSlot: { startDate: '2022-01-18T07:00:00.000Z', endDate: '2022-01-18T10:00:00.000Z' },
      },
      {
        trainee: traineesIds[0],
        courseSlot: { startDate: '2022-01-21T12:00:00.000Z', endDate: '2022-01-21T13:30:00.000Z' },
      },
      {
        trainee: traineesIds[1],
        courseSlot: { startDate: '2022-01-18T07:00:00.000Z', endDate: '2022-01-18T10:00:00.000Z' },
      },
    ];

    attendanceFind.returns(SinonMongoose.stubChainedQueries(attendances, ['populate', 'setOptions', 'lean']));
    courseFindOne.onCall(0).returns(SinonMongoose.stubChainedQueries(
      {
        trainees: traineesIds,
        misc: 'Bonjour je suis une formation',
        trainer: new ObjectId(),
        companies: [companyId],
      },
      ['lean']
    ));
    courseFindOne.onCall(1).returns(SinonMongoose.stubChainedQueries(course));
    formatCourseForDocuments.returns({
      duration: {
        eLearning: '2h',
        [traineesIds[0]]: { onSite: '6h30', total: '8h30' },
        [traineesIds[1]]: { onSite: '6h30', total: '8h30' },
      },
      learningGoals: 'Apprendre',
      programName: 'nom du programme',
      startDate: '2022-01-18T07:00:00.000Z',
      endDate: '2022-01-21T13:30:00.000Z',
      steps: course.subProgram.steps,
    });
    courseFind.returns(SinonMongoose.stubChainedQueries([]));
    formatIdentity.onCall(0).returns('trainee 1');
    getTotalDuration.onCall(0).returns('PT16200S');
    getPdf.returns('pdf');

    const params = { format: PDF, type: CUSTOM };
    const result = await CourseHelper.generateCompletionCertificates(courseId, credentials, params);

    expect(result).toEqual({ file: 'pdf', name: 'Attestation - trainee 1.pdf' });
    sinon.assert.calledOnceWithExactly(formatCourseForDocuments, course, CUSTOM);
    sinon.assert.calledOnceWithExactly(formatIdentity, { lastname: 'trainee 1' }, 'FL');
    sinon.assert.calledOnceWithExactly(getTotalDuration, [attendances[0].courseSlot, attendances[1].courseSlot], false);
    sinon.assert.calledOnceWithExactly(
      getPdf,
      {
        duration: {
          eLearning: '2h',
          [traineesIds[0]]: { onSite: '6h30', total: '8h30' },
          [traineesIds[1]]: { onSite: '6h30', total: '8h30' },
        },
        learningGoals: 'Apprendre',
        programName: 'nom du programme',
        startDate: '2022-01-18T07:00:00.000Z',
        endDate: '2022-01-21T13:30:00.000Z',
        trainee: {
          _id: traineesIds[0],
          identity: 'trainee 1',
          attendanceDuration: '4h30',
          eLearningDuration: '2h',
          totalDuration: '6h30',
        },
        date: '20/01/2020',
      }
    );
    SinonMongoose.calledWithExactly(
      courseFindOne,
      [{ query: 'findOne', args: [{ _id: courseId }, { trainees: 1 }] }, { query: 'lean' }],
      0
    );
    SinonMongoose.calledWithExactly(
      courseFindOne,
      [
        { query: 'findOne', args: [{ _id: courseId }] },
        {
          query: 'populate',
          args: [{
            path: 'slots',
            select: 'startDate endDate trainees trainers step',
            populate: { path: 'step', select: 'name durationCountedPerTrainer' },
          }],
        },
        { query: 'populate', args: [{ path: 'trainees', select: 'identity' }] },
        {
          query: 'populate',
          args: [{
            path: 'subProgram',
            select: 'program steps',
            populate: [
              { path: 'program', select: 'learningGoals subPrograms' },
              {
                path: 'steps',
                select: 'type theoreticalDuration name',
                populate: {
                  path: 'activities',
                  populate: { path: 'activityHistories', match: { user: { $in: traineesIds } } },
                },
              },
            ],
          }],
        },
        { query: 'populate', args: [{ path: 'companies', select: 'name' }] },
        { query: 'lean' },
      ],
      1
    );
    SinonMongoose.calledWithExactly(
      courseFind,
      [
        {
          query: 'find',
          args: [{
            _id: { $ne: courseId },
            format: BLENDED,
            subProgram: { $in: subProgramIds },
            companies: { $in: [companyId] },
          }],
        },
        {
          query: 'populate',
          args: [{
            path: 'slots',
            select: 'attendances startDate endDate step trainers',
            populate: [{
              path: 'attendances',
              match: {
                status: PRESENT,
                company: { $in: [companyId] },
                trainee: { $in: traineesIds },
              },
              options: { isVendorUser: false },
            }, { path: 'step', select: 'durationCountedPerTrainer' }],
          }],
        },
        { query: 'lean' },
      ]
    );
    SinonMongoose.calledOnceWithExactly(
      attendanceFind,
      [
        {
          query: 'find',
          args: [{ courseSlot: course.slots.map(s => s._id), company: { $in: course.companies }, status: PRESENT }],
        },
        {
          query: 'populate',
          args: [{
            path: 'courseSlot',
            select: 'startDate endDate trainers step',
            populate: { path: 'step', select: 'durationCountedPerTrainer' },
          }],
        },
        { query: 'setOptions', args: [{ isVendorUser: VENDOR_ROLES.includes(get(credentials, 'role.vendor.name')) }] },
        { query: 'lean' },
      ]);
    sinon.assert.notCalled(createDocx);
    sinon.assert.notCalled(createReadStream);
    sinon.assert.notCalled(generateZip);
    sinon.assert.notCalled(downloadFileById);
    sinon.assert.notCalled(getCompanyAtCourseRegistrationList);
  });

  it('should download official completion certificates with real elearning duration', async () => {
    const companyId = new ObjectId();
    const otherCompanyId = new ObjectId();
    const companies = [{ _id: companyId, name: 'structure 1' }, { _id: otherCompanyId, name: 'structure 2' }];

    const credentials = {
      _id: new ObjectId(),
      role: { vendor: { name: 'vendor_admin' } },
      company: { _id: companyId },
    };
    const courseId = new ObjectId();
    const readable1 = new PassThrough();
    const readable2 = new PassThrough();
    const readable3 = new PassThrough();
    const traineesIds = [new ObjectId(), new ObjectId(), new ObjectId()];
    const subProgramIds = [REAL_ELEARNING_DURATION_SUBPROGRAM_ID, new ObjectId()];
    const course = {
      _id: courseId,
      trainees: [
        { _id: traineesIds[0], identity: { lastname: 'trainee 1' } },
        { _id: traineesIds[1], identity: { lastname: 'trainee 2' } },
        { _id: traineesIds[2], identity: { lastname: 'trainee 3' } },
      ],
      misc: 'Bonjour je suis une formation',
      trainer: new ObjectId(),
      companies,
      subProgram: {
        _id: subProgramIds[0],
        program: { learningGoals: 'Objectifs', subPrograms: subProgramIds },
        steps: [
          {
            type: E_LEARNING,
            theoreticalDuration: 'PT7200S',
            activities: [
              {
                _id: new ObjectId(),
                activityHistories: [
                  { _id: new ObjectId(), user: traineesIds[0], duration: 'PT100S' },
                  { _id: new ObjectId(), user: traineesIds[1], duration: 'PT100S' },
                ],
              },
              {
                _id: new ObjectId(),
                activityHistories: [
                  { _id: new ObjectId(), user: traineesIds[0], duration: 'PT100S' },
                  { _id: new ObjectId(), user: traineesIds[0] },
                ],
              },
            ],
          },
          {
            type: E_LEARNING,
            theoreticalDuration: 'PT3600S',
            activities: [
              {
                _id: new ObjectId(),
                activityHistories: [
                  { _id: new ObjectId(), user: traineesIds[0], duration: 'PT100S' },
                  { _id: new ObjectId(), user: traineesIds[1], duration: 'PT100S' },
                ],
              },
              {
                _id: new ObjectId(),
                activityHistories: [
                  { user: traineesIds[0], duration: 'PT100S' },
                  { user: traineesIds[1], duration: 'PT100S' },
                ],
              },
            ],
          },
        ],
      },
      slots: [
        { startDate: '2022-01-18T07:00:00.000Z', endDate: '2022-01-18T10:00:00.000Z' },
        { startDate: '2022-01-21T12:00:00.000Z', endDate: '2022-01-21T13:30:00.000Z' },
      ],
    };
    const attendances = [
      {
        trainee: traineesIds[0],
        courseSlot: { startDate: '2022-01-18T07:00:00.000Z', endDate: '2022-01-18T10:00:00.000Z' },
      },
      {
        trainee: traineesIds[0],
        courseSlot: { startDate: '2022-01-21T12:00:00.000Z', endDate: '2022-01-21T13:30:00.000Z' },
      },
      {
        trainee: traineesIds[1],
        courseSlot: { startDate: '2022-01-18T07:00:00.000Z', endDate: '2022-01-18T10:00:00.000Z' },
      },
    ];
    const query = { format: ALL_WORD, type: OFFICIAL };

    attendanceFind.returns(SinonMongoose.stubChainedQueries(attendances, ['populate', 'setOptions', 'lean']));
    courseFindOne.onCall(0).returns(SinonMongoose.stubChainedQueries(
      {
        trainees: traineesIds,
        misc: 'Bonjour je suis une formation',
        trainer: new ObjectId(),
        companies: companies.map(c => c._id),
      },
      ['lean']
    ));
    courseFindOne.onCall(1).returns(SinonMongoose.stubChainedQueries(course));
    courseFind.returns(SinonMongoose.stubChainedQueries([]));
    getCompanyAtCourseRegistrationList.returns([
      { trainee: traineesIds[0], company: companyId },
      { trainee: traineesIds[1], company: companyId },
      { trainee: traineesIds[2], company: otherCompanyId },
    ]);
    formatCourseForDocuments.returns({
      duration: {
        eLearning: '3h',
        [traineesIds[0]]: { onSite: '6h30', total: '9h30' },
        [traineesIds[1]]: { onSite: '6h30', total: '9h30' },
        [traineesIds[2]]: { onSite: '6h30', total: '9h30' },
      },
      learningGoals: 'Objectifs',
      subProgramId: subProgramIds[0],
      programName: 'nom du programme',
      startDate: '2022-01-18T07:00:00.000Z',
      endDate: '2022-01-21T13:30:00.000Z',
      companyNamesById: { [companyId]: 'structure 1', [companyId]: 'structure 1', [otherCompanyId]: 'structure 2' },
      steps: course.subProgram.steps,
    });
    createDocx.onCall(0).returns('1.docx');
    createDocx.onCall(1).returns('2.docx');
    createDocx.onCall(2).returns('3.docx');
    formatIdentity.onCall(0).returns('trainee 1');
    formatIdentity.onCall(1).returns('trainee 2');
    formatIdentity.onCall(2).returns('trainee 3');
    getTotalDuration.onCall(0).returns('PT16200S');
    getTotalDuration.onCall(1).returns('PT10800S');
    getTotalDuration.onCall(2).returns('PT0S');
    createReadStream.onCall(0).returns(readable1);
    createReadStream.onCall(1).returns(readable2);
    createReadStream.onCall(2).returns(readable3);

    await CourseHelper.generateCompletionCertificates(courseId, credentials, query);

    sinon.assert.calledOnceWithExactly(formatCourseForDocuments, course, query.type);
    sinon.assert.calledWithExactly(formatIdentity.getCall(0), { lastname: 'trainee 1' }, 'FL');
    sinon.assert.calledWithExactly(formatIdentity.getCall(1), { lastname: 'trainee 2' }, 'FL');
    sinon.assert.calledWithExactly(formatIdentity.getCall(2), { lastname: 'trainee 3' }, 'FL');
    sinon.assert.calledWithExactly(
      getTotalDuration.getCall(0),
      [attendances[0].courseSlot, attendances[1].courseSlot],
      false
    );
    sinon.assert.calledWithExactly(getTotalDuration.getCall(1), [attendances[2].courseSlot], false);
    sinon.assert.calledWithExactly(getTotalDuration.getCall(2), [], false);
    sinon.assert.calledWithExactly(
      createDocx.getCall(0),
      '/path/certificate_template.docx',
      {
        duration: { onSite: '6h30', total: '9h30' },
        learningGoals: 'Objectifs',
        subProgramId: REAL_ELEARNING_DURATION_SUBPROGRAM_ID,
        programName: 'nom du programme',
        startDate: '2022-01-18T07:00:00.000Z',
        endDate: '2022-01-21T13:30:00.000Z',
        trainee: {
          identity: 'trainee 1',
          attendanceDuration: '4h30',
          companyName: 'structure 1',
          eLearningDuration: '0h06',
          totalDuration: '4h36',
        },
        date: '20/01/2020',
      }
    );
    sinon.assert.calledWithExactly(
      createDocx.getCall(1),
      '/path/certificate_template.docx',
      {
        duration: { onSite: '6h30', total: '9h30' },
        learningGoals: 'Objectifs',
        subProgramId: REAL_ELEARNING_DURATION_SUBPROGRAM_ID,
        programName: 'nom du programme',
        startDate: '2022-01-18T07:00:00.000Z',
        endDate: '2022-01-21T13:30:00.000Z',
        trainee: {
          identity: 'trainee 2',
          attendanceDuration: '3h',
          companyName: 'structure 1',
          eLearningDuration: '0h05',
          totalDuration: '3h05',
        },
        date: '20/01/2020',
      }
    );
    sinon.assert.calledWithExactly(
      createDocx.getCall(2),
      '/path/certificate_template.docx',
      {
        duration: { onSite: '6h30', total: '9h30' },
        learningGoals: 'Objectifs',
        subProgramId: REAL_ELEARNING_DURATION_SUBPROGRAM_ID,
        programName: 'nom du programme',
        startDate: '2022-01-18T07:00:00.000Z',
        endDate: '2022-01-21T13:30:00.000Z',
        trainee: {
          identity: 'trainee 3',
          attendanceDuration: '0h',
          companyName: 'structure 2',
          eLearningDuration: '0h',
          totalDuration: '0h',
        },
        date: '20/01/2020',
      }
    );
    sinon.assert.calledOnceWithExactly(
      generateZip,
      'certificats_word.zip',
      [
        { name: 'Certificat - trainee 1.docx', file: readable1 },
        { name: 'Certificat - trainee 2.docx', file: readable2 },
        { name: 'Certificat - trainee 3.docx', file: readable3 },
      ]
    );
    sinon.assert.calledWithExactly(createReadStream.getCall(0), '1.docx');
    sinon.assert.calledWithExactly(createReadStream.getCall(1), '2.docx');
    sinon.assert.calledWithExactly(createReadStream.getCall(2), '3.docx');
    sinon.assert.calledOnceWithExactly(
      downloadFileById,
      {
        fileId: process.env.GOOGLE_DRIVE_OFFICIAL_TRAINING_CERTIFICATE_TEMPLATE_WITH_ELEARNING_ID,
        tmpFilePath: '/path/certificate_template.docx',
      }
    );
    SinonMongoose.calledWithExactly(
      courseFindOne,
      [{ query: 'findOne', args: [{ _id: courseId }, { trainees: 1 }] }, { query: 'lean' }],
      0
    );
    SinonMongoose.calledWithExactly(
      courseFindOne,
      [
        { query: 'findOne', args: [{ _id: courseId }] },
        {
          query: 'populate',
          args: [{
            path: 'slots',
            select: 'startDate endDate trainees trainers step',
            populate: { path: 'step', select: 'name durationCountedPerTrainer' },
          }],
        },
        { query: 'populate', args: [{ path: 'trainees', select: 'identity' }] },
        {
          query: 'populate',
          args: [{
            path: 'subProgram',
            select: 'program steps',
            populate: [
              { path: 'program', select: 'learningGoals subPrograms' },
              {
                path: 'steps',
                select: 'type theoreticalDuration name',
                populate: {
                  path: 'activities',
                  populate: { path: 'activityHistories', match: { user: { $in: traineesIds } } },
                },
              },
            ],
          }],
        },
        { query: 'populate', args: [{ path: 'companies', select: 'name' }] },
        { query: 'lean' },
      ],
      1
    );
    SinonMongoose.calledWithExactly(
      courseFind,
      [
        {
          query: 'find',
          args: [{
            _id: { $ne: courseId },
            format: BLENDED,
            subProgram: { $in: subProgramIds },
            companies: { $in: [companyId, otherCompanyId] },
          }],
        },
        {
          query: 'populate',
          args: [{
            path: 'slots',
            select: 'attendances startDate endDate step trainers',
            populate: [{
              path: 'attendances',
              match: {
                status: PRESENT,
                company: { $in: [companyId, otherCompanyId] },
                trainee: { $in: traineesIds },
              },
              options: { isVendorUser: true },
            }, { path: 'step', select: 'durationCountedPerTrainer' }],
          }],
        },
        { query: 'lean' },
      ]
    );
    SinonMongoose.calledOnceWithExactly(
      attendanceFind,
      [
        {
          query: 'find',
          args: [{ courseSlot: course.slots.map(s => s._id), company: { $in: course.companies }, status: PRESENT }],
        },
        {
          query: 'populate',
          args: [{
            path: 'courseSlot',
            select: 'startDate endDate trainers step',
            populate: { path: 'step', select: 'durationCountedPerTrainer' },
          }],
        },
        { query: 'setOptions', args: [{ isVendorUser: VENDOR_ROLES.includes(get(credentials, 'role.vendor.name')) }] },
        { query: 'lean' },
      ]);
    sinon.assert.calledOnceWithExactly(
      getCompanyAtCourseRegistrationList,
      { key: COURSE, value: course._id },
      {
        key: TRAINEE,
        value: [
          { _id: traineesIds[0], identity: { lastname: 'trainee 1' } },
          { _id: traineesIds[1], identity: { lastname: 'trainee 2' } },
          { _id: traineesIds[2], identity: { lastname: 'trainee 3' } },
        ],
      }
    );
    sinon.assert.notCalled(getPdf);
  });

  it('should download global completion certificates (monthly mode course)', async () => {
    const companyId = new ObjectId();
    const credentials = { _id: new ObjectId(), role: { vendor: { name: VENDOR_ADMIN } }, company: { _id: companyId } };
    const courseId = new ObjectId();
    const traineesIds = [new ObjectId(), new ObjectId()];
    const stepIds = [COACHING_STEP_ID, new ObjectId()];
    const slotIds = [new ObjectId(), new ObjectId()];
    const coachingSlotTrainerIds = [new ObjectId(), new ObjectId()];
    const steps = [
      { _id: stepIds[0], name: 'Coaching individuel', type: ON_SITE, durationCountedPerTrainer: true },
      { _id: stepIds[1], name: 'Réunions tripartites', type: ON_SITE },
    ];
    const course = {
      _id: courseId,
      certificateGenerationMode: MONTHLY,
      isAbandoned: false,
      trainees: [
        { _id: traineesIds[0], identity: { lastname: 'trainee 1' } },
        { _id: traineesIds[1], identity: { lastname: 'trainee 2' } },
      ],
      companies: [{ _id: companyId, name: 'Structure 1' }],
      subProgram: {
        _id: REAL_ELEARNING_DURATION_SUBPROGRAM_ID,
        program: { learningGoals: 'Apprendre', subPrograms: [REAL_ELEARNING_DURATION_SUBPROGRAM_ID] },
        steps,
      },
      slots: [
        {
          _id: slotIds[0],
          startDate: '2019-10-15T07:00:00.000Z',
          endDate: '2019-10-15T10:00:00.000Z',
          trainers: coachingSlotTrainerIds,
          step: { _id: stepIds[0], name: 'Coaching individuel', durationCountedPerTrainer: true },
        },
        {
          _id: slotIds[1],
          startDate: '2019-11-20T12:00:00.000Z',
          endDate: '2019-11-20T13:30:00.000Z',
          step: { _id: stepIds[1], name: 'Réunions tripartites' },
        },
      ],
    };
    const attendances = [
      {
        trainee: traineesIds[0],
        courseSlot: {
          _id: slotIds[0],
          startDate: '2019-10-15T07:00:00.000Z',
          endDate: '2019-10-15T10:00:00.000Z',
          trainers: coachingSlotTrainerIds,
        },
      },
      {
        trainee: traineesIds[0],
        courseSlot: { _id: slotIds[1], startDate: '2019-11-20T12:00:00.000Z', endDate: '2019-11-20T13:30:00.000Z' },
      },
      {
        trainee: traineesIds[1],
        courseSlot: {
          _id: slotIds[0],
          startDate: '2019-10-15T07:00:00.000Z',
          endDate: '2019-10-15T10:00:00.000Z',
          trainers: coachingSlotTrainerIds,
        },
      },
    ];
    const query = { format: ALL_PDF, type: OFFICIAL };
    const courseData = {
      duration: {
        eLearning: '0h',
        [traineesIds[0]]: { onSite: '4h30', total: '4h30' },
        [traineesIds[1]]: { onSite: '3h', total: '3h' },
      },
      learningGoals: 'Apprendre',
      subProgramId: REAL_ELEARNING_DURATION_SUBPROGRAM_ID,
      programName: 'NOM DU PROGRAMME',
      startDate: '15/10/2019',
      endDate: '20/11/2019',
      companyNamesById: { [companyId]: 'Structure 1' },
      steps,
    };

    const completionCertificateWithRemainingMinutes = {
      course: courseId,
      trainee: traineesIds[0],
      vaeSupportRemainingMinutes: 10,
    };

    attendanceFind.returns(SinonMongoose.stubChainedQueries(attendances, ['populate', 'setOptions', 'lean']));
    courseFindOne.onCall(0).returns(SinonMongoose.stubChainedQueries({ trainees: traineesIds }, ['lean']));
    courseFindOne.onCall(1).returns(SinonMongoose.stubChainedQueries(course));
    courseFind.returns(SinonMongoose.stubChainedQueries([]));
    formatCourseForDocuments.returns(courseData);
    getCompanyAtCourseRegistrationList.returns([
      { trainee: traineesIds[0], company: companyId },
      { trainee: traineesIds[1], company: companyId },
    ]);
    formatIdentity.onCall(0).returns('trainee 1');
    formatIdentity.onCall(1).returns('trainee 2');
    getTotalDuration.onCall(0).returns('PT16200S');
    getTotalDuration.onCall(1).returns('PT10800S');
    getPdf.onCall(0).returns('pdf 1');
    getPdf.onCall(1).returns('pdf 2');
    getVAESupportConfigs
      .returns({ subProgramId: REAL_ELEARNING_DURATION_SUBPROGRAM_ID, offsetMonths: 2, vaeDurationMinutes: 120 });
    completionCertificateFind.onCall(0)
      .returns(SinonMongoose.stubChainedQueries([completionCertificateWithRemainingMinutes], ['setOptions', 'lean']));
    completionCertificateFind.onCall(1).returns(SinonMongoose.stubChainedQueries([], ['setOptions', 'lean']));
    findTrainingContract.returns(
      SinonMongoose.stubChainedQueries(
        [{ company: companyId, startDate: '2019-09-01T00:00:00.000Z' }],
        ['sort', 'setOptions', 'lean']
      )
    );

    await CourseHelper.generateCompletionCertificates(courseId, credentials, query);

    sinon.assert.calledOnceWithExactly(formatCourseForDocuments, course, OFFICIAL);
    sinon.assert.calledWithExactly(formatIdentity.getCall(0), { lastname: 'trainee 1' }, 'FL');
    sinon.assert.calledWithExactly(formatIdentity.getCall(1), { lastname: 'trainee 2' }, 'FL');
    sinon.assert.calledWithExactly(
      getTotalDuration.getCall(0),
      [attendances[0].courseSlot, attendances[1].courseSlot],
      false
    );
    sinon.assert.calledWithExactly(getTotalDuration.getCall(1), [attendances[2].courseSlot], false);
    sinon.assert.calledWithExactly(getVAESupportConfigs.getCall(0), REAL_ELEARNING_DURATION_SUBPROGRAM_ID);
    sinon.assert.calledWithExactly(getVAESupportConfigs.getCall(1), REAL_ELEARNING_DURATION_SUBPROGRAM_ID);
    SinonMongoose.calledWithExactly(
      completionCertificateFind,
      [
        {
          query: 'find',
          args: [
            { course: courseId, trainee: traineesIds[0], vaeSupportRemainingMinutes: { $exists: true } },
            { vaeSupportRemainingMinutes: 1 },
          ],
        },
        { query: 'setOptions', args: [{ isVendorUser: true, requestingOwnInfos: true }] },
        { query: 'lean' },
      ],
      0
    );
    SinonMongoose.calledWithExactly(
      completionCertificateFind,
      [
        {
          query: 'find',
          args: [
            { course: courseId, trainee: traineesIds[1], vaeSupportRemainingMinutes: { $exists: true } },
            { vaeSupportRemainingMinutes: 1 },
          ],
        },
        { query: 'setOptions', args: [{ isVendorUser: true, requestingOwnInfos: true }] },
        { query: 'lean' },
      ],
      1
    );
    SinonMongoose.calledOnceWithExactly(
      findTrainingContract,
      [
        { query: 'find', args: [{ course: courseId, startDate: { $exists: true } }, { company: 1, startDate: 1 }] },
        { query: 'sort', args: [{ startDate: 1 }] },
        { query: 'setOptions', args: [{ isVendorUser: true }] },
        { query: 'lean' },
      ]
    );
    sinon.assert.calledWithExactly(
      getPdf.getCall(0),
      {
        duration: courseData.duration,
        learningGoals: 'Apprendre',
        subProgramId: REAL_ELEARNING_DURATION_SUBPROGRAM_ID,
        programName: 'NOM DU PROGRAMME',
        startDate: '15/10/2019',
        endDate: '20/11/2019',
        isVAEISubProgram: true,
        isPRISubProgram: false,
        isAbandoned: false,
        trainee: {
          _id: traineesIds[0],
          identity: 'trainee 1',
          attendanceDuration: '2h40',
          companyName: 'Structure 1',
          eLearningDuration: '0h',
          totalDuration: '4h30',
        },
        date: '20/01/2020',
        monthlyGlobalCertificateData: {
          attendancesByStep: [
            { stepName: 'Coaching individuel', duration: '4h10' },
            { stepName: 'Réunions tripartites', duration: '1h30' },
          ],
          vaeSupportDuration: 110,
        },
        trainingContractStartDate: '01/09/2019',
      },
      OFFICIAL
    );
    sinon.assert.calledWithExactly(
      getPdf.getCall(1),
      {
        duration: courseData.duration,
        learningGoals: 'Apprendre',
        subProgramId: REAL_ELEARNING_DURATION_SUBPROGRAM_ID,
        programName: 'NOM DU PROGRAMME',
        startDate: '15/10/2019',
        endDate: '20/11/2019',
        isVAEISubProgram: true,
        isPRISubProgram: false,
        isAbandoned: false,
        trainee: {
          _id: traineesIds[1],
          identity: 'trainee 2',
          attendanceDuration: '1h',
          companyName: 'Structure 1',
          eLearningDuration: '0h',
          totalDuration: '3h',
        },
        date: '20/01/2020',
        monthlyGlobalCertificateData: {
          attendancesByStep: [
            { stepName: 'Coaching individuel', duration: '4h' },
          ],
          vaeSupportDuration: 120,
        },
        trainingContractStartDate: '01/09/2019',
      },
      OFFICIAL
    );
    sinon.assert.calledOnceWithExactly(
      generateZip,
      'certificats_pdf.zip',
      [{ name: 'Certificat - trainee 1.pdf', file: 'pdf 1' }, { name: 'Certificat - trainee 2.pdf', file: 'pdf 2' }]
    );
    SinonMongoose.calledWithExactly(
      courseFindOne,
      [{ query: 'findOne', args: [{ _id: courseId }, { trainees: 1 }] }, { query: 'lean' }],
      0
    );
    SinonMongoose.calledWithExactly(
      courseFindOne,
      [
        { query: 'findOne', args: [{ _id: courseId }] },
        {
          query: 'populate',
          args: [{
            path: 'slots',
            select: 'startDate endDate trainees trainers step',
            populate: { path: 'step', select: 'name durationCountedPerTrainer' },
          }],
        },
        { query: 'populate', args: [{ path: 'trainees', select: 'identity' }] },
        {
          query: 'populate',
          args: [{
            path: 'subProgram',
            select: 'program steps',
            populate: [
              { path: 'program', select: 'learningGoals subPrograms' },
              {
                path: 'steps',
                select: 'type theoreticalDuration name',
                populate: {
                  path: 'activities',
                  populate: { path: 'activityHistories', match: { user: { $in: traineesIds } } },
                },
              },
            ],
          }],
        },
        { query: 'populate', args: [{ path: 'companies', select: 'name' }] },
        { query: 'lean' },
      ],
      1
    );
    SinonMongoose.calledWithExactly(
      courseFind,
      [
        {
          query: 'find',
          args: [{
            _id: { $ne: courseId },
            format: BLENDED,
            subProgram: { $in: [REAL_ELEARNING_DURATION_SUBPROGRAM_ID] },
            companies: { $in: [companyId] },
          }],
        },
        {
          query: 'populate',
          args: [{
            path: 'slots',
            select: 'attendances startDate endDate step trainers',
            populate: [{
              path: 'attendances',
              match: {
                status: PRESENT,
                company: { $in: [companyId] },
                trainee: { $in: traineesIds },
              },
              options: { isVendorUser: true },
            }, { path: 'step', select: 'durationCountedPerTrainer' }],
          }],
        },
        { query: 'lean' },
      ]
    );
    SinonMongoose.calledOnceWithExactly(
      attendanceFind,
      [
        {
          query: 'find',
          args: [{ courseSlot: course.slots.map(s => s._id), company: { $in: course.companies }, status: PRESENT }],
        },
        {
          query: 'populate',
          args: [{
            path: 'courseSlot',
            select: 'startDate endDate trainers step',
            populate: { path: 'step', select: 'durationCountedPerTrainer' },
          }],
        },
        { query: 'setOptions', args: [{ isVendorUser: true }] },
        { query: 'lean' },
      ]
    );
    sinon.assert.calledOnceWithExactly(
      getCompanyAtCourseRegistrationList,
      { key: COURSE, value: course._id },
      { key: TRAINEE, value: course.trainees }
    );
    sinon.assert.notCalled(createDocx);
    sinon.assert.notCalled(downloadFileById);
  });
});

describe('addAccessRule', () => {
  let updateOne;
  let userCompanyFind;
  let sendNewElearningCourseNotification;

  beforeEach(() => {
    updateOne = sinon.stub(Course, 'updateOne');
    userCompanyFind = sinon.stub(UserCompany, 'find');
    sendNewElearningCourseNotification = sinon.stub(NotificationHelper, 'sendNewElearningCourseNotification');
  });
  afterEach(() => {
    updateOne.restore();
    userCompanyFind.restore();
    sendNewElearningCourseNotification.restore();
  });

  it('should add access rule to course', async () => {
    const courseId = new ObjectId();
    const userIds = [new ObjectId(), new ObjectId()];
    const payload = { companies: [new ObjectId(), new ObjectId()] };
    const userCompanies = [
      { user: userIds[0], company: payload.companies[0] },
      { user: userIds[1], company: payload.companies[1] },
    ];
    userCompanyFind.returns(SinonMongoose.stubChainedQueries(userCompanies, ['lean']));
    await CourseHelper.addAccessRule(courseId, payload);

    sinon.assert.calledOnceWithExactly(updateOne, { _id: courseId }, { $addToSet: { accessRules: payload.companies } });
    SinonMongoose.calledOnceWithExactly(
      userCompanyFind,
      [
        {
          query: 'find',
          args: [
            {
              company: { $in: payload.companies },
              $or: [{ endDate: { $gt: CompaniDate().endOf(DAY).toISO() } }, { endDate: { $exists: false } }],
            },
            { user: 1 }],
        },
        { query: 'lean' },
      ]
    );
    sinon.assert.calledOnceWithExactly(
      sendNewElearningCourseNotification,
      courseId,
      { _id: { $in: userIds }, formationExpoTokenList: { $exists: true, $not: { $size: 0 } } }
    );
  });
});

describe('deleteAccessRule', () => {
  let updateOne;
  beforeEach(() => {
    updateOne = sinon.stub(Course, 'updateOne');
  });
  afterEach(() => {
    updateOne.restore();
  });

  it('should add access rule to course', async () => {
    const courseId = new ObjectId();
    const accessRuleId = new ObjectId();

    await CourseHelper.deleteAccessRule(courseId, accessRuleId);

    sinon.assert.calledOnceWithExactly(updateOne, { _id: courseId }, { $pull: { accessRules: accessRuleId } });
  });
});

describe('formatHoursForConvocation', () => {
  it('should format hours for convocation for 1 slot', () => {
    const slots = [{ startDate: '2020-10-12T12:30:00', endDate: '2020-10-12T14:30:00' }];

    const result = CourseHelper.formatHoursForConvocation(slots);

    expect(result).toEqual('12h30 - 14h30');
  });

  it('should format hours for convocation for 2 slots', () => {
    const slots = [
      { startDate: '2020-10-12T12:30:00', endDate: '2020-10-12T14:30:00' },
      { startDate: '2020-10-12T15:30:00', endDate: '2020-10-12T17:30:00' },
    ];

    const result = CourseHelper.formatHoursForConvocation(slots);

    expect(result).toEqual('12h30 - 14h30 / 15h30 - 17h30');
  });
});

describe('formatCourseForConvocationPdf', () => {
  let formatIdentity;
  let formatHoursForConvocation;
  let groupSlotsByDate;
  beforeEach(() => {
    formatIdentity = sinon.stub(UtilsHelper, 'formatIdentity');
    formatHoursForConvocation = sinon.stub(CourseHelper, 'formatHoursForConvocation');
    groupSlotsByDate = sinon.stub(CourseHelper, 'groupSlotsByDate');
  });
  afterEach(() => {
    formatIdentity.restore();
    formatHoursForConvocation.restore();
    groupSlotsByDate.restore();
  });

  it('should return formatted course', async () => {
    const courseId = new ObjectId();
    const course = {
      _id: courseId,
      subProgram: { program: { name: 'Comment attraper des Pokemons' } },
      trainers: [
        { identity: { firstname: 'Ash', lastname: 'Ketchum' } },
        { identity: { firstname: 'Toto', lastname: 'Tata' } },
      ],
      contact: {
        identity: { firstname: 'Pika', lastname: 'CHU' },
        contact: { countryCode: '+33', phone: '0123456789' },
        local: { email: 'pikachu@coucou.fr' },
      },
      slots: [
        {
          startDate: '2020-10-12T12:30:00',
          endDate: '2020-10-12T13:30:00',
          address: { fullAddress: '3 rue T' },
        },
        {
          startDate: '2020-10-14T17:30:00',
          endDate: '2020-10-14T19:30:00',
          meetingLink: 'http://eelslap.com/',
        },
      ],
    };

    formatIdentity.onCall(0).returns('Pika CHU');
    formatIdentity.onCall(1).returns('Ash KETCHUM');
    formatIdentity.onCall(2).returns('Toto TATA');
    formatHoursForConvocation.onCall(0).returns('13:30 - 14:30');
    formatHoursForConvocation.onCall(1).returns('18:30 - 20:30');
    groupSlotsByDate.returns([
      [{
        startDate: '2020-10-12T12:30:00',
        endDate: '2020-10-12T13:30:00',
        address: { fullAddress: '3 rue T' },
      }],
      [{
        startDate: '2020-10-14T17:30:00',
        endDate: '2020-10-14T19:30:00',
        meetingLink: 'http://eelslap.com/',
      }],
    ]);

    const result = await CourseHelper.formatCourseForConvocationPdf(course);

    expect(result).toEqual({
      _id: courseId,
      subProgram: { program: { name: 'Comment attraper des Pokemons' } },
      trainers: [
        { identity: { firstname: 'Ash', lastname: 'Ketchum' }, formattedIdentity: 'Ash KETCHUM' },
        { identity: { firstname: 'Toto', lastname: 'Tata' }, formattedIdentity: 'Toto TATA' },
      ],
      contact: { formattedIdentity: 'Pika CHU', formattedPhone: '+33 1 23 45 67 89', email: 'pikachu@coucou.fr' },
      slots: [
        { date: '12/10/2020', hours: '13:30 - 14:30', address: '3 rue T' },
        { date: '14/10/2020', hours: '18:30 - 20:30', meetingLink: 'http://eelslap.com/' },
      ],
    });

    sinon.assert.calledOnceWithExactly(
      groupSlotsByDate,
      [{
        startDate: '2020-10-12T12:30:00',
        endDate: '2020-10-12T13:30:00',
        address: { fullAddress: '3 rue T' },
      },
      {
        startDate: '2020-10-14T17:30:00',
        endDate: '2020-10-14T19:30:00',
        meetingLink: 'http://eelslap.com/',
      }]
    );
    sinon.assert.calledWithExactly(formatIdentity.getCall(0), { firstname: 'Pika', lastname: 'CHU' }, 'FL');
    sinon.assert.calledWithExactly(formatIdentity.getCall(1), { firstname: 'Ash', lastname: 'Ketchum' }, 'FL');
    sinon.assert.calledWithExactly(formatIdentity.getCall(2), { firstname: 'Toto', lastname: 'Tata' }, 'FL');
    sinon.assert.calledWithExactly(
      formatHoursForConvocation.getCall(0),
      [{ startDate: '2020-10-12T12:30:00', endDate: '2020-10-12T13:30:00', address: { fullAddress: '3 rue T' } }]
    );
    sinon.assert.calledWithExactly(
      formatHoursForConvocation.getCall(1),
      [{ startDate: '2020-10-14T17:30:00', endDate: '2020-10-14T19:30:00', meetingLink: 'http://eelslap.com/' }]
    );
  });
});

describe('generateConvocationPdf', () => {
  let formatCourseForConvocationPdf;
  let courseFindOne;
  let getPdf;
  beforeEach(() => {
    formatCourseForConvocationPdf = sinon.stub(CourseHelper, 'formatCourseForConvocationPdf');
    courseFindOne = sinon.stub(Course, 'findOne');
    getPdf = sinon.stub(CourseConvocation, 'getPdf');
  });
  afterEach(() => {
    formatCourseForConvocationPdf.restore();
    courseFindOne.restore();
    getPdf.restore();
  });

  it('should return pdf', async () => {
    const courseId = new ObjectId();

    courseFindOne.returns(SinonMongoose.stubChainedQueries(
      {
        _id: courseId,
        tradeName: 'Comment attraper des Pokemons',
        trainers: [
          { identity: { firstname: 'Ash', lastname: 'Ketchum' }, biography: 'Bio' },
          { identity: { firstname: 'Toto', lastname: 'Tata' } },
        ],
        contact: { countryCode: '+33', phone: '0123456789' },
        slots: [{
          startDate: '2020-10-12T12:30:00.000+01:00',
          endDate: '2020-10-12T13:30:00.000+01:00',
          address: { fullAddress: '37 rue de Ponthieu 75005 Paris' },
        }],
      }
    ));

    formatCourseForConvocationPdf.returns({
      _id: courseId,
      tradeName: 'Comment attraper des Pokemons',
      trainers: [
        { identity: { firstname: 'Ash', lastname: 'Ketchum' }, formattedIdentity: 'Ash KETCHUM', biography: 'Bio' },
        { identity: { firstname: 'Toto', lastname: 'Tata' }, formattedIdentity: 'Toto TATA' },
      ],
      contact: { formattedPhone: '+33 1 23 45 67 89' },
      slots: [{
        startDay: '12 oct. 2020',
        hours: '13:30 - 14:30',
        address: { fullAddress: '37 rue de Ponthieu 75005 Paris' },
        length: 1,
        position: 1,
      }],
    });

    getPdf.returns('pdf');

    const result = await CourseHelper.generateConvocationPdf(courseId);

    expect(result).toEqual({ pdf: 'pdf', courseName: 'Comment-attraper-des-Pokemons' });
    SinonMongoose.calledOnceWithExactly(courseFindOne, [
      { query: 'findOne', args: [{ _id: courseId }, { misc: 1, tradeName: 1 }] },
      {
        query: 'populate',
        args: [{
          path: 'subProgram',
          select: 'program',
          populate: { path: 'program', select: 'description' },
        }],
      },
      { query: 'populate', args: [{ path: 'slots', select: 'startDate endDate address meetingLink' }] },
      { query: 'populate', args: [{ path: 'slotsToPlan', select: '_id' }] },
      {
        query: 'populate',
        args: [{ path: 'contact', select: 'identity.firstname identity.lastname contact local.email' }],
      },
      { query: 'populate', args: [{ path: 'trainers', select: 'identity.firstname identity.lastname biography' }] },
      { query: 'lean' },
    ]);
    sinon.assert.calledOnceWithExactly(
      formatCourseForConvocationPdf,
      {
        _id: courseId,
        tradeName: 'Comment attraper des Pokemons',
        trainers: [
          { identity: { firstname: 'Ash', lastname: 'Ketchum' }, biography: 'Bio' },
          { identity: { firstname: 'Toto', lastname: 'Tata' } },
        ],
        contact: { countryCode: '+33', phone: '0123456789' },
        slots: [{
          startDate: '2020-10-12T12:30:00.000+01:00',
          endDate: '2020-10-12T13:30:00.000+01:00',
          address: { fullAddress: '37 rue de Ponthieu 75005 Paris' },
        }],
      }
    );
    sinon.assert.calledOnceWithExactly(
      getPdf,
      {
        _id: courseId,
        tradeName: 'Comment attraper des Pokemons',
        trainers: [
          { identity: { firstname: 'Ash', lastname: 'Ketchum' }, formattedIdentity: 'Ash KETCHUM', biography: 'Bio' },
          { identity: { firstname: 'Toto', lastname: 'Tata' }, formattedIdentity: 'Toto TATA' },
        ],
        contact: { formattedPhone: '+33 1 23 45 67 89' },
        slots: [{
          startDay: '12 oct. 2020',
          hours: '13:30 - 14:30',
          address: { fullAddress: '37 rue de Ponthieu 75005 Paris' },
          length: 1,
          position: 1,
        }],
      }
    );
  });
});

describe('getQuestionnaires', () => {
  let findQuestionnaire;
  beforeEach(() => {
    findQuestionnaire = sinon.stub(Questionnaire, 'find');
  });
  afterEach(() => {
    findQuestionnaire.restore();
  });

  it('should return questionnaires with answers', async () => {
    const credentials = { role: { vendor: { name: TRAINER } } };
    const courseId = new ObjectId();
    const questionnaires = [
      { name: 'test', type: EXPECTATIONS, historiesCount: 1 },
      { name: 'test2', type: EXPECTATIONS, historiesCount: 0 },
      {
        name: 'auto-eval',
        type: SELF_POSITIONNING,
        historiesCount: 1,
        histories: [{ timeline: END_COURSE, isValidated: true }],
      },
    ];

    findQuestionnaire.returns(SinonMongoose.stubChainedQueries(questionnaires, ['select', 'populate', 'lean']));

    const result = await CourseHelper.getQuestionnaires(courseId, credentials);

    expect(result).toMatchObject([questionnaires[0], questionnaires[2]]);
    SinonMongoose.calledOnceWithExactly(
      findQuestionnaire,
      [
        { query: 'find', args: [{ status: { $ne: DRAFT } }] },
        { query: 'select', args: ['type name'] },
        {
          query: 'populate',
          args: [{
            path: 'historiesCount',
            match: { course: courseId, questionnaireAnswersList: { $ne: [] } },
            options: { isVendorUser: true },
          }],
        },
        {
          query: 'populate',
          args: [{
            path: 'histories',
            select: 'timeline isValidated',
            match: { course: courseId, questionnaireAnswersList: { $ne: [] }, timeline: END_COURSE },
            options: { isVendorUser: true },
          }],
        },
        { query: 'lean' },
      ]
    );
  });
});

describe('addCourseCompany', () => {
  let courseUpdateOne;
  let createHistoryOnCompanyAddition;
  beforeEach(() => {
    courseUpdateOne = sinon.stub(Course, 'updateOne');
    createHistoryOnCompanyAddition = sinon.stub(CourseHistoriesHelper, 'createHistoryOnCompanyAddition');
  });
  afterEach(() => {
    courseUpdateOne.restore();
    createHistoryOnCompanyAddition.restore();
  });

  it('should add a course company using existing company', async () => {
    const companyId = new ObjectId();
    const course = { _id: new ObjectId(), misc: 'Test', companies: [new ObjectId()] };
    const payload = { company: companyId };
    const credentials = { _id: new ObjectId() };

    await CourseHelper.addCourseCompany(course._id, payload, credentials);

    sinon.assert.calledOnceWithExactly(courseUpdateOne, { _id: course._id }, { $addToSet: { companies: companyId } });
    sinon.assert.calledOnceWithExactly(
      createHistoryOnCompanyAddition,
      { course: course._id, company: companyId },
      credentials._id
    );
  });
});

describe('removeCourseCompany', () => {
  let courseUpdateOne;
  let findOneTrainingContract;
  let createHistoryOnCompanyDeletion;
  let deleteTrainingContract;

  beforeEach(() => {
    courseUpdateOne = sinon.stub(Course, 'updateOne');
    findOneTrainingContract = sinon.stub(TrainingContract, 'findOne');
    createHistoryOnCompanyDeletion = sinon.stub(CourseHistoriesHelper, 'createHistoryOnCompanyDeletion');
    deleteTrainingContract = sinon.stub(TrainingContractsHelper, 'delete');
  });

  afterEach(() => {
    courseUpdateOne.restore();
    findOneTrainingContract.restore();
    createHistoryOnCompanyDeletion.restore();
    deleteTrainingContract.restore();
  });

  it('should remove a course company', async () => {
    const companyId = new ObjectId();
    const course = { _id: new ObjectId(), misc: 'Test', companies: [companyId, new ObjectId()] };
    const credentials = { _id: new ObjectId() };
    const trainingContract = { _id: new ObjectId() };

    findOneTrainingContract.returns(SinonMongoose.stubChainedQueries(trainingContract, ['lean']));

    await CourseHelper.removeCourseCompany(course._id, companyId, credentials);

    sinon.assert.calledOnceWithExactly(
      courseUpdateOne,
      { _id: course._id },
      { $pull: { companies: companyId, prices: { company: companyId } } }
    );
    sinon.assert.calledOnceWithExactly(
      createHistoryOnCompanyDeletion,
      { course: course._id, company: companyId },
      credentials._id
    );
    sinon.assert.calledOnceWithExactly(deleteTrainingContract, trainingContract._id);
    SinonMongoose.calledOnceWithExactly(
      findOneTrainingContract,
      [{ query: 'findOne', args: [{ course: course._id, company: companyId }, { _id: 1 }] }, { query: 'lean' }]
    );
  });
});

describe('addBillingPurchase', () => {
  let updateOne;

  beforeEach(() => {
    updateOne = sinon.stub(Course, 'updateOne');
  });

  afterEach(() => {
    updateOne.restore();
  });

  it('should add a billing purchase to course', async () => {
    const courseId = new ObjectId();
    const payload = { billingItem: new ObjectId(), price: 120, count: 1 };

    await CourseHelper.addBillingPurchase(courseId, payload);

    sinon.assert.calledOnceWithExactly(updateOne, { _id: courseId }, { $push: { billingPurchaseList: payload } });
  });
});

describe('updateBillingPurchase', () => {
  let updateOne;

  beforeEach(() => {
    updateOne = sinon.stub(Course, 'updateOne');
  });

  afterEach(() => {
    updateOne.restore();
  });

  it('should update a billing purchase of course', async () => {
    const courseId = new ObjectId();
    const billingPurchaseId = new ObjectId();
    const payload = { price: 120, count: 2 };

    await CourseHelper.updateBillingPurchase(courseId, billingPurchaseId, payload);

    sinon.assert.calledOnceWithExactly(
      updateOne,
      { _id: courseId, 'billingPurchaseList._id': billingPurchaseId },
      { $set: { 'billingPurchaseList.$.price': 120, 'billingPurchaseList.$.count': 2 } }
    );
  });

  it('should update a billing purchase of course with description', async () => {
    const courseId = new ObjectId();
    const billingPurchaseId = new ObjectId();
    const payload = { price: 120, count: 2, description: 'billing purchase for test' };

    await CourseHelper.updateBillingPurchase(courseId, billingPurchaseId, payload);

    sinon.assert.calledOnceWithExactly(
      updateOne,
      { _id: courseId, 'billingPurchaseList._id': billingPurchaseId },
      {
        $set: {
          'billingPurchaseList.$.price': 120,
          'billingPurchaseList.$.count': 2,
          'billingPurchaseList.$.description': 'billing purchase for test',
        },
      }
    );
  });

  it('should update a billing purchase of course and remove description', async () => {
    const courseId = new ObjectId();
    const billingPurchaseId = new ObjectId();
    const payload = { price: 120, count: 2, description: '' };

    await CourseHelper.updateBillingPurchase(courseId, billingPurchaseId, payload);

    sinon.assert.calledOnceWithExactly(
      updateOne,
      { _id: courseId, 'billingPurchaseList._id': billingPurchaseId },
      {
        $set: { 'billingPurchaseList.$.price': 120, 'billingPurchaseList.$.count': 2 },
        $unset: { 'billingPurchaseList.$.description': '' },
      }
    );
  });
});

describe('deleteBillingPurchase', () => {
  let updateOne;

  beforeEach(() => {
    updateOne = sinon.stub(Course, 'updateOne');
  });

  afterEach(() => {
    updateOne.restore();
  });

  it('should delete a billing purchase of course', async () => {
    const courseId = new ObjectId();
    const billingPurchaseId = new ObjectId();

    await CourseHelper.deleteBillingPurchase(courseId, billingPurchaseId);

    sinon.assert.calledOnceWithExactly(
      updateOne,
      { _id: courseId },
      { $pull: { billingPurchaseList: { _id: billingPurchaseId } } }
    );
  });
});

describe('generateTrainingContract', () => {
  let courseFindOne;
  let vendorCompanyGet;
  let trainingContractGetPdf;
  let getCompanyAtCourseRegistrationList;

  beforeEach(() => {
    courseFindOne = sinon.stub(Course, 'findOne');
    vendorCompanyGet = sinon.stub(VendorCompaniesHelper, 'get');
    trainingContractGetPdf = sinon.stub(TrainingContractPdf, 'getPdf');
    getCompanyAtCourseRegistrationList = sinon.stub(CourseHistoriesHelper, 'getCompanyAtCourseRegistrationList');
  });

  afterEach(() => {
    courseFindOne.restore();
    vendorCompanyGet.restore();
    trainingContractGetPdf.restore();
    getCompanyAtCourseRegistrationList.restore();
  });

  it('should download training contract for intra course with slots to plan & elearning and remote steps', async () => {
    const companyId = new ObjectId();
    const payload = { price: 12, company: companyId };
    const course = {
      _id: new ObjectId(),
      misc: 'Test',
      tradeName: 'trade Name',
      maxTrainees: 5,
      type: INTRA,
      trainees: [
        { _id: new ObjectId(), identity: { lastname: 'Leclerc', firstname: 'Charles' } },
        { _id: new ObjectId(), identity: { lastname: 'Hamilton', firstname: 'Lewis' } },
      ],
      companies: [{
        _id: companyId,
        name: 'Alenvi',
        address: {
          fullAddress: '12 rue de ponthieu 75008 Paris',
          zipCode: '75008',
          city: 'Paris',
          street: '12 rue de Ponthieu',
        },
      }],
      subProgram: {
        program: { name: 'Programme', learningGoals: 'bien apprendre' },
        steps: [
          { theoreticalDuration: 'PT1200S', type: E_LEARNING },
          { theoreticalDuration: 'PT1200S', type: REMOTE },
          { theoreticalDuration: 'PT1200S', type: ON_SITE },
        ],
      },
      slots: [
        {
          startDate: '2020-11-03T09:00:00.000Z',
          endDate: '2020-11-03T11:00:00.000Z',
          address: { fullAddress: '14 rue de ponthieu 75008 Paris' },
        },
      ],
      slotsToPlan: [{ _id: new ObjectId() }],
      trainers: [
        { identity: { lastname: 'Bonbeur', firstname: 'Jean' } },
        { identity: { lastname: 'Pencil', firstname: 'James' } },
      ],
      prices: [{ company: companyId, global: 1000, trainerFees: 300.14 }],
    };

    const vendorCompany = { name: 'Compani', address: { fullAddress: '140 rue de ponthieu 75008 Paris' } };

    const formattedCourse = {
      type: INTRA,
      vendorCompany,
      company: { name: 'Alenvi', address: '12 rue de ponthieu 75008 Paris' },
      programName: 'trade Name',
      learningGoals: 'bien apprendre',
      slotsCount: 2,
      liveDuration: '0h40',
      eLearningDuration: '0h20',
      misc: 'Test',
      learnersCount: 5,
      learnersName: 'Charles LECLERC, Lewis HAMILTON',
      dates: ['03/11/2020'],
      addressList: ['14 rue de ponthieu 75008 Paris', 'Cette formation contient des créneaux en distanciel'],
      trainers: ['Jean BONBEUR', 'James PENCIL'],
      payloadPrice: 12,
      totalPrice: 1300.14,
    };

    vendorCompanyGet.returns(vendorCompany);

    courseFindOne.returns(SinonMongoose.stubChainedQueries(course));

    getCompanyAtCourseRegistrationList.returns([
      { trainee: course.trainees[0]._id, company: companyId },
      { trainee: course.trainees[1]._id, company: companyId },
    ]);

    await CourseHelper.generateTrainingContract(course._id, payload);

    sinon.assert.calledOnceWithExactly(vendorCompanyGet);
    sinon.assert.calledOnceWithExactly(trainingContractGetPdf, formattedCourse);
    SinonMongoose.calledOnceWithExactly(
      courseFindOne,
      [
        {
          query: 'findOne',
          args: [{ _id: course._id }, { maxTrainees: 1, misc: 1, type: 1, trainees: 1, prices: 1, tradeName: 1 }],
        },
        {
          query: 'populate',
          args: [[
            { path: 'companies', select: 'name address', match: { _id: companyId } },
            {
              path: 'subProgram',
              select: 'program steps',
              populate: [
                { path: 'program', select: 'learningGoals' },
                { path: 'steps', select: 'theoreticalDuration type durationCountedPerTrainer' },
              ],
            },
            {
              path: 'slots',
              select: 'startDate endDate address meetingLink trainers step',
              populate: { path: 'step', select: 'durationCountedPerTrainer' },
            },
            { path: 'slotsToPlan', select: '_id' },
            { path: 'trainers', select: 'identity.firstname identity.lastname' },
            { path: 'trainees', select: 'identity.firstname identity.lastname' },
          ]],
        },
        { query: 'lean' },
      ]
    );
    sinon.assert.calledOnceWithExactly(
      getCompanyAtCourseRegistrationList,
      { key: COURSE, value: course._id },
      { key: TRAINEE, value: course.trainees.map(t => t._id) }
    );
  });

  it('should download training contract for inter course without slots to plan & only on_site steps', async () => {
    const companyId = new ObjectId();
    const payload = { price: 12, company: companyId };
    const course = {
      _id: new ObjectId(),
      misc: 'Test',
      tradeName: 'trade Name',
      type: INTER_B2B,
      trainees: [
        { _id: new ObjectId(), identity: { lastname: 'Leclerc', firstname: 'Charles' } },
        { _id: new ObjectId(), identity: { lastname: 'Hamilton', firstname: 'Lewis' } },
      ],
      companies: [{
        _id: companyId,
        name: 'Alenvi',
        address: {
          fullAddress: '12 rue de ponthieu 75008 Paris',
          zipCode: '75008',
          city: 'Paris',
          street: '12 rue de Ponthieu',
        },
      }],
      subProgram: {
        program: { name: 'Programme', learningGoals: 'bien apprendre' },
        steps: [
          { theoreticalDuration: 'PT1200S', type: ON_SITE },
          { theoreticalDuration: 'PT1200S', type: ON_SITE },
          { theoreticalDuration: 'PT1200S', type: ON_SITE },
        ],
      },
      slots: [
        {
          startDate: '2020-11-05T09:00:00.000Z',
          endDate: '2020-11-05T11:00:00.000Z',
          address: { city: 'Paris', fullAddress: '14 rue de ponthieu 75008 Paris' },
        },
        {
          startDate: '2020-11-03T09:00:00.000Z',
          endDate: '2020-11-03T11:00:00.000Z',
          address: { city: 'Paris', fullAddress: '34 rue de ponthieu 75008 Paris' },
        },
        {
          startDate: '2020-11-04T09:00:00.000Z',
          endDate: '2020-11-04T11:00:00.000Z',
          address: { city: 'Paris', fullAddress: '24 rue de ponthieu 75008 Paris' },
        },
      ],
      slotsToPlan: [],
      trainers: [{ identity: { lastname: 'Bonbeur', firstname: 'Jean' } }],
    };

    const vendorCompany = { name: 'Compani', address: { fullAddress: '140 rue de ponthieu 75008 Paris' } };

    const formattedCourse = {
      type: INTER_B2B,
      vendorCompany,
      company: { name: 'Alenvi', address: '12 rue de ponthieu 75008 Paris' },
      programName: 'trade Name',
      learningGoals: 'bien apprendre',
      slotsCount: 3,
      liveDuration: '6h',
      eLearningDuration: '',
      misc: 'Test',
      learnersCount: 1,
      learnersName: 'Charles LECLERC',
      dates: ['03/11/2020', '04/11/2020', '05/11/2020'],
      addressList: ['Paris'],
      trainers: ['Jean BONBEUR'],
      payloadPrice: 12,
      totalPrice: 0,
    };

    vendorCompanyGet.returns(vendorCompany);

    courseFindOne.returns(SinonMongoose.stubChainedQueries(course));

    getCompanyAtCourseRegistrationList.returns([
      { trainee: course.trainees[0]._id, company: companyId },
      { trainee: course.trainees[1]._id, company: new ObjectId() },
    ]);

    await CourseHelper.generateTrainingContract(course._id, payload);

    sinon.assert.calledOnceWithExactly(vendorCompanyGet);
    sinon.assert.calledOnceWithExactly(trainingContractGetPdf, formattedCourse);
    SinonMongoose.calledOnceWithExactly(
      courseFindOne,
      [
        {
          query: 'findOne',
          args: [{ _id: course._id }, { maxTrainees: 1, misc: 1, type: 1, trainees: 1, prices: 1, tradeName: 1 }],
        },
        {
          query: 'populate',
          args: [[
            { path: 'companies', select: 'name address', match: { _id: companyId } },
            {
              path: 'subProgram',
              select: 'program steps',
              populate: [
                { path: 'program', select: 'learningGoals' },
                { path: 'steps', select: 'theoreticalDuration type durationCountedPerTrainer' },
              ],
            },
            {
              path: 'slots',
              select: 'startDate endDate address meetingLink trainers step',
              populate: { path: 'step', select: 'durationCountedPerTrainer' },
            },
            { path: 'slotsToPlan', select: '_id' },
            { path: 'trainers', select: 'identity.firstname identity.lastname' },
            { path: 'trainees', select: 'identity.firstname identity.lastname' },
          ]],
        },
        { query: 'lean' },
      ]
    );
    sinon.assert.calledOnceWithExactly(
      getCompanyAtCourseRegistrationList,
      { key: COURSE, value: course._id },
      { key: TRAINEE, value: course.trainees.map(t => t._id) }
    );
  });
});

describe('addTrainer', () => {
  let courseUpdateOne;
  let createHistoryOnTrainerAdditionOrDeletion;

  beforeEach(() => {
    courseUpdateOne = sinon.stub(Course, 'updateOne');
    createHistoryOnTrainerAdditionOrDeletion = sinon
      .stub(CourseHistoriesHelper, 'createHistoryOnTrainerAdditionOrDeletion');
  });

  afterEach(() => {
    courseUpdateOne.restore();
    createHistoryOnTrainerAdditionOrDeletion.restore();
  });

  it('should add trainer to course', async () => {
    const trainerId = new ObjectId();
    const course = { _id: new ObjectId(), misc: 'Test', trainers: [new ObjectId()] };
    const payload = { course: course._id, trainer: trainerId, action: TRAINER_ADDITION };
    const credentials = { _id: new ObjectId() };

    await CourseHelper.addTrainer(course._id, payload, credentials);

    sinon.assert.calledOnceWithExactly(courseUpdateOne, { _id: course._id }, { $addToSet: { trainers: trainerId } });

    sinon.assert.calledOnceWithExactly(
      createHistoryOnTrainerAdditionOrDeletion,
      { course: course._id, trainerId, action: payload.action },
      credentials._id
    );
  });

  it('should add trainer to course with roles', async () => {
    const trainerId = new ObjectId();
    const course = { _id: new ObjectId(), misc: 'Test', trainers: [new ObjectId()] };
    const payload = {
      course: course._id,
      trainer: trainerId,
      roles: [VAEI_COACH, ARCHITECT],
      action: TRAINER_ADDITION,
    };
    const credentials = { _id: new ObjectId() };

    await CourseHelper.addTrainer(course._id, payload, credentials);

    sinon.assert.calledOnceWithExactly(
      courseUpdateOne,
      { _id: course._id },
      {
        $addToSet: {
          trainers: trainerId,
          rolesPerTrainer: { trainer: trainerId, roles: [VAEI_COACH, ARCHITECT] },
        },
      }
    );

    sinon.assert.calledOnceWithExactly(
      createHistoryOnTrainerAdditionOrDeletion,
      { course: course._id, trainerId, action: payload.action },
      credentials._id
    );
  });

  it('should dedupe roles when adding a trainer', async () => {
    const trainerId = new ObjectId();
    const course = { _id: new ObjectId(), misc: 'Test', trainers: [new ObjectId()] };
    const payload = {
      course: course._id,
      trainer: trainerId,
      roles: [VAEI_COACH, VAEI_COACH],
      action: TRAINER_ADDITION,
    };
    const credentials = { _id: new ObjectId() };

    await CourseHelper.addTrainer(course._id, payload, credentials);

    sinon.assert.calledOnceWithExactly(
      courseUpdateOne,
      { _id: course._id },
      { $addToSet: { trainers: trainerId, rolesPerTrainer: { trainer: trainerId, roles: [VAEI_COACH] } } }
    );
  });
});

describe('removeTrainer', () => {
  let courseUpdateOne;
  let trainerMissionFindOne;
  let trainerMissionsHelperUpdate;
  let courseFindOne;
  let createHistoryOnTrainerAdditionOrDeletion;

  beforeEach(() => {
    trainerMissionFindOne = sinon.stub(TrainerMission, 'findOne');
    trainerMissionsHelperUpdate = sinon.stub(TrainerMissionsHelper, 'update');
    courseUpdateOne = sinon.stub(Course, 'updateOne');
    courseFindOne = sinon.stub(Course, 'findOne');
    createHistoryOnTrainerAdditionOrDeletion = sinon
      .stub(CourseHistoriesHelper, 'createHistoryOnTrainerAdditionOrDeletion');
  });

  afterEach(() => {
    trainerMissionFindOne.restore();
    trainerMissionsHelperUpdate.restore();
    courseUpdateOne.restore();
    courseFindOne.restore();
    createHistoryOnTrainerAdditionOrDeletion.restore();
  });

  it('should remove trainer and contact from course and cancel trainerMission', async () => {
    const trainerId = new ObjectId();
    const course = { _id: new ObjectId(), misc: 'Test', trainers: [trainerId], contact: trainerId };
    const trainerMission = { _id: new ObjectId() };
    const credentials = { _id: new ObjectId() };
    const payload = { course: course._id, trainer: trainerId, action: TRAINER_DELETION };

    trainerMissionFindOne.returns(SinonMongoose.stubChainedQueries(trainerMission, ['lean']));
    courseFindOne.returns(SinonMongoose.stubChainedQueries(course, ['lean']));

    await CourseHelper.removeTrainer(course._id, trainerId, credentials);

    SinonMongoose.calledOnceWithExactly(
      trainerMissionFindOne,
      [
        {
          query: 'findOne',
          args: [{ courses: course._id, trainer: trainerId, cancelledAt: { $exists: false } }, { _id: 1 }],
        },
        { query: 'lean' },
      ]
    );
    sinon.assert.calledOnceWithExactly(
      trainerMissionsHelperUpdate,
      trainerMission._id,
      { cancelledAt: CompaniDate().startOf(DAY).toISO() }
    );
    SinonMongoose.calledOnceWithExactly(
      courseFindOne,
      [{ query: 'findOne', args: [{ _id: course._id }] }, { query: 'lean' }]
    );
    sinon.assert.calledOnceWithExactly(
      courseUpdateOne,
      { _id: course._id },
      { $pull: { trainers: trainerId, rolesPerTrainer: { trainer: trainerId } }, $unset: { contact: '' } }
    );
    sinon.assert.calledOnceWithExactly(
      createHistoryOnTrainerAdditionOrDeletion,
      { course: course._id, trainerId, action: payload.action },
      credentials._id
    );
  });
});

describe('updateTrainerRoles', () => {
  let courseFindOne;
  let courseUpdateOne;
  let createHistoryOnTrainerRoleUpdate;

  beforeEach(() => {
    courseFindOne = sinon.stub(Course, 'findOne');
    courseUpdateOne = sinon.stub(Course, 'updateOne');
    createHistoryOnTrainerRoleUpdate = sinon.stub(CourseHistoriesHelper, 'createHistoryOnTrainerRoleUpdate');
  });

  afterEach(() => {
    courseFindOne.restore();
    courseUpdateOne.restore();
    createHistoryOnTrainerRoleUpdate.restore();
  });

  it('should push roles for a trainer without any yet', async () => {
    const courseId = new ObjectId();
    const trainerId = new ObjectId();
    const course = { _id: courseId, rolesPerTrainer: [] };
    const payload = { roles: [ARCHITECT] };
    const credentials = { _id: new ObjectId() };

    courseFindOne.returns(SinonMongoose.stubChainedQueries(course, ['lean']));

    await CourseHelper.updateTrainerRoles(courseId, trainerId, payload, credentials);

    SinonMongoose.calledOnceWithExactly(
      courseFindOne,
      [{ query: 'findOne', args: [{ _id: courseId }, { rolesPerTrainer: 1 }] }, { query: 'lean' }]
    );
    sinon.assert.calledOnceWithExactly(
      courseUpdateOne,
      { _id: courseId },
      { $push: { rolesPerTrainer: { trainer: trainerId, roles: [ARCHITECT] } } }
    );
    sinon.assert.calledOnceWithExactly(
      createHistoryOnTrainerRoleUpdate,
      { course: courseId, trainerId, previousRoles: [], roles: [ARCHITECT] },
      credentials._id
    );
  });

  it('should update the existing roles of a trainer', async () => {
    const courseId = new ObjectId();
    const trainerId = new ObjectId();
    const course = { _id: courseId, rolesPerTrainer: [{ trainer: trainerId, roles: [VAEI_COACH] }] };
    const payload = { roles: [ARCHITECT] };
    const credentials = { _id: new ObjectId() };

    courseFindOne.returns(SinonMongoose.stubChainedQueries(course, ['lean']));

    await CourseHelper.updateTrainerRoles(courseId, trainerId, payload, credentials);

    SinonMongoose.calledOnceWithExactly(
      courseFindOne,
      [{ query: 'findOne', args: [{ _id: courseId }, { rolesPerTrainer: 1 }] }, { query: 'lean' }]
    );
    sinon.assert.calledOnceWithExactly(
      courseUpdateOne,
      { _id: courseId },
      { $set: { 'rolesPerTrainer.$[elem].roles': [ARCHITECT] } },
      { arrayFilters: [{ 'elem.trainer': trainerId }] }
    );
    sinon.assert.calledOnceWithExactly(
      createHistoryOnTrainerRoleUpdate,
      { course: courseId, trainerId, previousRoles: [VAEI_COACH], roles: [ARCHITECT] },
      credentials._id
    );
  });

  it('should add a role to a trainer who already has one, keeping both', async () => {
    const courseId = new ObjectId();
    const trainerId = new ObjectId();
    const course = { _id: courseId, rolesPerTrainer: [{ trainer: trainerId, roles: [VAEI_COACH] }] };
    const payload = { roles: [VAEI_COACH, ARCHITECT] };
    const credentials = { _id: new ObjectId() };

    courseFindOne.returns(SinonMongoose.stubChainedQueries(course, ['lean']));

    await CourseHelper.updateTrainerRoles(courseId, trainerId, payload, credentials);

    sinon.assert.calledOnceWithExactly(
      courseUpdateOne,
      { _id: courseId },
      { $set: { 'rolesPerTrainer.$[elem].roles': [VAEI_COACH, ARCHITECT] } },
      { arrayFilters: [{ 'elem.trainer': trainerId }] }
    );
    sinon.assert.calledOnceWithExactly(
      createHistoryOnTrainerRoleUpdate,
      { course: courseId, trainerId, previousRoles: [VAEI_COACH], roles: [VAEI_COACH, ARCHITECT] },
      credentials._id
    );
  });

  it('should remove all roles of a trainer if an empty array is given', async () => {
    const courseId = new ObjectId();
    const trainerId = new ObjectId();
    const course = { _id: courseId, rolesPerTrainer: [{ trainer: trainerId, roles: [VAEI_COACH] }] };
    const payload = { roles: [] };
    const credentials = { _id: new ObjectId() };

    courseFindOne.returns(SinonMongoose.stubChainedQueries(course, ['lean']));

    await CourseHelper.updateTrainerRoles(courseId, trainerId, payload, credentials);

    SinonMongoose.calledOnceWithExactly(
      courseFindOne,
      [{ query: 'findOne', args: [{ _id: courseId }, { rolesPerTrainer: 1 }] }, { query: 'lean' }]
    );
    sinon.assert.calledOnceWithExactly(
      courseUpdateOne,
      { _id: courseId },
      { $pull: { rolesPerTrainer: { trainer: trainerId } } }
    );
    sinon.assert.calledOnceWithExactly(
      createHistoryOnTrainerRoleUpdate,
      { course: courseId, trainerId, previousRoles: [VAEI_COACH], roles: [] },
      credentials._id
    );
  });

  it('should dedupe roles in payload', async () => {
    const courseId = new ObjectId();
    const trainerId = new ObjectId();
    const course = { _id: courseId, rolesPerTrainer: [] };
    const payload = { roles: [ARCHITECT, ARCHITECT] };
    const credentials = { _id: new ObjectId() };

    courseFindOne.returns(SinonMongoose.stubChainedQueries(course, ['lean']));

    await CourseHelper.updateTrainerRoles(courseId, trainerId, payload, credentials);

    sinon.assert.calledOnceWithExactly(
      courseUpdateOne,
      { _id: courseId },
      { $push: { rolesPerTrainer: { trainer: trainerId, roles: [ARCHITECT] } } }
    );
  });

  it('should not do anything if roles in payload are the same as existing roles, regardless of order', async () => {
    const courseId = new ObjectId();
    const trainerId = new ObjectId();
    const course = { _id: courseId, rolesPerTrainer: [{ trainer: trainerId, roles: [VAEI_COACH, ARCHITECT] }] };
    const payload = { roles: [ARCHITECT, VAEI_COACH] };
    const credentials = { _id: new ObjectId() };

    courseFindOne.returns(SinonMongoose.stubChainedQueries(course, ['lean']));

    await CourseHelper.updateTrainerRoles(courseId, trainerId, payload, credentials);

    SinonMongoose.calledOnceWithExactly(
      courseFindOne,
      [{ query: 'findOne', args: [{ _id: courseId }, { rolesPerTrainer: 1 }] }, { query: 'lean' }]
    );
    sinon.assert.notCalled(courseUpdateOne);
    sinon.assert.notCalled(createHistoryOnTrainerRoleUpdate);
  });
});

describe('addTutor', () => {
  let courseFindOneAndUpdate;
  let userFindOne;
  let userUpdateOne;
  let emailAddTutor;
  let gSheetWriteData;

  beforeEach(() => {
    courseFindOneAndUpdate = sinon.stub(Course, 'findOneAndUpdate');
    userFindOne = sinon.stub(User, 'findOne');
    userUpdateOne = sinon.stub(User, 'updateOne');
    emailAddTutor = sinon.stub(EmailHelper, 'addTutor');
    gSheetWriteData = sinon.stub(Sheet, 'writeData');
  });

  afterEach(() => {
    courseFindOneAndUpdate.restore();
    userFindOne.restore();
    userUpdateOne.restore();
    emailAddTutor.restore();
    gSheetWriteData.restore();
  });

  it('should add tutor to course (without connection infos or gSheetId)', async () => {
    const tutorId = new ObjectId();
    const course = { _id: new ObjectId(), misc: 'Test', tutors: [new ObjectId()] };
    const payload = { tutor: tutorId };
    const tutor = {
      _id: tutorId,
      identity: { firstname: 'Jeanne', lastname: 'Tutor' },
      contact: { phone: '0987654321', countryCode: '+33' },
      local: { email: 'tutor@email.com' },
    };

    emailAddTutor.returns('email sent');
    courseFindOneAndUpdate.returns(SinonMongoose.stubChainedQueries(course, ['lean']));
    userFindOne.returns(SinonMongoose.stubChainedQueries(tutor, ['lean']));

    const result = await CourseHelper.addTutor(course._id, payload);

    expect(result).toEqual('email sent');
    sinon.assert.notCalled(gSheetWriteData);
    sinon.assert.calledOnceWithExactly(
      userUpdateOne,
      { _id: tutorId },
      { $set: { loginCode: sinon.match(/^\d{4}$/) } }
    );
    sinon.assert.calledOnceWithExactly(emailAddTutor, course._id, tutorId);
    SinonMongoose.calledOnceWithExactly(
      courseFindOneAndUpdate,
      [
        { query: 'findOneAndUpdate', args: [{ _id: course._id }, { $addToSet: { tutors: tutorId } }] },
        { query: 'lean' },
      ]
    );
    SinonMongoose.calledOnceWithExactly(
      userFindOne,
      [
        {
          query: 'findOne',
          args: [
            { _id: tutorId },
            {
              firstMobileConnectionDate: 1,
              loginCode: 1,
              identity: 1,
              contact: 1,
              'local.email': 1,
              'local.password': 1,
            },
          ],
        },
        { query: 'lean' },
      ]
    );
  });

  it('should add tutor with a password to course and not create loginCode', async () => {
    const tutorId = new ObjectId();
    const course = { _id: new ObjectId(), misc: 'Test', tutors: [new ObjectId()] };
    const tutor = {
      _id: tutorId,
      identity: { firstname: 'Jeanne', lastname: 'Tutor' },
      local: { email: 'tutor@email.com', password: 'hash' },
    };

    emailAddTutor.returns('email sent');
    courseFindOneAndUpdate.returns(SinonMongoose.stubChainedQueries(course, ['lean']));
    userFindOne.returns(SinonMongoose.stubChainedQueries(tutor, ['lean']));

    await CourseHelper.addTutor(course._id, { tutor: tutorId });

    sinon.assert.notCalled(userUpdateOne);
    sinon.assert.calledOnceWithExactly(emailAddTutor, course._id, tutorId);
  });

  it('should add tutor to course (with connection infos and gSheetId)', async () => {
    const tutorId = new ObjectId();
    const course = { _id: new ObjectId(), misc: 'Test', tutors: [new ObjectId()], gSheetId: '12345' };
    const payload = { tutor: tutorId };
    const tutor = {
      _id: tutorId,
      firstMobileConnectionDate: '2022-12-10T12:00:00.000Z',
      identity: { firstname: 'Jeanne', lastname: 'Tutor' },
      contact: { phone: '0987654321', countryCode: '+33' },
      local: { email: 'tutor@email.com' },
    };

    emailAddTutor.returns('email sent');
    courseFindOneAndUpdate.returns(SinonMongoose.stubChainedQueries(course, ['lean']));
    userFindOne.returns(SinonMongoose.stubChainedQueries(tutor, ['lean']));

    const result = await CourseHelper.addTutor(course._id, payload);

    expect(result).toEqual('email sent');
    sinon.assert.notCalled(userUpdateOne);
    sinon.assert.calledOnceWithExactly(emailAddTutor, course._id, tutorId);
    sinon.assert.calledOnceWithExactly(
      gSheetWriteData,
      {
        spreadsheetId: '12345',
        range: 'Coordonnées!B2:B4',
        values: [['Jeanne TUTOR'], ['tutor@email.com'], ['\'+33 9 87 65 43 21']],
      }
    );
    SinonMongoose.calledOnceWithExactly(
      courseFindOneAndUpdate,
      [
        { query: 'findOneAndUpdate', args: [{ _id: course._id }, { $addToSet: { tutors: tutorId } }] },
        { query: 'lean' },
      ]
    );
    SinonMongoose.calledOnceWithExactly(
      userFindOne,
      [
        {
          query: 'findOne',
          args: [
            { _id: tutorId },
            {
              firstMobileConnectionDate: 1,
              loginCode: 1,
              identity: 1,
              contact: 1,
              'local.email': 1,
              'local.password': 1,
            },
          ],
        },
        { query: 'lean' },
      ]
    );
  });
});

describe('removeTutor', () => {
  let updateOne;

  beforeEach(() => {
    updateOne = sinon.stub(Course, 'updateOne');
  });

  afterEach(() => {
    updateOne.restore();
  });

  it('should remove tutor from course', async () => {
    const tutorId = new ObjectId();
    const course = { _id: new ObjectId(), misc: 'Test', tutors: [new ObjectId()] };

    await CourseHelper.removeTutor(course._id, tutorId);

    sinon.assert.calledOnceWithExactly(updateOne, { _id: course._id }, { $pull: { tutors: tutorId } });
  });
});

describe('uploadTraineeCSV', () => {
  let findOne;
  let createUser;
  let addTrainee;
  let sendWelcome;

  beforeEach(() => {
    findOne = sinon.stub(Course, 'findOne');
    createUser = sinon.stub(UserHelper, 'createUser');
    addTrainee = sinon.stub(CourseHelper, 'addTrainee');
    sendWelcome = sinon.stub(EmailHelper, 'sendWelcome');
  });

  afterEach(() => {
    findOne.restore();
    createUser.restore();
    addTrainee.restore();
    sendWelcome.restore();
  });

  it('should create trainee and add to course', async () => {
    const credentials = { _id: new ObjectId() };
    const userId = new ObjectId();
    const courseId = new ObjectId();
    const companyId = new ObjectId();
    const course = { _id: courseId, trainees: [new ObjectId(), new ObjectId()] };
    const learnerList = [
      {
        'identity.firstname': 'Jean',
        'identity.lastname': 'Todt',
        'local.email': 'jean.todt@suffix.fr',
        company: companyId,
      },
    ];

    findOne.returns(SinonMongoose.stubChainedQueries(course, ['lean']));
    createUser.returns({ _id: userId });
    await CourseHelper.uploadTraineeCSV(course._id, learnerList, credentials);

    SinonMongoose.calledOnceWithExactly(
      findOne,
      [{ query: 'findOne', args: [{ _id: courseId }, { trainees: 1 }] }, { query: 'lean' }]
    );
    sinon.assert.calledOnceWithExactly(createUser, { ...learnerList[0], origin: WEBAPP }, credentials);
    sinon.assert.calledOnceWithExactly(addTrainee, courseId, { trainee: userId, company: companyId }, credentials);
    sinon.assert.calledOnceWithExactly(sendWelcome, TRAINEE, 'jean.todt@suffix.fr');
  });

  it('should add existing trainee to course', async () => {
    const credentials = { _id: new ObjectId() };
    const userId = new ObjectId();
    const courseId = new ObjectId();
    const companyId = new ObjectId();
    const course = { _id: courseId, trainees: [new ObjectId(), new ObjectId()] };
    const learnerList = [
      {
        _id: userId,
        'identity.firstname': 'Jean',
        'identity.lastname': 'Todt',
        'local.email': 'jean.todt@suffix.fr',
        company: companyId,
      },
    ];

    findOne.returns(SinonMongoose.stubChainedQueries(course, ['lean']));
    await CourseHelper.uploadTraineeCSV(course._id, learnerList, credentials);

    SinonMongoose.calledOnceWithExactly(
      findOne,
      [{ query: 'findOne', args: [{ _id: courseId }, { trainees: 1 }] }, { query: 'lean' }]
    );
    sinon.assert.notCalled(createUser);
    sinon.assert.calledOnceWithExactly(addTrainee, courseId, { trainee: userId, company: companyId }, credentials);
    sinon.assert.notCalled(sendWelcome);
  });

  it('should not create or add trainee if already registered to course', async () => {
    const credentials = { _id: new ObjectId() };
    const userId = new ObjectId();
    const courseId = new ObjectId();
    const companyId = new ObjectId();
    const course = { _id: courseId, trainees: [new ObjectId(), new ObjectId(), userId] };
    const learnerList = [
      {
        _id: userId,
        'identity.firstname': 'Jean',
        'identity.lastname': 'Todt',
        'local.email': 'jean.todt@suffix.fr',
        company: companyId,
      },
    ];

    findOne.returns(SinonMongoose.stubChainedQueries(course, ['lean']));
    await CourseHelper.uploadTraineeCSV(course._id, learnerList, credentials);

    SinonMongoose.calledOnceWithExactly(
      findOne,
      [{ query: 'findOne', args: [{ _id: courseId }, { trainees: 1 }] }, { query: 'lean' }]
    );
    sinon.assert.notCalled(createUser);
    sinon.assert.notCalled(addTrainee);
    sinon.assert.notCalled(sendWelcome);
  });
});

describe('uploadSingleCourseCSV', () => {
  let companyFindOne;
  let courseCountDocuments;
  let userCompanyCountDocuments;
  let createCompany;
  let createUserCompany;
  let createUser;
  let createCourse;
  let addTrainer;
  let createCourseStudyTrack;

  beforeEach(() => {
    createCourseStudyTrack = sinon.stub(StudyTracksHelper, 'createCourseStudyTrack');
    companyFindOne = sinon.stub(Company, 'findOne');
    courseCountDocuments = sinon.stub(Course, 'countDocuments');
    userCompanyCountDocuments = sinon.stub(UserCompany, 'countDocuments');
    createCompany = sinon.stub(CompanyHelper, 'createCompany');
    createUserCompany = sinon.stub(UserCompanyHelper, 'create');
    createUser = sinon.stub(UserHelper, 'createUser');
    createCourse = sinon.stub(CourseHelper, 'createCourse');
    addTrainer = sinon.stub(CourseHelper, 'addTrainer');
  });

  afterEach(() => {
    companyFindOne.restore();
    courseCountDocuments.restore();
    userCompanyCountDocuments.restore();
    createUser.restore();
    createCompany.restore();
    createUserCompany.restore();
    createCourse.restore();
    addTrainer.restore();
    createCourseStudyTrack.restore();
  });

  it('should create course with new trainee and new company', async () => {
    const credentials = { _id: new ObjectId() };
    const userId = new ObjectId();
    const companyId = new ObjectId();
    const subProgramId = new ObjectId();
    const studyTrackId = new ObjectId();
    const operationsRepresentativeId = new ObjectId();
    const courseId = new ObjectId();
    const coach = { _id: new ObjectId(), name: 'Jean COACH', email: 'coach@compani.fr', phone: '+33123456789' };
    const architect = { _id: new ObjectId(), name: 'Jill ARCHI', email: 'architect@compani.fr', phone: '+33123456789' };
    const learnerList = [
      {
        'identity.firstname': 'Jean',
        'identity.lastname': 'Todt',
        'local.email': 'jean.todt@suffix.fr',
        company: 'Company',
        subProgram: subProgramId,
        studyTrack: studyTrackId,
        operationsRepresentative: operationsRepresentativeId,
        coach,
        architect,
        estimatedStartDate: '2025-03-03T15:00:00.000Z',
        tradeName: 'nom',
      },
    ];
    const payload = {
      subProgram: subProgramId,
      misc: 'Jean TODT',
      type: SINGLE,
      salesRepresentative: operationsRepresentativeId,
      operationsRepresentative: operationsRepresentativeId,
      expectedBillsCount: 21,
      certificateGenerationMode: MONTHLY,
      trainee: userId,
      hasCertifyingTest: false,
      estimatedStartDate: '2025-03-03T15:00:00.000Z',
      coach,
      architect,
      tradeName: 'nom',
    };

    companyFindOne.returns(SinonMongoose.stubChainedQueries(null, ['lean']));
    createUser.returns({ _id: userId });
    createCompany.returns({ _id: companyId });
    createCourse.returns({ _id: courseId });
    await CourseHelper.uploadSingleCourseCSV(learnerList, credentials);

    SinonMongoose.calledOnceWithExactly(
      companyFindOne,
      [{ query: 'findOne', args: [{ name: 'Company' }] }, { query: 'lean' }]
    );

    sinon.assert.calledOnceWithExactly(
      createUser,
      {
        'identity.firstname': 'Jean',
        'identity.lastname': 'Todt',
        'local.email': 'jean.todt@suffix.fr',
        company: companyId,
        estimatedStartDate: '2025-03-03T15:00:00.000Z',
        origin: WEBAPP,
      },
      credentials
    );

    sinon.assert.calledOnceWithExactly(createCompany, { name: 'Company' });
    sinon.assert.calledOnceWithExactly(createCourse, payload, credentials);
    sinon.assert.calledOnceWithExactly(createCourseStudyTrack, studyTrackId, courseId);
    sinon.assert.calledWithExactly(
      addTrainer.getCall(0),
      courseId,
      { trainer: coach._id, roles: [VAEI_COACH] },
      credentials
    );
    sinon.assert.calledWithExactly(
      addTrainer.getCall(1),
      courseId,
      { trainer: architect._id, roles: [ARCHITECT] },
      credentials
    );
    sinon.assert.notCalled(courseCountDocuments);
    sinon.assert.notCalled(userCompanyCountDocuments);
    sinon.assert.notCalled(createUserCompany);
  });

  it('should create course with existing trainee', async () => {
    const credentials = { _id: new ObjectId() };
    const userId = new ObjectId();
    const companyId = new ObjectId();
    const subProgramId = new ObjectId();
    const operationsRepresentativeId = new ObjectId();
    const courseId = new ObjectId();
    const learnerList = [
      {
        _id: userId,
        'identity.firstname': 'Jean',
        'identity.lastname': 'Todt',
        'local.email': 'jean.todt@suffix.fr',
        company: 'Company',
        subProgram: subProgramId,
        operationsRepresentative: operationsRepresentativeId,
        coach: null,
        architect: null,
        estimatedStartDate: '2025-03-03T15:00:00.000Z',
        tradeName: 'nom',
      },
    ];
    const payload = {
      subProgram: subProgramId,
      misc: 'Jean TODT',
      type: SINGLE,
      salesRepresentative: operationsRepresentativeId,
      operationsRepresentative: operationsRepresentativeId,
      expectedBillsCount: 21,
      certificateGenerationMode: MONTHLY,
      trainee: userId,
      hasCertifyingTest: false,
      coach: null,
      architect: null,
      estimatedStartDate: '2025-03-03T15:00:00.000Z',
      tradeName: 'nom',
    };

    courseCountDocuments.returns(0);
    userCompanyCountDocuments.returns(0);
    companyFindOne.returns(SinonMongoose.stubChainedQueries(null, ['lean']));
    createCompany.returns({ _id: companyId });
    createCourse.returns({ _id: courseId });
    await CourseHelper.uploadSingleCourseCSV(learnerList, credentials);

    SinonMongoose.calledOnceWithExactly(
      companyFindOne,
      [{ query: 'findOne', args: [{ name: 'Company' }] }, { query: 'lean' }]
    );

    sinon.assert.calledOnceWithExactly(createCompany, { name: 'Company' });
    sinon.assert.calledOnceWithExactly(createCourse, payload, credentials);
    sinon.assert.calledOnceWithExactly(
      courseCountDocuments,
      { trainees: userId, type: SINGLE, subProgram: subProgramId }
    );
    sinon.assert.calledOnceWithExactly(userCompanyCountDocuments, { user: userId, company: companyId });
    sinon.assert.calledOnceWithExactly(createUserCompany, { user: userId, company: companyId });
    sinon.assert.notCalled(createUser);
    sinon.assert.notCalled(addTrainer);
    sinon.assert.notCalled(createCourseStudyTrack);
  });

  it('should create course with existing company', async () => {
    const credentials = { _id: new ObjectId() };
    const userId = new ObjectId();
    const companyId = new ObjectId();
    const subProgramId = new ObjectId();
    const operationsRepresentativeId = new ObjectId();
    const courseId = new ObjectId();
    const learnerList = [
      {
        'identity.firstname': 'Jean',
        'identity.lastname': 'Todt',
        'local.email': 'jean.todt@suffix.fr',
        company: companyId,
        subProgram: subProgramId,
        operationsRepresentative: operationsRepresentativeId,
        coach: null,
        architect: null,
        estimatedStartDate: '2025-03-03T15:00:00.000Z',
        tradeName: 'nom',
      },
    ];
    const payload = {
      subProgram: subProgramId,
      misc: 'Jean TODT',
      type: SINGLE,
      salesRepresentative: operationsRepresentativeId,
      operationsRepresentative: operationsRepresentativeId,
      expectedBillsCount: 21,
      certificateGenerationMode: MONTHLY,
      trainee: userId,
      hasCertifyingTest: false,
      coach: null,
      architect: null,
      estimatedStartDate: '2025-03-03T15:00:00.000Z',
      tradeName: 'nom',
    };

    companyFindOne.returns(SinonMongoose.stubChainedQueries({ _id: companyId }, ['lean']));
    createUser.returns({ _id: userId });
    createCourse.returns({ _id: courseId });
    await CourseHelper.uploadSingleCourseCSV(learnerList, credentials);

    sinon.assert.calledOnceWithExactly(
      createUser,
      {
        'identity.firstname': 'Jean',
        'identity.lastname': 'Todt',
        'local.email': 'jean.todt@suffix.fr',
        company: companyId,
        estimatedStartDate: '2025-03-03T15:00:00.000Z',
        origin: WEBAPP,
      },
      credentials
    );

    sinon.assert.calledOnceWithExactly(createCourse, payload, credentials);
    sinon.assert.notCalled(createCompany);
    sinon.assert.notCalled(courseCountDocuments);
    sinon.assert.notCalled(addTrainer);
    sinon.assert.notCalled(userCompanyCountDocuments);
    sinon.assert.notCalled(createUserCompany);
    sinon.assert.notCalled(createCourseStudyTrack);
  });

  it('should not create course', async () => {
    const credentials = { _id: new ObjectId() };
    const userId = new ObjectId();
    const companyId = new ObjectId();
    const subProgramId = new ObjectId();
    const operationsRepresentativeId = new ObjectId();
    const learnerList = [
      {
        _id: userId,
        'identity.firstname': 'Jean',
        'identity.lastname': 'Todt',
        'local.email': 'jean.todt@suffix.fr',
        company: 'Company',
        subProgram: subProgramId,
        operationsRepresentative: operationsRepresentativeId,
        coach: null,
        architect: null,
        estimatedStartDate: '2025-03-03T15:00:00.000Z',
        tradeName: 'nom',
      },
    ];

    courseCountDocuments.returns(1);
    companyFindOne.returns(SinonMongoose.stubChainedQueries({ _id: companyId }, ['lean']));
    await CourseHelper.uploadSingleCourseCSV(learnerList, credentials);

    SinonMongoose.calledOnceWithExactly(
      companyFindOne,
      [{ query: 'findOne', args: [{ name: 'Company' }] }, { query: 'lean' }]
    );

    sinon.assert.notCalled(createCompany);
    sinon.assert.notCalled(createUser);
    sinon.assert.notCalled(createCourse);
    sinon.assert.notCalled(addTrainer);
    sinon.assert.notCalled(userCompanyCountDocuments);
    sinon.assert.notCalled(createUserCompany);
    sinon.assert.calledOnceWithExactly(
      courseCountDocuments,
      { trainees: userId, type: SINGLE, subProgram: subProgramId }
    );
    sinon.assert.notCalled(createCourseStudyTrack);
  });
});

describe('uploadCollectiveCourseCSV', () => {
  let createCourse;

  beforeEach(() => {
    createCourse = sinon.stub(CourseHelper, 'createCourse');
  });

  afterEach(() => {
    createCourse.restore();
  });

  it('should create multiple courses', async () => {
    const credentials = { _id: new ObjectId() };
    const companyId = new ObjectId();
    const holdingId = new ObjectId();
    const subProgramId = new ObjectId();
    const operationsRepresentativeId = new ObjectId();
    const salesRepresentativeId = new ObjectId();

    const courseList = [
      {
        subProgram: subProgramId,
        type: INTRA,
        company: companyId,
        operationsRepresentative: operationsRepresentativeId,
        salesRepresentative: salesRepresentativeId,
        maxTrainees: 8,
        hasCertifyingTest: false,
        certificateGenerationMode: MONTHLY,
        tradeName: 'nom',
        misc: 'test',
        expectedBillsCount: 1,
        prices: { global: 100, trainerFees: 20 },
      },
      {
        subProgram: subProgramId,
        type: INTRA_HOLDING,
        holding: holdingId,
        operationsRepresentative: operationsRepresentativeId,
        salesRepresentative: salesRepresentativeId,
        maxTrainees: 10,
        hasCertifyingTest: true,
        certificateGenerationMode: GLOBAL,
        tradeName: 'autre nom',
      },
      {
        subProgram: subProgramId,
        type: INTER_B2B,
        operationsRepresentative: operationsRepresentativeId,
        salesRepresentative: salesRepresentativeId,
        hasCertifyingTest: true,
        certificateGenerationMode: GLOBAL,
        tradeName: 'encore un autre nom',
      },
    ];

    createCourse.returns({ _id: new ObjectId() });

    await CourseHelper.uploadCollectiveCourseCSV(courseList, credentials);

    sinon.assert.calledWithExactly(
      createCourse.getCall(0),
      {
        subProgram: subProgramId,
        type: INTRA,
        companies: [companyId],
        operationsRepresentative: operationsRepresentativeId,
        salesRepresentative: salesRepresentativeId,
        maxTrainees: 8,
        hasCertifyingTest: false,
        certificateGenerationMode: MONTHLY,
        tradeName: 'nom',
        misc: 'test',
        expectedBillsCount: 1,
        prices: { global: 100, trainerFees: 20 },
      },
      credentials
    );
    sinon.assert.calledWithExactly(createCourse.getCall(1), courseList[1], credentials);
    sinon.assert.calledWithExactly(createCourse.getCall(2), courseList[2], credentials);
  });
});

describe('downloadAllDocuments', () => {
  let courseFindOne;
  let downloadFiles;
  let generateOfficialCompletionCertificatePdf;
  let generateBillPdf;
  let generateCreditNotePdf;
  let formatCourseForDocuments;
  let getAllAttendances;
  let generateZip;
  let getCompanyAtCourseRegistrationList;

  beforeEach(() => {
    courseFindOne = sinon.stub(Course, 'findOne');
    downloadFiles = sinon.stub(FileHelper, 'downloadFiles');
    generateOfficialCompletionCertificatePdf = sinon.stub(CourseHelper, 'generateOfficialCompletionCertificatePdf');
    generateBillPdf = sinon.stub(CourseBillHelper, 'generateBillPdf');
    generateCreditNotePdf = sinon.stub(CourseCreditNoteHelper, 'generateCreditNotePdf');
    generateZip = sinon.stub(ZipHelper, 'generateZip');
    formatCourseForDocuments = sinon.stub(CourseHelper, 'formatCourseForDocuments');
    getAllAttendances = sinon.stub(CourseHelper, 'getAllAttendances');
    getCompanyAtCourseRegistrationList = sinon.stub(CourseHistoriesHelper, 'getCompanyAtCourseRegistrationList');
  });
  afterEach(() => {
    courseFindOne.restore();
    downloadFiles.restore();
    generateOfficialCompletionCertificatePdf.restore();
    generateBillPdf.restore();
    generateCreditNotePdf.restore();
    generateZip.restore();
    formatCourseForDocuments.restore();
    getAllAttendances.restore();
    getCompanyAtCourseRegistrationList.restore();
  });

  it('should download all documents as rof', async () => {
    const credentials = { _id: new ObjectId(), role: { vendor: { name: TRAINING_ORGANISATION_MANAGER } } };
    const courseId = new ObjectId();
    const companyId = new ObjectId();
    const billIds = [new ObjectId(), new ObjectId()];
    const courseCreditNoteId = new ObjectId();
    const traineesIds = [new ObjectId(), new ObjectId()];
    const courseTrainees = { _id: courseId, trainees: traineesIds };
    const course = {
      _id: new ObjectId(),
      trainees: [{ _id: traineesIds[0] }, { _id: traineesIds[1] }],
      attendanceSheets: [
        { file: { link: '123' }, date: '2022-12-21T16:00:00.000Z' },
        { file: { link: '124' }, date: '2022-12-22T16:00:00.000Z' },
      ],
      bills: [
        { _id: billIds[0], companies: [{ _id: companyId }], courseCreditNote: { _id: courseCreditNoteId } },
        { _id: billIds[1], companies: [{ _id: companyId }] },
      ],
    };
    const attendances = [{ _id: new ObjectId() }, { _id: new ObjectId() }];

    courseFindOne.onCall(0).returns(SinonMongoose.stubChainedQueries(courseTrainees, ['lean']));
    courseFindOne.onCall(1).returns(SinonMongoose.stubChainedQueries(course));
    downloadFiles.returns([{ file: 'pdf_as_1', name: 'as_1' }, { file: 'pdf_as_2', name: 'as_2' }]);
    generateBillPdf.onCall(0).returns({ pdf: 'pdf_bill_1', billNumber: 'bill_1' });
    generateBillPdf.onCall(1).returns({ pdf: 'pdf_bill_2', billNumber: 'bill_2' });
    generateCreditNotePdf.returns({ pdf: 'pdf_credit_note_1', creditNoteNumber: 'credit_note_1' });
    getCompanyAtCourseRegistrationList.returns([
      { trainee: traineesIds[0], company: companyId },
      { trainee: traineesIds[1], company: companyId },
    ]);
    formatCourseForDocuments.returns({ _id: courseId });
    getAllAttendances.returns(attendances);
    generateOfficialCompletionCertificatePdf.onCall(0).returns({ file: 'pdf_certif_1', name: 'certif_1' });
    generateOfficialCompletionCertificatePdf.onCall(1).returns({ file: 'pdf_certif_2', name: 'certif_2' });
    generateZip.returns([
      { file: 'pdf_as_1', name: 'as_1' },
      { file: 'pdf_as_2', name: 'as_2' },
      { file: 'pdf_bill_1', name: 'bill_1' },
      { file: 'pdf_bill_2', name: 'bill_2' },
      { file: 'pdf_credit_note_1', name: 'credit_note_1' },
      { file: 'pdf_certif_1', name: 'certif_1' },
      { file: 'pdf_certif_2', name: 'certif_2' },
    ]);

    const result = await CourseHelper.downloadAllDocuments(courseId, credentials, { isClientInterface: false });
    expect(result).toEqual(
      [
        { file: 'pdf_as_1', name: 'as_1' },
        { file: 'pdf_as_2', name: 'as_2' },
        { file: 'pdf_bill_1', name: 'bill_1' },
        { file: 'pdf_bill_2', name: 'bill_2' },
        { file: 'pdf_credit_note_1', name: 'credit_note_1' },
        { file: 'pdf_certif_1', name: 'certif_1' },
        { file: 'pdf_certif_2', name: 'certif_2' },
      ]
    );

    SinonMongoose.calledWithExactly(
      courseFindOne,
      [{ query: 'findOne', args: [{ _id: courseId }, { trainees: 1 }] }, { query: 'lean' }],
      0
    );
    SinonMongoose.calledWithExactly(
      courseFindOne,
      [
        { query: 'findOne', args: [{ _id: courseId }] },
        {
          query: 'populate',
          args: [{
            path: 'slots',
            select: 'startDate endDate trainees trainers step',
            populate: { path: 'step', select: 'durationCountedPerTrainer' },
          }],
        },
        { query: 'populate', args: [{ path: 'trainees', select: 'identity' }] },
        {
          query: 'populate',
          args: [{
            path: 'subProgram',
            select: 'program steps',
            populate: [
              { path: 'program', select: 'learningGoals subPrograms' },
              {
                path: 'steps',
                select: 'type theoreticalDuration',
                match: { type: E_LEARNING },
                populate: {
                  path: 'activities',
                  populate: { path: 'activityHistories', match: { user: { $in: traineesIds } } },
                },
              },
            ],
          }],
        },
        { query: 'populate', args: [{ path: 'companies', select: 'name' }] },
        {
          query: 'populate',
          args: [{
            path: 'attendanceSheets',
            match: { 'file.link': { $exists: true } },
            options: { isVendorUser: true, requestingOwnInfos: false },
            populate: { path: 'trainee', select: 'identity' },
          }],
        },
        {
          query: 'populate',
          args: [{
            path: 'bills',
            match: { billedAt: { $exists: true } },
            options: { isVendorUser: true, requestingOwnInfos: false },
            populate: [
              { path: 'companies', select: 'name address' },
              { path: 'courseCreditNote', options: { isVendorUser: true, requestingOwnInfos: false } },
            ],
          }],
        },
        { query: 'lean' },
      ],
      1
    );
    sinon.assert.calledOnceWithExactly(
      downloadFiles,
      [{ link: '123', name: '21/12/2022' }, { link: '124', name: '22/12/2022' }]
    );
    sinon.assert.calledWithExactly(generateBillPdf.getCall(0), billIds[0], [companyId], credentials);
    sinon.assert.calledWithExactly(generateBillPdf.getCall(1), billIds[1], [companyId], credentials);
    sinon.assert.calledWithExactly(generateCreditNotePdf, courseCreditNoteId);
    sinon.assert.calledOnceWithExactly(formatCourseForDocuments, course, OFFICIAL);
    sinon.assert.calledWithExactly(
      generateOfficialCompletionCertificatePdf.getCall(0),
      { _id: courseId },
      attendances,
      { _id: traineesIds[0], company: companyId }
    );
    sinon.assert.calledWithExactly(
      generateOfficialCompletionCertificatePdf.getCall(1),
      { _id: courseId },
      attendances,
      { _id: traineesIds[1], company: companyId }
    );
    sinon.assert.calledOnceWithExactly(
      generateZip,
      'documents',
      [
        { file: 'pdf_as_1', name: 'as_1' },
        { file: 'pdf_as_2', name: 'as_2' },
        { file: 'pdf_bill_1', name: 'bill_1.pdf' },
        { file: 'pdf_bill_2', name: 'bill_2.pdf' },
        { file: 'pdf_credit_note_1', name: 'credit_note_1.pdf' },
        { file: 'pdf_certif_1', name: 'certif_1' },
        { file: 'pdf_certif_2', name: 'certif_2' },
      ]
    );
  });

  it('should download all documents as client_admin', async () => {
    const companyId = new ObjectId();
    const credentials = { _id: new ObjectId(), role: { client: { name: CLIENT_ADMIN } }, company: { _id: companyId } };
    const courseId = new ObjectId();
    const billIds = [new ObjectId(), new ObjectId()];
    const courseCreditNoteId = new ObjectId();
    const traineesIds = [new ObjectId(), new ObjectId(), new ObjectId()];
    const courseTrainees = { _id: courseId, trainees: traineesIds };
    const course = {
      _id: new ObjectId(),
      trainees: [{ _id: traineesIds[0] }, { _id: traineesIds[1] }, { _id: traineesIds[2] }],
      attendanceSheets: [
        { file: { link: '123' }, date: '2022-12-21T16:00:00.000Z' },
        { file: { link: '124' }, date: '2022-12-22T16:00:00.000Z' },
      ],
      bills: [
        { _id: billIds[0], companies: [{ _id: companyId }], courseCreditNote: { _id: courseCreditNoteId } },
        { _id: billIds[1], companies: [{ _id: companyId }] },
      ],
    };
    const attendances = [{ _id: new ObjectId() }, { _id: new ObjectId() }];

    courseFindOne.onCall(0).returns(SinonMongoose.stubChainedQueries(courseTrainees, ['lean']));
    courseFindOne.onCall(1).returns(SinonMongoose.stubChainedQueries(course));
    downloadFiles.returns([{ file: 'pdf_as_1', name: 'as_1' }, { file: 'pdf_as_2', name: 'as_2' }]);
    generateBillPdf.onCall(0).returns({ pdf: 'pdf_bill_1', billNumber: 'bill_1' });
    generateBillPdf.onCall(1).returns({ pdf: 'pdf_bill_2', billNumber: 'bill_2' });
    generateCreditNotePdf.returns({ pdf: 'pdf_credit_note_1', creditNoteNumber: 'credit_note_1' });
    getCompanyAtCourseRegistrationList.returns([
      { trainee: traineesIds[0], company: companyId },
      { trainee: traineesIds[1], company: companyId },
      { trainee: traineesIds[2], company: new ObjectId() },
    ]);
    formatCourseForDocuments.returns({ _id: courseId });
    getAllAttendances.returns(attendances);
    generateOfficialCompletionCertificatePdf.onCall(0).returns({ file: 'pdf_certif_1', name: 'certif_1' });
    generateOfficialCompletionCertificatePdf.onCall(1).returns({ file: 'pdf_certif_2', name: 'certif_2' });
    generateZip.returns([
      { file: 'pdf_as_1', name: 'as_1' },
      { file: 'pdf_as_2', name: 'as_2' },
      { file: 'pdf_bill_1', name: 'bill_1' },
      { file: 'pdf_bill_2', name: 'bill_2' },
      { file: 'pdf_credit_note_1', name: 'credit_note_1' },
      { file: 'pdf_certif_1', name: 'certif_1' },
      { file: 'pdf_certif_2', name: 'certif_2' },
    ]);

    const result = await CourseHelper.downloadAllDocuments(courseId, credentials, { isClientInterface: true });
    expect(result).toEqual(
      [
        { file: 'pdf_as_1', name: 'as_1' },
        { file: 'pdf_as_2', name: 'as_2' },
        { file: 'pdf_bill_1', name: 'bill_1' },
        { file: 'pdf_bill_2', name: 'bill_2' },
        { file: 'pdf_credit_note_1', name: 'credit_note_1' },
        { file: 'pdf_certif_1', name: 'certif_1' },
        { file: 'pdf_certif_2', name: 'certif_2' },
      ]
    );

    SinonMongoose.calledWithExactly(
      courseFindOne,
      [{ query: 'findOne', args: [{ _id: courseId }, { trainees: 1 }] }, { query: 'lean' }],
      0
    );

    SinonMongoose.calledWithExactly(
      courseFindOne,
      [
        { query: 'findOne', args: [{ _id: courseId }] },
        {
          query: 'populate',
          args: [{
            path: 'slots',
            select: 'startDate endDate trainees trainers step',
            populate: { path: 'step', select: 'durationCountedPerTrainer' },
          }],
        },
        { query: 'populate', args: [{ path: 'trainees', select: 'identity' }] },
        {
          query: 'populate',
          args: [{
            path: 'subProgram',
            select: 'program steps',
            populate: [
              { path: 'program', select: 'learningGoals subPrograms' },
              {
                path: 'steps',
                select: 'type theoreticalDuration',
                match: { type: E_LEARNING },
                populate: {
                  path: 'activities',
                  populate: { path: 'activityHistories', match: { user: { $in: traineesIds } } },
                },
              },
            ],
          }],
        },
        { query: 'populate', args: [{ path: 'companies', select: 'name', match: { _id: { $in: [companyId] } } }] },
        {
          query: 'populate',
          args: [{
            path: 'attendanceSheets',
            match: { 'file.link': { $exists: true }, companies: { $in: [companyId] } },
            options: { isVendorUser: false, requestingOwnInfos: true },
            populate: { path: 'trainee', select: 'identity' },
          }],
        },
        {
          query: 'populate',
          args: [{
            path: 'bills',
            match: { billedAt: { $exists: true }, companies: { $in: [companyId] } },
            options: { isVendorUser: false, requestingOwnInfos: true },
            populate: [
              { path: 'companies', select: 'name address' },
              { path: 'courseCreditNote', options: { isVendorUser: false, requestingOwnInfos: true } },
            ],
          }],
        },
        { query: 'lean' },
      ],
      1
    );
    sinon.assert.calledOnceWithExactly(
      downloadFiles,
      [{ link: '123', name: '21/12/2022' }, { link: '124', name: '22/12/2022' }]
    );
    sinon.assert.calledWithExactly(generateBillPdf.getCall(0), billIds[0], [companyId], credentials);
    sinon.assert.calledWithExactly(generateBillPdf.getCall(1), billIds[1], [companyId], credentials);
    sinon.assert.calledWithExactly(generateCreditNotePdf, courseCreditNoteId);
    sinon.assert.calledOnceWithExactly(formatCourseForDocuments, course, OFFICIAL);
    sinon.assert.calledWithExactly(
      generateOfficialCompletionCertificatePdf.getCall(0),
      { _id: courseId },
      attendances,
      { _id: traineesIds[0], company: companyId }
    );
    sinon.assert.calledWithExactly(
      generateOfficialCompletionCertificatePdf.getCall(1),
      { _id: courseId },
      attendances,
      { _id: traineesIds[1], company: companyId }
    );
    sinon.assert.calledOnceWithExactly(
      generateZip,
      'documents',
      [
        { file: 'pdf_as_1', name: 'as_1' },
        { file: 'pdf_as_2', name: 'as_2' },
        { file: 'pdf_bill_1', name: 'bill_1.pdf' },
        { file: 'pdf_bill_2', name: 'bill_2.pdf' },
        { file: 'pdf_credit_note_1', name: 'credit_note_1.pdf' },
        { file: 'pdf_certif_1', name: 'certif_1' },
        { file: 'pdf_certif_2', name: 'certif_2' },
      ]
    );
  });

  it('should download all documents as holding_admin', async () => {
    const companyId = new ObjectId();
    const otherCompanyId = new ObjectId();
    const credentials = {
      _id: new ObjectId(),
      role: { client: { name: CLIENT_ADMIN }, holding: { name: HOLDING_ADMIN } },
      holding: { companies: [otherCompanyId, companyId] },
      company: { _id: companyId },
    };
    const courseId = new ObjectId();
    const billIds = [new ObjectId(), new ObjectId()];
    const courseCreditNoteId = new ObjectId();
    const traineesIds = [new ObjectId(), new ObjectId(), new ObjectId()];
    const courseTrainees = { _id: courseId, trainees: traineesIds };
    const course = {
      _id: new ObjectId(),
      trainees: [{ _id: traineesIds[0] }, { _id: traineesIds[1] }, { _id: traineesIds[2] }],
      attendanceSheets: [
        { file: { link: '123' }, date: '2022-12-21T16:00:00.000Z' },
        { file: { link: '124' }, date: '2022-12-22T16:00:00.000Z' },
      ],
      bills: [
        { _id: billIds[0], companies: [{ _id: companyId }], courseCreditNote: { _id: courseCreditNoteId } },
        { _id: billIds[1], companies: [{ _id: companyId }] },
      ],
    };
    const attendances = [{ _id: new ObjectId() }, { _id: new ObjectId() }];

    courseFindOne.onCall(0).returns(SinonMongoose.stubChainedQueries(courseTrainees, ['lean']));
    courseFindOne.onCall(1).returns(SinonMongoose.stubChainedQueries(course));
    downloadFiles.returns([{ file: 'pdf_as_1', name: 'as_1' }, { file: 'pdf_as_2', name: 'as_2' }]);
    generateBillPdf.onCall(0).returns({ pdf: 'pdf_bill_1', billNumber: 'bill_1' });
    generateBillPdf.onCall(1).returns({ pdf: 'pdf_bill_2', billNumber: 'bill_2' });
    generateCreditNotePdf.returns({ pdf: 'pdf_credit_note_1', creditNoteNumber: 'credit_note_1' });
    getCompanyAtCourseRegistrationList.returns([
      { trainee: traineesIds[0], company: companyId },
      { trainee: traineesIds[1], company: otherCompanyId },
      { trainee: traineesIds[2], company: new ObjectId() },
    ]);
    formatCourseForDocuments.returns({ _id: courseId });
    getAllAttendances.returns(attendances);
    generateOfficialCompletionCertificatePdf.onCall(0).returns({ file: 'pdf_certif_1', name: 'certif_1' });
    generateOfficialCompletionCertificatePdf.onCall(1).returns({ file: 'pdf_certif_2', name: 'certif_2' });
    generateZip.returns([
      { file: 'pdf_as_1', name: 'as_1' },
      { file: 'pdf_as_2', name: 'as_2' },
      { file: 'pdf_bill_1', name: 'bill_1' },
      { file: 'pdf_bill_2', name: 'bill_2' },
      { file: 'pdf_credit_note_1', name: 'credit_note_1' },
      { file: 'pdf_certif_1', name: 'certif_1' },
      { file: 'pdf_certif_2', name: 'certif_2' },
    ]);

    const result = await CourseHelper.downloadAllDocuments(courseId, credentials, { isClientInterface: true });
    expect(result).toEqual(
      [
        { file: 'pdf_as_1', name: 'as_1' },
        { file: 'pdf_as_2', name: 'as_2' },
        { file: 'pdf_bill_1', name: 'bill_1' },
        { file: 'pdf_bill_2', name: 'bill_2' },
        { file: 'pdf_credit_note_1', name: 'credit_note_1' },
        { file: 'pdf_certif_1', name: 'certif_1' },
        { file: 'pdf_certif_2', name: 'certif_2' },
      ]
    );

    SinonMongoose.calledWithExactly(
      courseFindOne,
      [{ query: 'findOne', args: [{ _id: courseId }, { trainees: 1 }] }, { query: 'lean' }],
      0
    );

    SinonMongoose.calledWithExactly(
      courseFindOne,
      [
        { query: 'findOne', args: [{ _id: courseId }] },
        {
          query: 'populate',
          args: [{
            path: 'slots',
            select: 'startDate endDate trainees trainers step',
            populate: { path: 'step', select: 'durationCountedPerTrainer' },
          }],
        },
        { query: 'populate', args: [{ path: 'trainees', select: 'identity' }] },
        {
          query: 'populate',
          args: [{
            path: 'subProgram',
            select: 'program steps',
            populate: [
              { path: 'program', select: 'learningGoals subPrograms' },
              {
                path: 'steps',
                select: 'type theoreticalDuration',
                match: { type: E_LEARNING },
                populate: {
                  path: 'activities',
                  populate: { path: 'activityHistories', match: { user: { $in: traineesIds } } },
                },
              },
            ],
          }],
        },
        {
          query: 'populate',
          args: [{ path: 'companies', select: 'name', match: { _id: { $in: [otherCompanyId, companyId] } } }],
        },
        {
          query: 'populate',
          args: [{
            path: 'attendanceSheets',
            match: { 'file.link': { $exists: true }, companies: { $in: [otherCompanyId, companyId] } },
            options: { isVendorUser: false, requestingOwnInfos: true },
            populate: { path: 'trainee', select: 'identity' },
          }],
        },
        {
          query: 'populate',
          args: [{
            path: 'bills',
            match: { billedAt: { $exists: true }, companies: { $in: [otherCompanyId, companyId] } },
            options: { isVendorUser: false, requestingOwnInfos: true },
            populate: [
              { path: 'companies', select: 'name address' },
              { path: 'courseCreditNote', options: { isVendorUser: false, requestingOwnInfos: true } },
            ],
          }],
        },
        { query: 'lean' },
      ],
      1
    );
    sinon.assert.calledOnceWithExactly(
      downloadFiles,
      [{ link: '123', name: '21/12/2022' }, { link: '124', name: '22/12/2022' }]
    );
    sinon.assert.calledWithExactly(generateBillPdf.getCall(0), billIds[0], [companyId], credentials);
    sinon.assert.calledWithExactly(generateBillPdf.getCall(1), billIds[1], [companyId], credentials);
    sinon.assert.calledWithExactly(generateCreditNotePdf, courseCreditNoteId);
    sinon.assert.calledOnceWithExactly(formatCourseForDocuments, course, OFFICIAL);
    sinon.assert.calledWithExactly(
      generateOfficialCompletionCertificatePdf.getCall(0),
      { _id: courseId },
      attendances,
      { _id: traineesIds[0], company: companyId }
    );
    sinon.assert.calledWithExactly(
      generateOfficialCompletionCertificatePdf.getCall(1),
      { _id: courseId },
      attendances,
      { _id: traineesIds[1], company: otherCompanyId }
    );
    sinon.assert.calledOnceWithExactly(
      generateZip,
      'documents',
      [
        { file: 'pdf_as_1', name: 'as_1' },
        { file: 'pdf_as_2', name: 'as_2' },
        { file: 'pdf_bill_1', name: 'bill_1.pdf' },
        { file: 'pdf_bill_2', name: 'bill_2.pdf' },
        { file: 'pdf_credit_note_1', name: 'credit_note_1.pdf' },
        { file: 'pdf_certif_1', name: 'certif_1' },
        { file: 'pdf_certif_2', name: 'certif_2' },
      ]
    );
  });
});

describe('getTraineeDurations', () => {
  let findAttendance;
  let findActivityHistories;
  let getELearningDuration;

  beforeEach(() => {
    process.env.REAL_ELEARNING_DURATION_SUBPROGRAM_IDS = new ObjectId().toHexString();
    findAttendance = sinon.stub(Attendance, 'find');
    findActivityHistories = sinon.stub(ActivityHistory, 'find');
    getELearningDuration = sinon.stub(CourseHelper, 'getELearningDuration');
  });

  afterEach(() => {
    findAttendance.restore();
    findActivityHistories.restore();
    getELearningDuration.restore();
  });

  it('should return the slots with attendance on the period and the e-learning duration', async () => {
    const traineeId = new ObjectId();
    const activityId = new ObjectId();
    const slots = [
      { _id: new ObjectId(), startDate: '2025-02-10T08:00:00.000Z', endDate: '2025-02-10T10:00:00.000Z' },
      { _id: new ObjectId(), startDate: '2025-03-10T08:00:00.000Z', endDate: '2025-03-10T10:00:00.000Z' },
      { _id: new ObjectId(), startDate: '2025-03-11T08:00:00.000Z', endDate: '2025-03-11T10:00:00.000Z' },
    ];
    const course = {
      _id: new ObjectId(),
      slots,
      subProgram: {
        _id: new ObjectId(),
        steps: [{ type: 'e_learning', activities: [activityId] }, { type: 'on_site' }],
      },
    };
    const dates = { startDate: '2025-03-01T00:00:00.000Z', endDate: '2025-03-31T23:59:59.000Z' };
    const activityHistories = [{ _id: new ObjectId(), activity: activityId, user: traineeId }];
    const eLearningDuration = CompaniDuration({ minutes: 90 });

    findAttendance.returns(SinonMongoose.stubChainedQueries([{ courseSlot: slots[1]._id }], ['setOptions', 'lean']));
    findActivityHistories.returns(SinonMongoose.stubChainedQueries(activityHistories, ['lean']));
    getELearningDuration.returns(eLearningDuration);

    const result = await CourseHelper.getTraineeDurations(course, traineeId, dates);

    expect(result).toEqual({ slotsWithAttendance: [slots[1]], eLearningDuration });
    SinonMongoose.calledOnceWithExactly(
      findAttendance,
      [
        {
          query: 'find',
          args: [{ trainee: traineeId, courseSlot: { $in: [slots[1]._id, slots[2]._id] }, status: 'present' }],
        },
        { query: 'setOptions', args: [{ isVendorUser: true }] },
        { query: 'lean' },
      ]
    );
    SinonMongoose.calledOnceWithExactly(
      findActivityHistories,
      [{ query: 'find', args: [{ activity: { $in: [activityId] }, user: traineeId }] }, { query: 'lean' }]
    );
    sinon.assert.calledOnceWithExactly(
      getELearningDuration,
      [{ type: 'e_learning', activities: [{ _id: activityId, activityHistories }] }],
      traineeId,
      dates
    );
  });
});

describe('getCourseTrainerSalary', () => {
  const consultingProgramId = new ObjectId();
  const consultingBillingItemId = new ObjectId();
  const trainerSalaryItem = { billingItem: { _id: new ObjectId(), type: TRAINER_SALARY }, price: 40, count: 2 };
  const consultingItem = { billingItem: { _id: consultingBillingItemId, type: 'other' }, price: 300, count: 1 };

  beforeEach(() => {
    process.env.CONSULTING_PROGRAM_IDS = `${new ObjectId()},${consultingProgramId}`;
    process.env.CONSULTING_BILLING_ITEM = consultingBillingItemId.toHexString();
  });

  afterEach(() => {
    process.env.CONSULTING_PROGRAM_IDS = '';
    process.env.CONSULTING_BILLING_ITEM = '';
  });

  it('should return undefined if course has several trainers', () => {
    const course = { trainers: [{ _id: new ObjectId() }, { _id: new ObjectId() }] };

    const result = CourseHelper.getCourseTrainerSalary(course);

    expect(result).toBeUndefined();
  });

  it('should return trainer salary from course billingPurchaseList', () => {
    const course = {
      trainers: [{ _id: new ObjectId() }],
      subProgram: { program: { _id: new ObjectId() } },
      billingPurchaseList: [trainerSalaryItem],
    };

    const result = CourseHelper.getCourseTrainerSalary(course);

    expect(result).toEqual(80);
  });

  it('should return consulting billing item if no trainer salary and program is consulting', () => {
    const course = {
      trainers: [{ _id: new ObjectId() }],
      subProgram: { program: { _id: consultingProgramId } },
      billingPurchaseList: [consultingItem],
    };

    const result = CourseHelper.getCourseTrainerSalary(course);

    expect(result).toEqual(300);
  });

  it('should return undefined if no trainer salary and program is not consulting', () => {
    const course = {
      trainers: [{ _id: new ObjectId() }],
      subProgram: { program: { _id: new ObjectId() } },
      billingPurchaseList: [consultingItem],
    };

    const result = CourseHelper.getCourseTrainerSalary(course);

    expect(result).toBeUndefined();
  });

  it('should return undefined if no billing purchase list', () => {
    const course = { trainers: [{ _id: new ObjectId() }], subProgram: { program: { _id: consultingProgramId } } };

    const result = CourseHelper.getCourseTrainerSalary(course);

    expect(result).toBeUndefined();
  });
});

describe('listTrainersBilling', () => {
  let courseFind;
  let trainerBillFind;
  let courseSlotFind;

  beforeEach(() => {
    courseFind = sinon.stub(Course, 'find');
    trainerBillFind = sinon.stub(TrainerBill, 'find');
    courseSlotFind = sinon.stub(CourseSlot, 'find');
  });

  afterEach(() => {
    courseFind.restore();
    trainerBillFind.restore();
    courseSlotFind.restore();
  });

  it('should return an empty array if no course found', async () => {
    const trainerId = new ObjectId();
    courseFind.returns(SinonMongoose.stubChainedQueries([], ['populate', 'sort', 'lean']));

    const result = await CourseHelper.listTrainersBilling({ trainer: trainerId });

    expect(result).toEqual([]);
    sinon.assert.notCalled(trainerBillFind);
    sinon.assert.notCalled(courseSlotFind);
  });

  it('should return trainer with its courses and billing status', async () => {
    const trainerId = new ObjectId();
    const trainer = { _id: trainerId, identity: { firstname: 'Jean', lastname: 'Dupont' } };
    const courses = [
      { _id: new ObjectId(), trainers: [trainer], tradeName: 'prog' },
      {
        _id: new ObjectId(),
        trainers: [trainer],
        tradeName: 'prog',
        billingPurchaseList: [{ billingItem: { type: TRAINER_SALARY }, price: 40, count: 2 }],
      },
      {
        _id: new ObjectId(),
        trainers: [trainer],
        tradeName: 'prog',
        billingPurchaseList: [{ billingItem: { type: TRAINER_SALARY }, price: 100, count: 1 }],
      },
      {
        _id: new ObjectId(),
        trainers: [trainer],
        tradeName: 'prog',
        billingPurchaseList: [{ billingItem: { type: TRAINER_SALARY }, price: 40, count: 2 }],
      },
    ];
    const trainerBills = [
      {
        course: courses[1]._id,
        trainer: trainerId,
        amount: 40,
        payment: { status: 'pending' },
        submittedAt: '2024-01-01T08:00:00.000Z',
      },
      {
        course: courses[2]._id,
        trainer: trainerId,
        amount: 100,
        payment: { status: 'pending' },
        submittedAt: '2024-01-01T08:00:00.000Z',
      },
      {
        course: courses[3]._id,
        trainer: trainerId,
        amount: 60,
        payment: { status: 'paid' },
        submittedAt: '2024-01-01T08:00:00.000Z',
      },
      {
        course: courses[3]._id,
        trainer: trainerId,
        amount: 40,
        payment: { status: 'paid' },
        submittedAt: '2024-01-01T08:00:00.000Z',
      },
    ];

    courseFind.returns(SinonMongoose.stubChainedQueries(courses, ['populate', 'sort', 'lean']));
    trainerBillFind.returns(SinonMongoose.stubChainedQueries(trainerBills, ['populate', 'lean']));

    const result = await CourseHelper.listTrainersBilling({ trainer: trainerId });

    expect(result).toEqual([{
      ...trainer,
      courses: [
        { ...courses[0], invoicedAmount: 0, paidAmount: 0, status: 'not_invoiced' },
        {
          ...omit(courses[1], ['billingPurchaseList']),
          plannedSalary: 80,
          invoicedAmount: 40,
          paidAmount: 0,
          status: 'partially_invoiced',
        },
        {
          ...omit(courses[2], ['billingPurchaseList']),
          plannedSalary: 100,
          invoicedAmount: 100,
          paidAmount: 0,
          status: 'invoiced',
          billsSubmissionDates: ['2024-01-01T08:00:00.000Z'],
        },
        {
          ...omit(courses[3], ['billingPurchaseList']),
          plannedSalary: 80,
          invoicedAmount: 100,
          paidAmount: 100,
          status: 'paid',
        },
      ],
    }]);
    SinonMongoose.calledOnceWithExactly(
      courseFind,
      [
        {
          query: 'find',
          args: [
            { trainers: trainerId, type: { $nin: ['single', 'inter_b2c'] } },
            { trainers: 1, createdAt: 1, billingPurchaseList: 1, type: 1, misc: 1, tradeName: 1, archivedAt: 1 },
          ],
        },
        { query: 'populate', args: [{ path: 'companies', select: 'name' }] },
        {
          query: 'populate',
          args: [{ path: 'subProgram', select: 'program', populate: { path: 'program', select: 'name' } }],
        },
        { query: 'populate', args: [{ path: 'trainers', select: 'identity' }] },
        { query: 'populate', args: [{ path: 'billingPurchaseList.billingItem', select: 'type' }] },
        { query: 'sort', args: [{ createdAt: -1 }] },
        { query: 'lean' },
      ]
    );
    SinonMongoose.calledOnceWithExactly(
      trainerBillFind,
      [
        {
          query: 'find',
          args: [
            { course: { $in: courses.map(c => c._id) }, trainer: trainerId },
            { course: 1, amount: 1, trainer: 1, submittedAt: 1 },
          ],
        },
        { query: 'populate', args: [{ path: 'payment', select: 'status' }] },
        { query: 'lean' },
      ]
    );
    sinon.assert.notCalled(courseSlotFind);
  });

  it('should consider courses archived before trainer payments start as paid', async () => {
    const trainerId = new ObjectId();
    const trainer = { _id: trainerId, identity: { firstname: 'Jean', lastname: 'Dupont' } };
    const billingPurchaseList = [{ billingItem: { type: TRAINER_SALARY }, price: 100, count: 1 }];
    const courses = [
      {
        _id: new ObjectId(),
        trainers: [trainer],
        tradeName: 'archived before',
        billingPurchaseList,
        archivedAt: '2026-08-31T21:00:00.000Z',
      },
      {
        _id: new ObjectId(),
        trainers: [trainer],
        tradeName: 'archived after with bill',
        billingPurchaseList,
        archivedAt: '2026-09-01T08:00:00.000Z',
      },
      {
        _id: new ObjectId(),
        trainers: [trainer],
        tradeName: 'archived on september 1st',
        billingPurchaseList,
        archivedAt: '2026-08-31T22:00:00.000Z',
      },
      { _id: new ObjectId(), trainers: [trainer], tradeName: 'not archived', billingPurchaseList },
    ];
    const trainerBills = [
      {
        course: courses[1]._id,
        trainer: trainerId,
        amount: 40,
        payment: { status: 'pending' },
        submittedAt: '2024-01-01T08:00:00.000Z',
      },
    ];

    courseFind.returns(SinonMongoose.stubChainedQueries(courses, ['populate', 'sort', 'lean']));
    trainerBillFind.returns(SinonMongoose.stubChainedQueries(trainerBills, ['populate', 'lean']));

    const result = await CourseHelper.listTrainersBilling({ trainer: trainerId });

    expect(result).toEqual([{
      ...trainer,
      courses: [
        {
          ...omit(courses[0], ['billingPurchaseList', 'archivedAt']),
          plannedSalary: 100,
          invoicedAmount: 0,
          paidAmount: 0,
          status: 'paid',
        },
        {
          ...omit(courses[1], ['billingPurchaseList', 'archivedAt']),
          plannedSalary: 100,
          invoicedAmount: 40,
          paidAmount: 0,
          status: 'partially_invoiced',
        },
        {
          ...omit(courses[2], ['billingPurchaseList', 'archivedAt']),
          plannedSalary: 100,
          invoicedAmount: 0,
          paidAmount: 0,
          status: 'not_invoiced',
        },
        {
          ...omit(courses[3], ['billingPurchaseList']),
          plannedSalary: 100,
          invoicedAmount: 0,
          paidAmount: 0,
          status: 'not_invoiced',
        },
      ],
    }]);
    sinon.assert.notCalled(courseSlotFind);
  });

  it('should only return courses with slots or trainer bills in period', async () => {
    const trainerId = new ObjectId();
    const trainer = { _id: trainerId, identity: { firstname: 'Jean', lastname: 'Dupont' } };
    const query = { trainer: trainerId, startDate: '2024-02-01T00:00:00.000Z', endDate: '2024-02-29T23:59:59.999Z' };
    const courses = [
      {
        _id: new ObjectId(),
        trainers: [trainer],
        tradeName: 'prog',
        billingPurchaseList: [{ billingItem: { type: TRAINER_SALARY }, price: 100, count: 1 }],
      },
      { _id: new ObjectId(), trainers: [trainer], tradeName: 'prog 2' },
    ];
    const courseSlotsInPeriod = [
      {
        course: courses[0]._id,
        startDate: '2024-02-01T08:00:00.000Z',
        endDate: '2024-02-01T10:00:00.000Z',
        trainers: [trainerId],
      },
      { course: courses[0]._id, startDate: '2024-02-06T08:00:00.000Z', endDate: '2024-02-06T10:00:00.000Z' },
    ];
    const trainerBillsInPeriod = [
      { course: courses[1]._id, submittedAt: '2024-02-15T08:00:00.000Z', trainer: trainerId, amount: 100 },
    ];

    courseSlotFind.onCall(0).returns(SinonMongoose.stubChainedQueries(courseSlotsInPeriod, ['lean']));
    trainerBillFind.onCall(0).returns(SinonMongoose.stubChainedQueries(trainerBillsInPeriod, ['lean']));
    courseFind.returns(SinonMongoose.stubChainedQueries(courses, ['populate', 'sort', 'lean']));
    trainerBillFind.onCall(1).returns(SinonMongoose.stubChainedQueries([]));

    const result = await CourseHelper.listTrainersBilling(query);

    expect(result).toEqual([{
      ...trainer,
      courses: [
        {
          ...omit(courses[0], ['billingPurchaseList']),
          plannedSalary: 100,
          invoicedAmount: 0,
          paidAmount: 0,
          status: 'not_invoiced',
        },
        { ...courses[1], invoicedAmount: 0, paidAmount: 0, status: 'not_invoiced' },
      ],
    }]);
    SinonMongoose.calledWithExactly(
      courseSlotFind,
      [
        {
          query: 'find',
          args: [
            { startDate: { $gte: query.startDate }, endDate: { $lte: query.endDate } },
            { course: 1 },
          ],
        },
        { query: 'lean' },
      ],
      0
    );
    SinonMongoose.calledWithExactly(
      trainerBillFind,
      [
        {
          query: 'find',
          args: [
            { submittedAt: { $gte: query.startDate, $lte: query.endDate }, course: { $exists: true } },
            { course: 1 },
          ],
        },
        { query: 'lean' },
      ],
      0
    );
    SinonMongoose.calledOnceWithExactly(
      courseFind,
      [
        {
          query: 'find',
          args: [
            {
              _id: { $in: [courses[0]._id, courses[1]._id] },
              trainers: trainerId,
              type: { $nin: ['single', 'inter_b2c'] },
            },
            { trainers: 1, createdAt: 1, billingPurchaseList: 1, type: 1, misc: 1, tradeName: 1, archivedAt: 1 },
          ],
        },
        { query: 'populate', args: [{ path: 'companies', select: 'name' }] },
        {
          query: 'populate',
          args: [{ path: 'subProgram', select: 'program', populate: { path: 'program', select: 'name' } }],
        },
        { query: 'populate', args: [{ path: 'trainers', select: 'identity' }] },
        { query: 'populate', args: [{ path: 'billingPurchaseList.billingItem', select: 'type' }] },
        { query: 'sort', args: [{ createdAt: -1 }] },
        { query: 'lean' },
      ]
    );
    SinonMongoose.calledWithExactly(
      trainerBillFind,
      [
        {
          query: 'find',
          args: [
            { course: { $in: [courses[0]._id, courses[1]._id] }, trainer: trainerId },
            { course: 1, amount: 1, trainer: 1, submittedAt: 1 },
          ],
        },
        { query: 'populate', args: [{ path: 'payment', select: 'status' }] },
        { query: 'lean' },
      ],
      1
    );
  });

  it('should return all trainers without planned salary for courses with several trainers', async () => {
    const firstTrainerId = new ObjectId();
    const secondTrainerId = new ObjectId();
    const firstTrainer = { _id: firstTrainerId, identity: { firstname: 'Jean', lastname: 'Dupont' } };
    const secondTrainer = { _id: secondTrainerId, identity: { firstname: 'Paul', lastname: 'Martin' } };
    const courses = [
      {
        _id: new ObjectId(),
        trainers: [firstTrainer, secondTrainer],
        tradeName: 'prog',
        billingPurchaseList: [{ billingItem: { type: TRAINER_SALARY }, price: 40, count: 2 }],
      },
      {
        _id: new ObjectId(),
        trainers: [secondTrainer],
        tradeName: 'prog',
        billingPurchaseList: [{ billingItem: { type: TRAINER_SALARY }, price: 100, count: 1 }],
      },
    ];
    const trainerBills = [
      {
        course: courses[0]._id,
        trainer: firstTrainerId,
        amount: 100,
        payment: { status: 'paid' },
        submittedAt: '2024-01-01T08:00:00.000Z',
      },
      {
        course: courses[0]._id,
        trainer: secondTrainerId,
        amount: 40,
        payment: { status: 'pending' },
        submittedAt: '2024-01-01T08:00:00.000Z',
      },
      {
        course: courses[1]._id,
        trainer: secondTrainerId,
        amount: 100,
        payment: { status: 'pending' },
        submittedAt: '2024-01-01T08:00:00.000Z',
      },
    ];

    courseFind.returns(SinonMongoose.stubChainedQueries(courses, ['populate', 'sort', 'lean']));
    trainerBillFind.returns(SinonMongoose.stubChainedQueries(trainerBills, ['populate', 'lean']));
    courseSlotFind.returns(SinonMongoose.stubChainedQueries([], ['lean']));

    const result = await CourseHelper.listTrainersBilling({});

    expect(result).toEqual([
      {
        ...firstTrainer,
        courses: [
          { ...omit(courses[0], ['billingPurchaseList']), invoicedAmount: 100, paidAmount: 100, status: 'paid' },
        ],
      },
      {
        ...secondTrainer,
        courses: [
          {
            ...omit(courses[0], ['billingPurchaseList']),
            invoicedAmount: 40,
            paidAmount: 0,
            status: 'invoiced',
            billsSubmissionDates: ['2024-01-01T08:00:00.000Z'],
          },
          {
            ...omit(courses[1], ['billingPurchaseList']),
            plannedSalary: 100,
            invoicedAmount: 100,
            paidAmount: 0,
            status: 'invoiced',
            billsSubmissionDates: ['2024-01-01T08:00:00.000Z'],
          },
        ],
      },
    ]);
    SinonMongoose.calledOnceWithExactly(
      courseFind,
      [
        {
          query: 'find',
          args: [
            { 'trainers.0': { $exists: true }, type: { $nin: ['single', 'inter_b2c'] } },
            { trainers: 1, createdAt: 1, billingPurchaseList: 1, type: 1, misc: 1, tradeName: 1, archivedAt: 1 },
          ],
        },
        { query: 'populate', args: [{ path: 'companies', select: 'name' }] },
        {
          query: 'populate',
          args: [{ path: 'subProgram', select: 'program', populate: { path: 'program', select: 'name' } }],
        },
        { query: 'populate', args: [{ path: 'trainers', select: 'identity' }] },
        { query: 'populate', args: [{ path: 'billingPurchaseList.billingItem', select: 'type' }] },
        { query: 'sort', args: [{ createdAt: -1 }] },
        { query: 'lean' },
      ]
    );
    SinonMongoose.calledOnceWithExactly(
      trainerBillFind,
      [
        {
          query: 'find',
          args: [{ course: { $in: courses.map(c => c._id) } }, { course: 1, amount: 1, trainer: 1, submittedAt: 1 }],
        },
        { query: 'populate', args: [{ path: 'payment', select: 'status' }] },
        { query: 'lean' },
      ]
    );
    sinon.assert.notCalled(courseSlotFind);
  });
});
