const Boom = require('@hapi/boom');
const compact = require('lodash/compact');
const get = require('lodash/get');
const has = require('lodash/has');
const pick = require('lodash/pick');
const isEqual = require('lodash/isEqual');
const { isObjectIdOrHexString } = require('mongoose');
const Attendance = require('../../models/Attendance');
const Course = require('../../models/Course');
const User = require('../../models/User');
const Company = require('../../models/Company');
const CourseSlot = require('../../models/CourseSlot');
const CompletionCertificate = require('../../models/CompletionCertificate');
const CompanyHolding = require('../../models/CompanyHolding');
const CourseBill = require('../../models/CourseBill');
const CourseBillingItem = require('../../models/CourseBillingItem');
const AttendanceSheet = require('../../models/AttendanceSheet');
const Role = require('../../models/Role');
const SubProgram = require('../../models/SubProgram');
const StudyTrack = require('../../models/StudyTrack');
const Holding = require('../../models/Holding');
const TrainerMission = require('../../models/TrainerMission');
const UserCompany = require('../../models/UserCompany');
const {
  TRAINER,
  INTRA,
  INTER_B2B,
  VENDOR_ADMIN,
  CLIENT_ADMIN,
  COACH,
  TRAINING_ORGANISATION_MANAGER,
  STRICTLY_E_LEARNING,
  BLENDED,
  MOBILE,
  OTHER,
  OPERATIONS,
  CONVOCATION,
  COURSE,
  TRAINER_SALARY,
  TRAINEE,
  PEDAGOGY,
  PUBLISHED,
  HOLDING_ADMIN,
  INTRA_HOLDING,
  ALL_WORD,
  PDF,
  OFFICIAL,
  MONTHLY,
  GLOBAL,
  SINGLE,
} = require('../../helpers/constants');
const translate = require('../../helpers/translate');
const UtilsHelper = require('../../helpers/utils');
const NumbersHelper = require('../../helpers/numbers');
const CourseHistoriesHelper = require('../../helpers/courseHistories');
const { CompaniDate } = require('../../helpers/dates/companiDates');
const UserCompaniesHelper = require('../../helpers/userCompanies');
const { checkVendorUserExistsAndHasRightRole } = require('./utils');
const {
  EMAIL_VALIDATION,
  COUNTRY_CODE_VALIDATION,
  PHONE_VALIDATION,
  SUFFIX_EMAIL_VALIDATION,
} = require('../../models/utils');

const { language } = translate;

exports.checkAuthorization = (credentials, courseTrainerIds, companies, holding = null) => {
  const userVendorRole = get(credentials, 'role.vendor.name');
  const userClientRole = get(credentials, 'role.client.name');
  const userHoldingRole = get(credentials, 'role.holding.name');
  const userId = get(credentials, '_id');

  const isAdminVendor = userVendorRole === VENDOR_ADMIN;
  const isTOM = userVendorRole === TRAINING_ORGANISATION_MANAGER;
  const isTrainerAndAuthorized = userVendorRole === TRAINER && UtilsHelper.doesArrayIncludeId(courseTrainerIds, userId);

  const hasAccessToHolding = UtilsHelper.areObjectIdsEquals(holding, get(credentials, 'holding._id'));
  const hasAccessToCompany = companies.some(company => UtilsHelper.hasUserAccessToCompany(credentials, company));
  const isHoldingAndAuthorized = userHoldingRole === HOLDING_ADMIN && hasAccessToHolding;
  const isClientAndAuthorized = [CLIENT_ADMIN, COACH].includes(userClientRole) && hasAccessToCompany;

  if (!isAdminVendor && !isTOM && !isTrainerAndAuthorized && !isClientAndAuthorized && !isHoldingAndAuthorized) {
    throw Boom.forbidden();
  }
};

exports.checkCompanyRepresentativeExists = async (req, course, isRofOrAdmin) => {
  const { credentials } = req.auth;
  if (course.type === INTER_B2B) throw Boom.forbidden();
  const isIntraHoldingCourse = course.type === INTRA_HOLDING;
  const isIntraOrSingleCourse = [INTRA, SINGLE].includes(course.type);
  const isHoldingAdmin = get(req, 'auth.credentials.role.holding.name') === HOLDING_ADMIN;
  const hasAccessToCompany = course.companies.some(c => UtilsHelper.hasUserAccessToCompany(credentials, c));
  if (isIntraHoldingCourse && !(isRofOrAdmin || isHoldingAdmin)) throw Boom.forbidden();
  if (isIntraOrSingleCourse && !isRofOrAdmin && !hasAccessToCompany) throw Boom.forbidden();

  const companyRepresentative = await User
    .findOne({ _id: req.payload.companyRepresentative }, { role: 1 })
    .populate({ path: 'company' })
    .populate({ path: 'holding' })
    .lean({ autopopulate: true });

  if (![COACH, CLIENT_ADMIN].includes(get(companyRepresentative, 'role.client.name'))) throw Boom.forbidden();

  const companyRepIsNotFromIntraOrSingleCourseCompany = [INTRA, SINGLE].includes(course.type) &&
  !UtilsHelper.areObjectIdsEquals(companyRepresentative.company, course.companies[0]);
  if (companyRepIsNotFromIntraOrSingleCourseCompany) {
    if (get(companyRepresentative, 'role.holding.name') !== HOLDING_ADMIN) throw Boom.forbidden();

    const companyRepresentativeHolding = await CompanyHolding
      .findOne({ company: companyRepresentative.company })
      .lean();
    const courseCompanyHolding = await CompanyHolding.findOne({ company: course.companies[0] }).lean();

    if (!UtilsHelper.areObjectIdsEquals(companyRepresentativeHolding.holding, courseCompanyHolding.holding)) {
      throw Boom.notFound();
    }
  } else if (course.type === INTRA_HOLDING) {
    const hasCompRepHoldingAdminRole = [HOLDING_ADMIN].includes(get(companyRepresentative, 'role.holding.name'));
    const isCompRepFromCourseHolding = UtilsHelper.areObjectIdsEquals(companyRepresentative.holding, course.holding);
    if (!(hasCompRepHoldingAdminRole && isCompRepFromCourseHolding)) throw Boom.forbidden();
  }

  return null;
};

exports.checkContact = (req, course, isRofOrAdmin) => {
  const isCompanyRepContactAndUpdated = !!get(req, 'payload.companyRepresentative') &&
    UtilsHelper.areObjectIdsEquals(course.companyRepresentative, get(course, 'contact._id'));
  if (!isRofOrAdmin && !isCompanyRepContactAndUpdated) throw Boom.forbidden();

  const payloadInterlocutors = pick(req.payload, ['operationsRepresentative', 'trainer', 'companyRepresentative']);
  const courseInterlocutors = pick(course, ['operationsRepresentative', 'trainers', 'companyRepresentative']);
  const interlocutors = { ...courseInterlocutors, ...payloadInterlocutors };
  const interlocutorIds = Object.values(interlocutors).flat();

  if (!UtilsHelper.doesArrayIncludeId(interlocutorIds, req.payload.contact)) throw Boom.forbidden();
};

exports.authorizeCourseCreation = async (req) => {
  await checkVendorUserExistsAndHasRightRole(req.payload.operationsRepresentative, true);

  const subProgram = await SubProgram
    .findOne({ _id: req.payload.subProgram })
    .populate({ path: 'steps', select: 'type' })
    .lean({ virtuals: true });

  if (!subProgram) throw Boom.notFound();
  if (subProgram.status !== PUBLISHED || subProgram.isStrictlyELearning) throw Boom.forbidden();

  if (get(req, 'payload.company')) {
    const { company } = req.payload;

    const companyExists = await Company.countDocuments({ _id: company });
    if (!companyExists) throw Boom.notFound();
  } else if (get(req, 'payload.holding')) {
    const { holding } = req.payload;

    const holdingExists = await Holding.countDocuments({ _id: holding });
    if (!holdingExists) throw Boom.notFound();
  }

  if (get(req, 'payload.salesRepresentative')) {
    await checkVendorUserExistsAndHasRightRole(req.payload.salesRepresentative, true);
  }

  if (get(req, 'payload.trainee')) {
    const isTraineeExists = await UserCompany.countDocuments({
      user: req.payload.trainee,
      $or: [{ endDate: { $gt: CompaniDate().toISO() } }, { endDate: { $exists: false } }],
    });
    if (!isTraineeExists) throw Boom.notFound();
  }

  return null;
};

exports.authorizeGetDocuments = async (req) => {
  const { credentials } = req.auth;

  const course = await Course
    .findOne({ _id: req.params._id }, { trainees: 1, companies: 1, trainers: 1, type: 1, holding: 1 })
    .lean();
  if (!course) throw Boom.notFound();

  const isTrainee = UtilsHelper.doesArrayIncludeId(course.trainees, get(credentials, '_id'));
  if (isTrainee && (get(req, 'query.origin') === MOBILE || get(req, 'query.format') === PDF)) return null;

  const courseTrainerId = get(course, 'trainers') || [];
  const holding = course.type === INTRA_HOLDING ? course.holding : null;
  this.checkAuthorization(credentials, courseTrainerId, course.companies, holding);

  return null;
};

exports.authorizeGetCompletionCertificates = async (req) => {
  const { auth, query: { format, type } } = req;

  const userVendorRole = get(auth, 'credentials.role.vendor.name');
  const isRofOrAdmin = [TRAINING_ORGANISATION_MANAGER, VENDOR_ADMIN].includes(userVendorRole);

  const userClientRole = get(auth, 'credentials.role.client.name');
  const isCoachOrAdmin = [COACH, CLIENT_ADMIN].includes(userClientRole);

  if (format === ALL_WORD && !isRofOrAdmin) throw Boom.forbidden();
  if (type === OFFICIAL && !isRofOrAdmin && !isCoachOrAdmin) throw Boom.forbidden();

  const courseSlots = await CourseSlot
    .find({ course: req.params._id, endDate: { $lte: CompaniDate().toISO() } })
    .lean();

  const course = await Course.findOne({ _id: req.params._id }, { trainees: 1 }).lean();

  const courseTrainees = format === PDF ? [auth.credentials._id] : course.trainees;

  const expectedAttendances = courseSlots.reduce((acc, slot) => {
    if (format === PDF) {
      if (!slot.trainees || UtilsHelper.doesArrayIncludeId(slot.trainees, auth.credentials._id)) return acc + 1;
      return acc;
    }
    if (slot.trainees) return acc + slot.trainees.length;
    return acc + courseTrainees.length;
  }, 0);

  const attendances = await Attendance
    .countDocuments({ courseSlot: { $in: courseSlots.map(s => s._id) }, trainee: { $in: courseTrainees } });

  if (attendances !== expectedAttendances) throw Boom.forbidden(translate[language].someAttendancesAreEmpty);

  return null;
};

const checkCertification = async (payload, course, isRofOrAdmin) => {
  if (has(payload, 'hasCertifyingTest')) {
    if (!isRofOrAdmin) throw Boom.forbidden();
    const certifiedTraineesCount = get(payload, 'certifiedTrainees.length') ||
      get(course, 'certifiedTrainees.length');
    if (certifiedTraineesCount && !payload.hasCertifyingTest) throw Boom.conflict();
  }

  if (get(payload, 'certifiedTrainees')) {
    if (!isRofOrAdmin) throw Boom.forbidden();

    const doesCourseHaveCertification = course.hasCertifyingTest || payload.hasCertifyingTest;
    if (!doesCourseHaveCertification) throw Boom.conflict();

    const areEveryTraineeInCourse = payload.certifiedTrainees
      .every(trainee => UtilsHelper.doesArrayIncludeId(course.trainees, trainee));
    if (!areEveryTraineeInCourse) throw Boom.notFound();
  }
};

const checkInterlocutors = async (payload, course, isRofOrAdmin, req) => {
  if (get(payload, 'operationsRepresentative')) {
    await checkVendorUserExistsAndHasRightRole(payload.operationsRepresentative, isRofOrAdmin);
  }

  if (get(payload, 'companyRepresentative')) {
    await this.checkCompanyRepresentativeExists(req, course, isRofOrAdmin);
  }

  if (get(payload, 'contact')) this.checkContact(req, course, isRofOrAdmin);

  if (get(payload, 'salesRepresentative')) {
    await checkVendorUserExistsAndHasRightRole(payload.salesRepresentative, isRofOrAdmin);
  }
};

exports.authorizeCourseEdit = async (req) => {
  try {
    const { auth: { credentials }, payload, params } = req;
    const course = await Course
      .findOne({ _id: params._id })
      .populate({ path: 'slots', select: 'startDate endDate' })
      .populate({ path: 'slotsToPlan' })
      .populate({ path: 'contact' })
      .lean();
    if (!course) throw Boom.notFound();

    const userVendorRole = get(credentials, 'role.vendor.name');
    const isRofOrAdmin = [TRAINING_ORGANISATION_MANAGER, VENDOR_ADMIN].includes(userVendorRole);

    const unarchiveCourse = has(payload, 'archivedAt') && payload.archivedAt === '';
    if (course.archivedAt && !unarchiveCourse) throw Boom.forbidden();

    const courseTrainerIds = get(course, 'trainers', []);
    const companies = [INTRA, INTRA_HOLDING, SINGLE].includes(course.type) ? course.companies : [];
    const holding = course.type === INTRA_HOLDING ? course.holding : null;
    this.checkAuthorization(credentials, courseTrainerIds, companies, holding);

    await checkCertification(payload, course, isRofOrAdmin);

    await checkInterlocutors(payload, course, isRofOrAdmin, req);

    if (get(payload, 'maxTrainees')) {
      if (!isRofOrAdmin) throw Boom.forbidden();
      if (course.type === INTER_B2B) throw Boom.badRequest();
      if (payload.maxTrainees < course.trainees.length) {
        throw Boom.forbidden(translate[language].maxTraineesSmallerThanRegistered);
      }
    }

    if (has(payload, 'expectedBillsCount')) {
      if (!isRofOrAdmin) throw Boom.forbidden();
      if (![INTRA, SINGLE].includes(course.type)) throw Boom.badRequest();

      const courseBills = await CourseBill.find({ course: course._id }, { courseCreditNote: 1 })
        .populate({ path: 'courseCreditNote', options: { isVendorUser: true } })
        .setOptions({ isVendorUser: true })
        .lean();

      const courseBillsWithoutCreditNote = courseBills.filter(cb => !cb.courseCreditNote);
      if (courseBillsWithoutCreditNote.length > payload.expectedBillsCount) throw Boom.conflict();
    }

    if (has(payload, 'prices')) {
      const { global, company } = payload.prices;
      if (!isRofOrAdmin) throw Boom.forbidden();

      const courseBills = await CourseBill.countDocuments({ course: course._id, companies: company });

      if (courseBills && course.type !== SINGLE) throw Boom.forbidden();

      const globalPriceExist = global ||
        (course.prices && course.prices.find(p => UtilsHelper.areObjectIdsEquals(p.company, company)).global);
      if (has(payload, 'prices.trainerFees') && !globalPriceExist) throw Boom.forbidden();

      if (!UtilsHelper.doesArrayIncludeId(course.companies, company)) throw Boom.forbidden();
    }

    const archivedAt = get(req, 'payload.archivedAt');
    if (archivedAt || unarchiveCourse) {
      if (!isRofOrAdmin) return Boom.forbidden();

      if (course.format !== BLENDED) return Boom.forbidden();
      if (unarchiveCourse && !course.archivedAt) throw Boom.conflict();
    }

    if (get(req, 'payload.estimatedStartDate') && (course.slots.length || !isRofOrAdmin)) return Boom.forbidden();

    return null;
  } catch (e) {
    req.log('error', e);
    return Boom.isBoom(e) ? e : Boom.badImplementation(e);
  }
};

const authorizeGetListForOperations = (credentials, query) => {
  if (query.holding) {
    if (!get(credentials, 'holding._id') || !UtilsHelper.areObjectIdsEquals(credentials.holding._id, query.holding)) {
      throw Boom.forbidden();
    }
  } else {
    this.checkAuthorization(credentials, [query.trainer], [query.company]);
  }

  return null;
};

const authorizeGetListForPedagogy = async (credentials, query) => {
  const loggedUserCompany = get(credentials, 'company._id');
  const loggedUserVendorRole = get(credentials, 'role.vendor.name');
  const loggedUserClientRole = get(credentials, 'role.client.name');
  const loggedUserHolding = get(credentials, 'holding._id');

  if (!query.trainee) return null;

  const trainee = await User.findOne({ _id: query.trainee }).populate({ path: 'company' }).lean();
  if (!trainee) return Boom.notFound();

  const isRofOrAdmin = [VENDOR_ADMIN, TRAINING_ORGANISATION_MANAGER].includes(loggedUserVendorRole);
  if (isRofOrAdmin) return null;

  const hasLoggedUserAccessToTrainee = UtilsHelper.hasUserAccessToCompany(credentials, trainee.company._id);
  const isAllowedToAccessQuery = query.company
    ? UtilsHelper.areObjectIdsEquals(loggedUserCompany, query.company)
    : UtilsHelper.areObjectIdsEquals(loggedUserHolding, query.holding);
  const isCoachOrAdmin = [COACH, CLIENT_ADMIN].includes(loggedUserClientRole);
  if (!(isCoachOrAdmin && isAllowedToAccessQuery && hasLoggedUserAccessToTrainee)) throw Boom.forbidden();

  return null;
};

exports.authorizeGetList = async (req) => {
  const { credentials } = req.auth;
  const { action, format } = req.query;

  if (has(req.query, 'isArchived') && format !== BLENDED) throw Boom.badRequest();

  if (action === OPERATIONS) return authorizeGetListForOperations(credentials, req.query);

  return authorizeGetListForPedagogy(credentials, req.query);
};

exports.authorizeTraineeAddition = async (req) => {
  try {
    const { payload } = req;
    const course = await Course
      .findOne(
        { _id: req.params._id },
        { trainees: 1, type: 1, companies: 1, maxTrainees: 1, trainers: 1, hasCertifyingTest: 1, tutors: 1 }
      )
      .lean();

    if (course.type === SINGLE) throw Boom.forbidden();

    if (course.trainees.length + 1 > course.maxTrainees) throw Boom.forbidden(translate[language].maxTraineesReached);

    const traineeIsTrainer = UtilsHelper.doesArrayIncludeId(course.trainers, payload.trainee);
    if (traineeIsTrainer) throw Boom.forbidden(translate[language].courseTraineeIsTrainer);

    const traineeIsTutor = UtilsHelper.doesArrayIncludeId(course.tutors, payload.trainee);
    if (traineeIsTutor) throw Boom.forbidden(translate[language].courseTraineeIsTutor);

    const traineeAlreadyRegistered = course.trainees.some(t => UtilsHelper.areObjectIdsEquals(t, payload.trainee));
    if (traineeAlreadyRegistered) throw Boom.conflict(translate[language].courseTraineeAlreadyExists);

    const trainee = await User.findOne({ _id: payload.trainee }, { _id: 1 })
      .populate({ path: 'userCompanyList' })
      .lean();
    if (!trainee) throw Boom.notFound();

    const isRofOrAdmin = [TRAINING_ORGANISATION_MANAGER, VENDOR_ADMIN]
      .includes(get(req, 'auth.credentials.role.vendor.name'));

    if (payload.isCertified && !(isRofOrAdmin && course.hasCertifyingTest)) throw Boom.forbidden();

    if (course.type === INTRA) {
      if (payload.company) throw Boom.badData();
      if (!UserCompaniesHelper.userIsOrWillBeInCompany(trainee.userCompanyList, course.companies[0])) {
        throw Boom.notFound();
      }
    } else {
      if (!payload.company) throw Boom.badData();
      const isTrainer = get(req, 'auth.credentials.role.vendor.name') === TRAINER;
      const clientRole = get(req, 'auth.credentials.role.client.name');
      const holdingRole = get(req, 'auth.credentials.role.holding.name');
      const hasNoClientOrHoldingRoleOnIntraHolding = course.type === INTRA_HOLDING &&
        !([COACH, CLIENT_ADMIN].includes(clientRole) || holdingRole === HOLDING_ADMIN);
      if ((course.type === INTER_B2B || hasNoClientOrHoldingRoleOnIntraHolding) && isTrainer) throw Boom.forbidden();

      const currentAndFuturCompanies = UserCompaniesHelper.getCurrentAndFutureCompanies(trainee.userCompanyList);
      if (!UtilsHelper.doesArrayIncludeId(currentAndFuturCompanies, payload.company)) throw Boom.notFound();
      if (!UtilsHelper.doesArrayIncludeId(course.companies, payload.company)) throw Boom.forbidden();

      if (course.type === INTRA_HOLDING) {
        const loggedUserCompany = get(req, 'auth.credentials.company._id');
        const isClientRoleWithoutVendorOrHoldingRole = [COACH, CLIENT_ADMIN].includes(clientRole) && !isRofOrAdmin &&
          !holdingRole;
        if (isClientRoleWithoutVendorOrHoldingRole &&
            !UtilsHelper.areObjectIdsEquals(payload.company, loggedUserCompany)) {
          throw Boom.forbidden();
        }
      }
    }

    return null;
  } catch (e) {
    req.log('error', e);
    return Boom.isBoom(e) ? e : Boom.badImplementation(e);
  }
};

exports.authorizeTraineeDeletion = async (req) => {
  const vendorRole = get(req, 'auth.credentials.role.vendor.name');
  const course = await Course
    .findOne({ _id: req.params._id }, { type: 1, trainees: 1, certificateGenerationMode: 1 })
    .lean();

  if (course.type === SINGLE) throw Boom.forbidden();

  if (!UtilsHelper.doesArrayIncludeId(course.trainees, req.params.traineeId)) throw Boom.forbidden();

  const isRofOrAdmin = [TRAINING_ORGANISATION_MANAGER, VENDOR_ADMIN].includes(vendorRole);
  if (course.type === INTER_B2B && !isRofOrAdmin) throw Boom.forbidden();
  if (course.type === INTRA_HOLDING) {
    const isCoachOrAdmin = [COACH, CLIENT_ADMIN].includes(get(req, 'auth.credentials.role.client.name'));
    const hasHoldingRole = get(req, 'auth.credentials.role.holding.name') === HOLDING_ADMIN;
    if (vendorRole === TRAINER && !(isCoachOrAdmin || hasHoldingRole)) throw Boom.forbidden();

    const traineesCompanyAtCourseRegistration = await CourseHistoriesHelper.getCompanyAtCourseRegistrationList(
      { key: COURSE, value: req.params._id }, { key: TRAINEE, value: [req.params.traineeId] }
    );
    const companiesAtRegistration = traineesCompanyAtCourseRegistration[0].company;
    const isTraineeFromCompany = UtilsHelper
      .areObjectIdsEquals(get(req, 'auth.credentials.company._id'), companiesAtRegistration);
    if (isCoachOrAdmin && !isTraineeFromCompany && !(isRofOrAdmin || hasHoldingRole)) throw Boom.notFound();
  }
  if (course.certificateGenerationMode === MONTHLY) {
    const completionCertificatesCount = await CompletionCertificate
      .countDocuments({ course: course._id, trainee: req.params.traineeId });
    if (completionCertificatesCount) throw Boom.forbidden(translate[language].traineeLinkedToCompletionCertificate);
  }

  const courseSlotWithTrainee = await CourseSlot.countDocuments({ course: course._id, trainees: req.params.traineeId });
  if (courseSlotWithTrainee) throw Boom.forbidden(translate[language].traineeLinkedToSlot);

  return null;
};

exports.authorizeCourseDeletion = async (req) => {
  const course = await Course.findOne({ _id: req.params._id }, { trainees: 1 })
    .populate({ path: 'slots', select: '_id' })
    .populate({ path: 'slotsToPlan', select: '_id' })
    .lean();
  if (!course) return Boom.notFound();

  if (course.trainees.length) return Boom.forbidden(translate[language].courseDeletionForbidden.trainees);
  if (course.slots.length) {
    return Boom.forbidden(translate[language].courseDeletionForbidden.slots);
  }

  const attendanceSheets = await AttendanceSheet.countDocuments({ course: req.params._id }, { limit: 1 });
  if (attendanceSheets) return Boom.forbidden(translate[language].courseDeletionForbidden.attendanceSheets);

  const trainerMissions = await TrainerMission
    .countDocuments({ courses: req.params._id, cancelledAt: { $exists: false } }, { limit: 1 });
  if (trainerMissions) return Boom.forbidden(translate[language].courseDeletionForbidden.trainerMissions);

  const courseBills = await CourseBill.countDocuments(
    { course: req.params._id, billedAt: { $exists: true, $type: 'date' } },
    { limit: 1 }
  );
  if (courseBills) return Boom.forbidden(translate[language].courseDeletionForbidden.billed);

  return null;
};

exports.authorizeRegisterToELearning = async (req) => {
  const course = await Course.findById(req.params._id).lean();

  if (!course) throw Boom.notFound();
  if (course.format !== STRICTLY_E_LEARNING) throw Boom.forbidden();

  const credentials = get(req, 'auth.credentials');
  if (course.trainees.some(trainee =>
    UtilsHelper.areObjectIdsEquals(trainee, get(credentials, '_id')))) throw Boom.forbidden();

  const { accessRules } = course;
  const companyId = get(credentials, 'company._id');
  if (accessRules.length &&
    (!companyId || !accessRules.some(id => UtilsHelper.areObjectIdsEquals(id, companyId)))) throw Boom.forbidden();

  return null;
};

exports.authorizeGetCourse = async (req) => {
  try {
    const credentials = get(req, 'auth.credentials');

    const course = await Course
      .findOne(
        { _id: req.params._id },
        { trainers: 1, format: 1, trainees: 1, companies: 1, accessRules: 1, holding: 1, tutors: 1 }
      )
      .lean();
    if (!course) throw Boom.notFound();

    if (!credentials) {
      if ([PEDAGOGY, OPERATIONS].includes(req.query.action)) throw Boom.badRequest();
      return null;
    }

    const userCompany = get(credentials, 'company._id');
    const userVendorRole = get(credentials, 'role.vendor.name');
    const userClientRole = get(credentials, 'role.client.name');
    const isAdminVendor = userVendorRole === VENDOR_ADMIN;
    const isTOM = userVendorRole === TRAINING_ORGANISATION_MANAGER;
    if (isTOM || isAdminVendor) return null;

    const isTrainee = UtilsHelper.doesArrayIncludeId(course.trainees, credentials._id);
    const isTutor = UtilsHelper.doesArrayIncludeId(course.tutors, credentials._id);

    if (isTrainee || isTutor) return null;

    const isTrainerAndAuthorized = userVendorRole === TRAINER &&
      UtilsHelper.doesArrayIncludeId(course.trainers, credentials._id);
    if (isTrainerAndAuthorized) return null;

    if (!userClientRole || ![COACH, CLIENT_ADMIN].includes(userClientRole)) throw Boom.forbidden();

    const companyHasAccess = !course.accessRules.length ||
      UtilsHelper.doesArrayIncludeId(course.accessRules, userCompany);
    if (course.format === STRICTLY_E_LEARNING && !companyHasAccess) throw Boom.forbidden();

    if (course.format === BLENDED) {
      const clientUserHasAccessToCompanies = course.companies
        .some(company => UtilsHelper.hasUserAccessToCompany(credentials, company));

      const clientUserHasAccessToHolding = UtilsHelper
        .areObjectIdsEquals(course.holding, get(credentials, 'holding._id'));
      if (!clientUserHasAccessToCompanies && !clientUserHasAccessToHolding) throw Boom.forbidden();
    }

    return null;
  } catch (e) {
    req.log('error', e);
    return Boom.isBoom(e) ? e : Boom.badImplementation(e);
  }
};

exports.authorizeAccessRuleAddition = async (req) => {
  const course = await Course.findById(req.params._id, 'accessRules subProgram')
    .populate({ path: 'subProgram', select: 'archivedAt' })
    .lean();
  if (!course) throw Boom.notFound();
  if (course.subProgram.archivedAt) throw Boom.forbidden();

  const accessRuleAlreadyExist = req.payload.companies
    .some(companyId => UtilsHelper.doesArrayIncludeId(course.accessRules, companyId));
  if (accessRuleAlreadyExist) throw Boom.conflict();

  const companiesExists = await Company.countDocuments({ _id: { $in: req.payload.companies } });
  if (companiesExists !== req.payload.companies.length) throw Boom.notFound();

  return null;
};

exports.authorizeAccessRuleDeletion = async (req) => {
  const course = await Course
    .findOne({ _id: req.params._id, accessRules: req.params.accessRuleId }, 'subProgram')
    .populate({ path: 'subProgram', select: 'archivedAt' })
    .lean();

  if (!course) throw Boom.notFound();
  if (course.subProgram.archivedAt) throw Boom.forbidden();

  return null;
};

exports.authorizeGetFollowUp = async (req) => {
  const credentials = get(req, 'auth.credentials');
  const loggedUserVendorRole = get(credentials, 'role.vendor.name');
  const loggedUserClientRole = get(credentials, 'role.client.name');

  const isClientAndAuthorized = !!req.query.company && [CLIENT_ADMIN, COACH].includes(loggedUserClientRole) &&
    UtilsHelper.areObjectIdsEquals(get(credentials, 'company._id'), req.query.company);

  const isHoldingAndAuthorized = !!req.query.holding &&
    UtilsHelper.areObjectIdsEquals(get(credentials, 'holding._id'), req.query.holding);

  if (req.query.trainee) {
    const course = await Course.findOne({ _id: req.params._id }, { trainees: 1, tutors: 1 }).lean();
    if (!UtilsHelper.doesArrayIncludeId(course.trainees, req.query.trainee)) throw Boom.notFound();
    if (!UtilsHelper.doesArrayIncludeId(course.tutors, credentials._id)) throw Boom.forbidden();

    return null;
  }

  if (!loggedUserVendorRole && !isClientAndAuthorized && !isHoldingAndAuthorized) throw Boom.forbidden();

  return null;
};

exports.authorizeGetQuestionnaires = async (req) => {
  const credentials = get(req, 'auth.credentials');
  const countQuery = get(credentials, 'role.vendor.name') === TRAINER
    ? { _id: req.params._id, format: BLENDED, trainers: credentials._id }
    : { _id: req.params._id, format: BLENDED };
  const course = await Course.countDocuments(countQuery);
  if (!course) throw Boom.notFound();

  return null;
};

exports.authorizeGetAttendanceSheets = async (req) => {
  const { credentials } = req.auth;
  const userVendorRole = get(credentials, 'role.vendor.name');

  const course = await Course.findOne({ _id: req.params._id }, { type: 1, format: 1 }).lean();
  if (!course) throw Boom.notFound();
  if (course.format === STRICTLY_E_LEARNING || (course.type === INTER_B2B && !userVendorRole)) throw Boom.forbidden();
  if (![INTRA, INTRA_HOLDING].includes(course.type) && has(req, 'query.isPreFilled')) throw Boom.badRequest();

  return null;
};

const canAccessSms = (course, credentials) => {
  const userVendorRole = get(credentials, 'role.vendor.name');
  const userHoldingRole = get(credentials, 'role.holding.name');
  if (course.type === INTRA_HOLDING && !(userVendorRole || userHoldingRole)) throw Boom.forbidden();

  const courseTrainerIds = get(course, 'trainers') || [];
  const companies = [INTRA, INTRA_HOLDING, SINGLE].includes(course.type) ? course.companies : [];
  const holding = course.type === INTRA_HOLDING ? course.holding : null;
  this.checkAuthorization(credentials, courseTrainerIds, companies, holding);

  return null;
};

exports.authorizeSmsSending = async (req) => {
  const course = await Course
    .findById(req.params._id, { slots: 1, trainees: 1, type: 1, companies: 1, trainers: 1, holding: 1 })
    .populate({ path: 'slots', select: 'endDate' })
    .populate({ path: 'trainees', select: 'contact.phone' })
    .lean();
  if (!course) throw Boom.notFound();

  canAccessSms(course, req.auth.credentials);

  const isFinished = !course.slots || !course.slots.some(slot => CompaniDate().isBefore(slot.endDate));
  const isStarted = course.slots && course.slots.some(slot => CompaniDate().isAfter(slot.endDate));
  const noReceiver = !course.trainees || !course.trainees.some(trainee => get(trainee, 'contact.phone'));
  if ((isFinished && req.payload.type !== OTHER) || (isStarted && req.payload.type === CONVOCATION) || noReceiver) {
    throw Boom.forbidden();
  }

  return null;
};

exports.authorizeSmsGet = async (req) => {
  const course = await Course
    .findById(req.params._id, { type: 1, companies: 1, trainers: 1, holding: 1 })
    .lean();
  if (!course) throw Boom.notFound();

  return canAccessSms(course, req.auth.credentials);
};

exports.authorizeCourseCompanyAddition = async (req) => {
  const vendorRole = get(req, 'auth.credentials.role.vendor.name');
  const holdingRole = get(req, 'auth.credentials.role.holding.name');

  if (vendorRole === TRAINER && !holdingRole) throw Boom.forbidden();

  const company = await Company.countDocuments({ _id: req.payload.company });
  if (!company) throw Boom.notFound();

  const course = await Course.findOne({ _id: req.params._id }, { type: 1, companies: 1, holding: 1 }).lean();

  if ([INTRA, SINGLE].includes(course.type)) throw Boom.forbidden();

  const isAlreadyLinked = UtilsHelper.doesArrayIncludeId(course.companies, req.payload.company);
  if (isAlreadyLinked) throw Boom.conflict(translate[language].courseCompanyAlreadyExists);

  if (course.type === INTRA_HOLDING) {
    const isCompanyInCourseHolding = await CompanyHolding
      .countDocuments({ company: req.payload.company, holding: course.holding });

    if (!isCompanyInCourseHolding) throw Boom.notFound();

    if ([TRAINING_ORGANISATION_MANAGER, VENDOR_ADMIN].includes(vendorRole)) return null;

    const userHolding = get(req, 'auth.credentials.holding._id');
    if (!(holdingRole === HOLDING_ADMIN && UtilsHelper.areObjectIdsEquals(course.holding, userHolding))) {
      throw Boom.forbidden();
    }
  }

  return null;
};

exports.authorizeCourseCompanyDeletion = async (req) => {
  const { companyId } = req.params;
  const holdingRole = get(req, 'auth.credentials.role.holding.name');

  const course = await Course.findOne({ _id: req.params._id })
    .populate({ path: 'bills', select: 'companies', match: { companies: companyId } })
    .populate({
      path: 'slots',
      select: 'attendances',
      populate: {
        path: 'attendances',
        select: 'company',
        match: { company: companyId },
      },
    })
    .lean();

  if ([INTRA, SINGLE].includes(course.type) || !UtilsHelper.doesArrayIncludeId(course.companies, companyId)) {
    throw Boom.forbidden();
  }

  if (course.type === INTRA_HOLDING) {
    const isHoldingAdminFromCourse = holdingRole === HOLDING_ADMIN &&
      UtilsHelper.areObjectIdsEquals(course.holding, get(req, 'auth.credentials.holding._id'));
    const isRofOrAdmin = [TRAINING_ORGANISATION_MANAGER, VENDOR_ADMIN]
      .includes(get(req, 'auth.credentials.role.vendor.name'));

    if (!isRofOrAdmin && !isHoldingAdminFromCourse) throw Boom.forbidden();
  }

  const traineesCompanyAtCourseRegistration = await CourseHistoriesHelper.getCompanyAtCourseRegistrationList(
    { key: COURSE, value: req.params._id }, { key: TRAINEE, value: course.trainees }
  );
  const companiesAtRegistration = traineesCompanyAtCourseRegistration.map(traineeCompany => traineeCompany.company);

  if (UtilsHelper.doesArrayIncludeId(companiesAtRegistration, companyId)) {
    throw Boom.forbidden(translate[language].companyTraineeRegisteredToCourse);
  }

  const hasAttendancesFromCompany = course.slots.some(slot =>
    slot.attendances.some(attendance => UtilsHelper.areObjectIdsEquals(companyId, attendance.company)));
  if (course.type !== INTRA_HOLDING && hasAttendancesFromCompany) {
    throw Boom.forbidden(translate[language].companyTraineeAttendedToCourse);
  }

  const attendanceSheets = await AttendanceSheet
    .find({ course: course._id, companies: companyId }, { companies: 1 })
    .lean();

  const hasAttendanceSheetsFromCompany = attendanceSheets
    .some(sheet => UtilsHelper.doesArrayIncludeId(sheet.companies, companyId));
  if (hasAttendanceSheetsFromCompany) throw Boom.forbidden(translate[language].companyHasAttendanceSheetForCourse);

  if (course.bills.some(bill => UtilsHelper.doesArrayIncludeId(bill.companies, companyId))) {
    throw Boom.forbidden(translate[language].companyHasCourseBill);
  }

  const isTrainer = get(req, 'auth.credentials.role.vendor.name') === TRAINER;
  if (isTrainer && !holdingRole) throw Boom.forbidden();

  return null;
};

exports.authorizeGetConvocationPdf = async (req) => {
  const course = await Course.countDocuments({ _id: req.params._id });
  if (!course) throw Boom.notFound();

  return null;
};

exports.authorizeGenerateTrainingContract = async (req) => {
  const course = await Course
    .findOne({ _id: req.params._id }, { _id: 1 })
    .populate([
      { path: 'companies', select: 'address' },
      {
        path: 'subProgram',
        select: 'steps',
        populate: [{ path: 'steps', select: 'theoreticalDuration type' }],
      },
    ])
    .lean();

  if (!course) throw Boom.notFound();

  const company = course.companies.find(c => UtilsHelper.areObjectIdsEquals(c._id, req.payload.company));
  if (!company) throw Boom.forbidden();
  if (!company.address) throw Boom.forbidden(translate[language].courseCompanyAddressMissing);

  return null;
};

exports.authorizeTrainerAddition = async (req) => {
  const { payload, params } = req;

  const course = await Course.findOne({ _id: params._id }, { trainers: 1, trainees: 1, archivedAt: 1 }).lean();
  if (!course) throw Boom.notFound();
  if (course.archivedAt) throw Boom.forbidden();

  await checkVendorUserExistsAndHasRightRole(payload.trainer, true, true);

  const trainerIsTrainee = UtilsHelper.doesArrayIncludeId(course.trainees, payload.trainer);
  if (trainerIsTrainee) throw Boom.forbidden(translate[language].courseTrainerIsTrainee);

  const trainerIsAlreadyCourseTrainer = UtilsHelper.doesArrayIncludeId(get(course, 'trainers', []), payload.trainer);
  if (trainerIsAlreadyCourseTrainer) throw Boom.conflict(translate[language].courseTrainerAlreadyAdded);

  return null;
};

exports.authorizeTrainerEdition = async (req) => {
  const { params } = req;

  const course = await Course.findOne({ _id: params._id }, { trainers: 1, archivedAt: 1 }).lean();
  if (!course) throw Boom.notFound();
  if (course.archivedAt) throw Boom.forbidden();

  const trainerIsCourseTrainer = UtilsHelper.doesArrayIncludeId(course.trainers, params.trainerId);
  if (!trainerIsCourseTrainer) throw Boom.forbidden();

  return null;
};

exports.authorizeTutorAddition = async (req) => {
  const { params, payload } = req;

  const course = await Course
    .findOne({ _id: params._id }, { tutors: 1, trainees: 1, archivedAt: 1, companies: 1, type: 1 })
    .lean();
  if (!course) throw Boom.notFound();
  if (course.archivedAt) throw Boom.forbidden();

  if (course.type !== SINGLE) throw Boom.forbidden();

  const user = await User.findOne({ _id: payload.tutor }).populate({ path: 'company' }).lean();
  const userInCompany = UtilsHelper.doesArrayIncludeId(course.companies, user.company);
  if (!userInCompany) throw Boom.forbidden();

  const tutorIsTrainee = UtilsHelper.doesArrayIncludeId(course.trainees, payload.tutor);
  if (tutorIsTrainee) throw Boom.forbidden(translate[language].courseTutorIsTrainee);

  const tutorAlreadyInCourse = UtilsHelper.doesArrayIncludeId(get(course, 'tutors', []), payload.tutor);
  if (tutorAlreadyInCourse) throw Boom.conflict(translate[language].courseTutorAlreadyAdded);

  return null;
};

exports.authorizeTutorDeletion = async (req) => {
  const { params } = req;

  const course = await Course.findOne({ _id: params._id }, { tutors: 1, archivedAt: 1 }).lean();
  if (!course) throw Boom.notFound();
  if (course.archivedAt) throw Boom.forbidden();

  const tutorIsCourseTutor = UtilsHelper.doesArrayIncludeId(course.tutors, params.tutorId);
  if (!tutorIsCourseTutor) throw Boom.forbidden();

  return null;
};

exports.authorizeUploadTraineeCSV = async (req) => {
  const { params, payload } = req;

  const course = await Course
    .findOne({ _id: params._id }, { type: 1, tutors: 1, archivedAt: 1, companies: 1, trainees: 1, maxTrainees: 1 })
    .lean();
  if (!course) throw Boom.notFound();
  if (course.type === SINGLE) throw Boom.forbidden();

  const learnerList = await UtilsHelper.parseCsv(payload.file);

  const allowedKeys = ['firstname', 'lastname', 'email', 'phone', 'countryCode', 'company', 'suffix'].sort();
  if (!isEqual(Object.keys(learnerList[0]).sort(), allowedKeys)) {
    throw Boom.badRequest(translate[language].wrongColumnsInCsv);
  }

  if (course.maxTrainees && course.trainees.length + learnerList.length > course.maxTrainees) {
    throw Boom.forbidden(translate[language].maxTraineesReached);
  }
  const formattedLearnerList = [];
  const emailsList = compact(learnerList.map(l => l.email));
  if (emailsList.length !== [...new Set(emailsList)].length) {
    const error = Boom.badData();
    error.output.payload.errorsByTrainee = { Emails: [translate[language].emailDuplicates] };
    throw error;
  }

  const nameList = learnerList.map(l => `${l.firstname} ${l.lastname}`);
  if (nameList.length !== [...new Set(nameList)].length) {
    const error = Boom.badData();
    error.output.payload.errorsByTrainee = { Stagiaires: [translate[language].nameDuplicates] };
    throw error;
  }

  const errorsByTrainee = {};
  let i = 1;
  for (const learner of learnerList) {
    let learnerName = `Stagiaire ${i}`;
    if (!(learner.firstname && learner.lastname)) {
      errorsByTrainee[`Stagiaire ${i}`] = [translate[language].incorrectName];
    } else {
      const { firstname, lastname } = learner;
      learnerName = UtilsHelper.formatIdentity({ firstname, lastname }, 'FL');
    }

    let companyId = null;
    if (!learner.company) {
      if (errorsByTrainee[learnerName]) errorsByTrainee[learnerName].push(translate[language].missingCompany);
      else errorsByTrainee[learnerName] = [translate[language].missingCompany];
    } else {
      const company = await Company
        .findOne({ name: { $regex: new RegExp(`^${UtilsHelper.escapeRegex(learner.company)}$`, 'i') } }, { _id: 1 })
        .lean();
      companyId = get(company, '_id');
      if (!company) {
        if (errorsByTrainee[learnerName]) errorsByTrainee[learnerName].push(translate[language].unknownCompany);
        else errorsByTrainee[learnerName] = [translate[language].unknownCompany];
      } else if (!UtilsHelper.doesArrayIncludeId(course.companies, companyId)) {
        if (errorsByTrainee[learnerName]) {
          errorsByTrainee[learnerName].push(translate[language].companyNotRegisteredToCourse);
        } else errorsByTrainee[learnerName] = [translate[language].companyNotRegisteredToCourse];
      }
    }

    const identityUsers = await User
      .find(
        {
          'identity.firstname': { $regex: new RegExp(`^${UtilsHelper.escapeRegex(learner.firstname)}$`, 'i') },
          'identity.lastname': { $regex: new RegExp(`^${UtilsHelper.escapeRegex(learner.lastname)}$`, 'i') },
        },
        { _id: 1, local: 1 }
      )
      .populate({ path: 'company' })
      .lean();

    let identityUser = null;
    const formattedEmail = (
      learner.email ||
      (
        `${UtilsHelper.removeDiacritics(learner.firstname).replace(/[^a-z]/gi, '')}`
      + `.${UtilsHelper.removeDiacritics(learner.lastname).replace(/[^a-z]/gi, '')}${learner.suffix}`
      )
    ).toLowerCase();
    const userWithSameEmail = identityUsers.find(user => user.local.email === formattedEmail);
    const userWithSameCompany = identityUsers.find(user => UtilsHelper.areObjectIdsEquals(user.company, companyId));
    if (userWithSameEmail) identityUser = userWithSameEmail;
    else if (companyId && userWithSameCompany) identityUser = userWithSameCompany;

    let sameEmail = false;
    if (identityUser) {
      sameEmail = identityUser.local.email === formattedEmail;
      if (identityUser.company) {
        if (sameEmail && !UtilsHelper.areObjectIdsEquals(companyId, identityUser.company)) {
          if (errorsByTrainee[learnerName]) errorsByTrainee[learnerName].push(translate[language].wrongLearnerCompany);
          else errorsByTrainee[learnerName] = [translate[language].wrongLearnerCompany];
        } else if (!sameEmail && UtilsHelper.areObjectIdsEquals(companyId, identityUser.company)) {
          if (errorsByTrainee[learnerName]) errorsByTrainee[learnerName].push(translate[language].wrongLearnerEmail);
          else errorsByTrainee[learnerName] = [translate[language].wrongLearnerEmail];
        }
      }
    }
    if (!learner.email && (!learner.suffix || !learner.suffix.match(SUFFIX_EMAIL_VALIDATION))) {
      if (errorsByTrainee[learnerName]) errorsByTrainee[learnerName].push(translate[language].missingOrIncorrectSuffix);
      else errorsByTrainee[learnerName] = [translate[language].missingOrIncorrectSuffix];
    } else {
      if (!formattedEmail.match(EMAIL_VALIDATION)) {
        if (errorsByTrainee[learnerName]) errorsByTrainee[learnerName].push(translate[language].incorrectEmail);
        else errorsByTrainee[learnerName] = [translate[language].incorrectEmail];
      }
      const emailUser = await User.findOne({ 'local.email': formattedEmail }, { _id: 1 }).lean();
      if (emailUser && !UtilsHelper.areObjectIdsEquals(emailUser._id, get(identityUser, '_id'))) {
        if (errorsByTrainee[learnerName]) {
          errorsByTrainee[learnerName].push(translate[language].emailLinkedToOtherLearner);
        } else errorsByTrainee[learnerName] = [translate[language].emailLinkedToOtherLearner];
      }
    }
    if (learner.countryCode && !learner.countryCode.match(COUNTRY_CODE_VALIDATION)) {
      if (errorsByTrainee[learnerName]) errorsByTrainee[learnerName].push(translate[language].incorrectCountryCode);
      else errorsByTrainee[learnerName] = [translate[language].incorrectCountryCode];
    }

    const formattedPhone = learner.phone.replace(/[\s\-.]/g, '');
    if (learner.phone && !formattedPhone.match(PHONE_VALIDATION)) {
      if (errorsByTrainee[learnerName]) errorsByTrainee[learnerName].push(translate[language].incorrectPhone);
      else errorsByTrainee[learnerName] = [translate[language].incorrectPhone];
    }

    if (!errorsByTrainee[learnerName]) {
      formattedLearnerList.push({
        ...identityUser && sameEmail && { _id: identityUser._id },
        'identity.firstname': learner.firstname,
        'identity.lastname': learner.lastname,
        'local.email': formattedEmail,
        ...learner.phone && { 'contact.phone': formattedPhone },
        ...learner.phone && { 'contact.countryCode': learner.countryCode || '+33' },
        company: companyId,
      });
    }
    i += 1;
  }
  if (Object.keys(errorsByTrainee).length) {
    const error = Boom.badData();
    error.output.payload.errorsByTrainee = errorsByTrainee;
    throw error;
  }

  return formattedLearnerList;
};

exports.authorizeUploadSingleCourseCSV = async (req) => {
  const { payload } = req;

  const learnerList = await UtilsHelper.parseCsv(payload.file);
  if (learnerList.length > process.env.MAX_CSV_COURSE_SIZE) throw Boom.forbidden(translate[language].fileIsToBig);

  const allowedKeys = [
    'firstname',
    'lastname',
    'email',
    'phone',
    'countryCode',
    'company',
    'suffix',
    'subProgram',
    'studyTrack',
    'operationsRepresentative',
    'coach',
    'architect',
    'estimatedStartDate',
    'tradeName',
  ].sort();
  if (!isEqual(Object.keys(learnerList[0]).sort(), allowedKeys)) {
    throw Boom.badRequest(translate[language].wrongColumnsInCsv);
  }

  const formattedLearnerList = [];
  const emailsList = compact(learnerList.map(l => l.email));
  if (emailsList.length !== [...new Set(emailsList)].length) {
    const error = Boom.badData();
    error.output.payload.errorsByTrainee = { Emails: [translate[language].emailDuplicates] };
    throw error;
  }

  const nameList = learnerList.map(l => `${l.firstname} ${l.lastname}`);
  if (nameList.length !== [...new Set(nameList)].length) {
    const error = Boom.badData();
    error.output.payload.errorsByTrainee = { Stagiaires: [translate[language].nameDuplicates] };
    throw error;
  }

  const trainingOrganisationManagerRole = await Role.findOne({ name: TRAINING_ORGANISATION_MANAGER }).lean();
  const trainerRole = await Role.findOne({ name: TRAINER }).lean();
  const errorsByTrainee = {};
  let i = 1;
  for (const learner of learnerList) {
    let learnerName = `Stagiaire ${i}`;
    if (!(learner.firstname && learner.lastname)) {
      errorsByTrainee[`Stagiaire ${i}`] = [translate[language].incorrectName];
    } else {
      const { firstname, lastname } = learner;
      learnerName = UtilsHelper.formatIdentity({ firstname, lastname }, 'FL');
    }

    let companyId = null;
    if (!learner.company) {
      if (errorsByTrainee[learnerName]) errorsByTrainee[learnerName].push(translate[language].missingCompany);
      else errorsByTrainee[learnerName] = [translate[language].missingCompany];
    } else {
      const company = await Company
        .findOne({ name: { $regex: new RegExp(`^${UtilsHelper.escapeRegex(learner.company)}$`, 'i') } }, { _id: 1 })
        .lean();
      companyId = get(company, '_id');
    }

    const identityUsers = await User
      .find(
        {
          'identity.firstname': { $regex: new RegExp(`^${UtilsHelper.escapeRegex(learner.firstname)}$`, 'i') },
          'identity.lastname': { $regex: new RegExp(`^${UtilsHelper.escapeRegex(learner.lastname)}$`, 'i') },
        },
        { _id: 1, local: 1 }
      )
      .populate({ path: 'company' })
      .lean();

    let identityUser = null;
    const formattedEmail = (
      learner.email ||
      (
        `${UtilsHelper.removeDiacritics(learner.firstname).replace(/[^a-z]/gi, '')}`
      + `.${UtilsHelper.removeDiacritics(learner.lastname).replace(/[^a-z]/gi, '')}${learner.suffix}`
      )
    ).toLowerCase();
    const userWithSameCompany = identityUsers.find(user => UtilsHelper.areObjectIdsEquals(user.company, companyId));
    const userWithSameEmail = identityUsers.find(user => user.local.email === formattedEmail);
    if (userWithSameEmail) identityUser = userWithSameEmail;
    else if (companyId && userWithSameCompany) identityUser = userWithSameCompany;

    let sameEmail = false;
    if (identityUser) {
      sameEmail = identityUser.local.email === formattedEmail;
      if (identityUser.company) {
        if (sameEmail && !UtilsHelper.areObjectIdsEquals(companyId, identityUser.company)) {
          if (errorsByTrainee[learnerName]) errorsByTrainee[learnerName].push(translate[language].wrongLearnerCompany);
          else errorsByTrainee[learnerName] = [translate[language].wrongLearnerCompany];
        } else if (!sameEmail && UtilsHelper.areObjectIdsEquals(companyId, identityUser.company)) {
          if (errorsByTrainee[learnerName]) errorsByTrainee[learnerName].push(translate[language].wrongLearnerEmail);
          else errorsByTrainee[learnerName] = [translate[language].wrongLearnerEmail];
        }
      }
    }
    if (!learner.email && (!learner.suffix || !learner.suffix.match(SUFFIX_EMAIL_VALIDATION))) {
      if (errorsByTrainee[learnerName]) errorsByTrainee[learnerName].push(translate[language].missingOrIncorrectSuffix);
      else errorsByTrainee[learnerName] = [translate[language].missingOrIncorrectSuffix];
    } else {
      if (!formattedEmail.match(EMAIL_VALIDATION)) {
        if (errorsByTrainee[learnerName]) errorsByTrainee[learnerName].push(translate[language].incorrectEmail);
        else errorsByTrainee[learnerName] = [translate[language].incorrectEmail];
      }
      const emailUser = await User.findOne({ 'local.email': formattedEmail }, { _id: 1 }).lean();
      if (emailUser && !UtilsHelper.areObjectIdsEquals(emailUser._id, get(identityUser, '_id'))) {
        if (errorsByTrainee[learnerName]) {
          errorsByTrainee[learnerName].push(translate[language].emailLinkedToOtherLearner);
        } else errorsByTrainee[learnerName] = [translate[language].emailLinkedToOtherLearner];
      }
    }
    if (learner.countryCode && !learner.countryCode.match(COUNTRY_CODE_VALIDATION)) {
      if (errorsByTrainee[learnerName]) errorsByTrainee[learnerName].push(translate[language].incorrectCountryCode);
      else errorsByTrainee[learnerName] = [translate[language].incorrectCountryCode];
    }

    const formattedPhone = learner.phone.replace(/[\s\-.]/g, '');
    if (learner.phone && !formattedPhone.match(PHONE_VALIDATION)) {
      if (errorsByTrainee[learnerName]) errorsByTrainee[learnerName].push(translate[language].incorrectPhone);
      else errorsByTrainee[learnerName] = [translate[language].incorrectPhone];
    }

    if (!learner.subProgram) {
      if (errorsByTrainee[learnerName]) errorsByTrainee[learnerName].push(translate[language].missingSubProgram);
      else errorsByTrainee[learnerName] = [translate[language].missingSubProgram];
    } else if (!isObjectIdOrHexString(learner.subProgram)) {
      if (errorsByTrainee[learnerName]) errorsByTrainee[learnerName].push(translate[language].unknownSubProgram);
      else errorsByTrainee[learnerName] = [translate[language].unknownSubProgram];
    } else {
      const subProgram = await SubProgram.findOne({ _id: learner.subProgram }, { _id: 1 }).lean();
      if (!subProgram) {
        if (errorsByTrainee[learnerName]) errorsByTrainee[learnerName].push(translate[language].unknownSubProgram);
        else errorsByTrainee[learnerName] = [translate[language].unknownSubProgram];
      }
    }

    let studyTrackId = null;
    if (isObjectIdOrHexString(learner.subProgram)) {
      const studyTracks = await StudyTrack
        .find({ subProgram: learner.subProgram, $or: [{ isDefault: true }, { isReusable: true }] }, { _id: 1, name: 1 })
        .lean();

      if (learner.studyTrack) {
        const name = UtilsHelper.removeDiacritics(learner.studyTrack).toLowerCase();
        const studyTrack = studyTracks.find(st => UtilsHelper.removeDiacritics(st.name).toLowerCase() === name);
        if (!studyTrack) {
          if (errorsByTrainee[learnerName]) errorsByTrainee[learnerName].push(translate[language].unknownStudyTrack);
          else errorsByTrainee[learnerName] = [translate[language].unknownStudyTrack];
        } else studyTrackId = studyTrack._id;
      } else if (studyTracks.length) {
        if (errorsByTrainee[learnerName]) errorsByTrainee[learnerName].push(translate[language].missingStudyTrack);
        else errorsByTrainee[learnerName] = [translate[language].missingStudyTrack];
      }
    }

    let operationsRepresentativeId = null;
    if (!learner.operationsRepresentative) {
      if (errorsByTrainee[learnerName]) {
        errorsByTrainee[learnerName].push(translate[language].missingOperationsRepresentative);
      } else errorsByTrainee[learnerName] = [translate[language].missingOperationsRepresentative];
    } else if (!learner.operationsRepresentative.match(EMAIL_VALIDATION)) {
      if (errorsByTrainee[learnerName]) {
        errorsByTrainee[learnerName].push(translate[language].incorrectEmailForOperationsRepresentative);
      } else errorsByTrainee[learnerName] = [translate[language].incorrectEmailForOperationsRepresentative];
    } else {
      const operationsRepresentative = await User
        .findOne(
          {
            'local.email': learner.operationsRepresentative.toLowerCase(),
            'role.vendor': trainingOrganisationManagerRole._id,
          },
          { _id: 1 })
        .lean();
      operationsRepresentativeId = get(operationsRepresentative, '_id');
      if (!operationsRepresentative) {
        if (errorsByTrainee[learnerName]) {
          errorsByTrainee[learnerName].push(translate[language].unknownOperationsRepresentative);
        } else errorsByTrainee[learnerName] = [translate[language].unknownOperationsRepresentative];
      }
    }
    let formattedCoach = null;
    if (learner.coach) {
      if (!learner.coach.trim().match(EMAIL_VALIDATION)) {
        if (errorsByTrainee[learnerName]) {
          errorsByTrainee[learnerName].push(translate[language].incorrectEmailForCoach);
        } else errorsByTrainee[learnerName] = [translate[language].incorrectEmailForCoach];
      } else {
        const coach = await User
          .findOne(
            {
              'local.email': learner.coach.trim().toLowerCase(),
              'role.vendor': { $in: [trainingOrganisationManagerRole._id, trainerRole._id] },
            },
            { _id: 1, identity: 1, local: 1, contact: 1 })
          .lean();

        if (!coach) {
          if (errorsByTrainee[learnerName]) {
            errorsByTrainee[learnerName].push(translate[language].unknownCoach);
          } else errorsByTrainee[learnerName] = [translate[language].unknownCoach];
        } else {
          formattedCoach = {
            _id: coach._id,
            name: UtilsHelper.formatIdentity(coach.identity, 'FL'),
            email: coach.local.email,
            phone: UtilsHelper.formatPhone(coach.contact || {}),
          };
        }
      }
    }

    let formattedArchitect = null;
    if (learner.architect) {
      if (!learner.architect.trim().match(EMAIL_VALIDATION)) {
        if (errorsByTrainee[learnerName]) {
          errorsByTrainee[learnerName].push(translate[language].incorrectEmailForArchitect);
        } else errorsByTrainee[learnerName] = [translate[language].incorrectEmailForArchitect];
      } else {
        const architect = await User
          .findOne(
            {
              'local.email': learner.architect.trim().toLowerCase(),
              'role.vendor': { $in: [trainingOrganisationManagerRole._id, trainerRole._id] },
            },
            { _id: 1, identity: 1, local: 1, contact: 1 })
          .lean();
        if (!architect) {
          if (errorsByTrainee[learnerName]) {
            errorsByTrainee[learnerName].push(translate[language].unknownArchitect);
          } else errorsByTrainee[learnerName] = [translate[language].unknownArchitect];
        } else {
          formattedArchitect = {
            _id: architect._id,
            name: UtilsHelper.formatIdentity(architect.identity, 'FL'),
            email: architect.local.email,
            phone: UtilsHelper.formatPhone(architect.contact || {}),
          };
        }
      }
    }

    const coachIsArchitect = formattedCoach && formattedArchitect &&
      UtilsHelper.areObjectIdsEquals(formattedCoach._id, formattedArchitect._id);
    if (coachIsArchitect) {
      if (errorsByTrainee[learnerName]) errorsByTrainee[learnerName].push(translate[language].coachAndArchitectAreSame);
      else errorsByTrainee[learnerName] = [translate[language].coachAndArchitectAreSame];
    }

    let formattedDate = '';
    if (learner.estimatedStartDate) {
      const date = new Date(learner.estimatedStartDate);
      const isValid = !Number.isNaN(date.getTime());
      if (isValid) {
        formattedDate = CompaniDate(date).toISO();
      } else if (errorsByTrainee[learnerName]) errorsByTrainee[learnerName].push(translate[language].incorrectDate);
      else errorsByTrainee[learnerName] = [translate[language].incorrectDate];
    }

    if (!learner.tradeName) {
      if (errorsByTrainee[learnerName]) errorsByTrainee[learnerName].push(translate[language].missingTradeName);
      else errorsByTrainee[learnerName] = [translate[language].missingTradeName];
    }

    if (!errorsByTrainee[learnerName]) {
      formattedLearnerList.push({
        ...identityUser && sameEmail && { _id: identityUser._id },
        'identity.firstname': learner.firstname,
        'identity.lastname': learner.lastname,
        'local.email': formattedEmail,
        ...learner.phone && { 'contact.phone': formattedPhone },
        ...learner.phone && { 'contact.countryCode': learner.countryCode || '+33' },
        company: companyId || learner.company,
        operationsRepresentative: operationsRepresentativeId,
        coach: formattedCoach,
        architect: formattedArchitect,
        subProgram: learner.subProgram,
        ...studyTrackId && { studyTrack: studyTrackId },
        ...formattedDate && { estimatedStartDate: formattedDate },
        tradeName: learner.tradeName,
      });
    }
    i += 1;
  }
  if (Object.keys(errorsByTrainee).length) {
    const error = Boom.badData();
    error.output.payload.errorsByTrainee = errorsByTrainee;
    throw error;
  }

  return formattedLearnerList;
};

exports.authorizeUploadCollectiveCourseCSV = async (req) => {
  const { payload } = req;

  const courseList = await UtilsHelper.parseCsv(payload.file);
  if (courseList.length > process.env.MAX_CSV_COURSE_SIZE) throw Boom.forbidden(translate[language].fileIsToBig);

  const allowedKeys = [
    'certificateGenerationMode',
    'company',
    'estimatedStartDate',
    'hasCertifyingTest',
    'holding',
    'maxTrainees',
    'operationsRepresentative',
    'salesRepresentative',
    'subProgram',
    'tradeName',
    'type',
    'misc',
    'expectedBillsCount',
    'globalPrice',
    'trainerFees',
    'roomCost',
    'bookCost',
    'consultantCost',
  ].sort();
  if (!isEqual(Object.keys(courseList[0]).sort(), allowedKeys)) {
    throw Boom.badRequest(translate[language].wrongColumnsInCsv);
  }

  const costBillingItems = await CourseBillingItem.find({ type: COURSE }, { name: 1 }).lean();
  const billingItemIdByName = Object.fromEntries(costBillingItems.map(bi => [bi.name.toLowerCase(), bi._id]));
  const costColumns = [
    { key: 'roomCost', billingItem: billingItemIdByName['coût salle'], error: 'invalidRoomCost' },
    { key: 'bookCost', billingItem: billingItemIdByName['coût livret'], error: 'invalidBookCost' },
    { key: 'consultantCost', billingItem: billingItemIdByName['coût consultant'], error: 'invalidConsultantCost' },
  ];
  if (costColumns.some(c => !c.billingItem)) throw Boom.notFound(translate[language].missingCostBillingItems);

  const formattedCourseList = [];
  const errorsByCourse = {};
  let i = 1;

  const trainingOrganisationManagerRole = await Role.findOne({ name: TRAINING_ORGANISATION_MANAGER }).lean();
  for (const course of courseList) {
    const courseName = `Formation ${i}`;

    let courseType = null;
    if (!course.type) {
      errorsByCourse[courseName] = [translate[language].missingCourseType];
    } else if (![INTRA, INTRA_HOLDING, INTER_B2B].includes(course.type.toLowerCase())) {
      errorsByCourse[courseName] = [translate[language].invalidCourseType];
    } else courseType = course.type.toLowerCase();

    if (!course.subProgram) {
      if (errorsByCourse[courseName]) errorsByCourse[courseName].push(translate[language].missingSubProgram);
      else errorsByCourse[courseName] = [translate[language].missingSubProgram];
    } else if (!isObjectIdOrHexString(course.subProgram)) {
      if (errorsByCourse[courseName]) errorsByCourse[courseName].push(translate[language].unknownSubProgram);
      else errorsByCourse[courseName] = [translate[language].unknownSubProgram];
    } else {
      const subProgram = await SubProgram.findOne({ _id: course.subProgram }, { _id: 1 }).lean();
      if (!subProgram) {
        if (errorsByCourse[courseName]) errorsByCourse[courseName].push(translate[language].unknownSubProgram);
        else errorsByCourse[courseName] = [translate[language].unknownSubProgram];
      }
    }

    let companyId = null;
    let holdingId = null;
    if (courseType !== INTRA && course.company) {
      if (errorsByCourse[courseName]) errorsByCourse[courseName].push(translate[language].unexpectedCompany);
      else errorsByCourse[courseName] = [translate[language].unexpectedCompany];
    }
    if (courseType !== INTRA_HOLDING && course.holding) {
      if (errorsByCourse[courseName]) errorsByCourse[courseName].push(translate[language].unexpectedHolding);
      else errorsByCourse[courseName] = [translate[language].unexpectedHolding];
    }
    if (courseType === INTRA) {
      if (!course.company) {
        if (errorsByCourse[courseName]) errorsByCourse[courseName].push(translate[language].missingCompany);
        else errorsByCourse[courseName] = [translate[language].missingCompany];
      } else {
        const company = await Company
          .findOne({ name: { $regex: new RegExp(`^${UtilsHelper.escapeRegex(course.company)}$`, 'i') } }, { _id: 1 })
          .lean();
        if (!company) {
          if (errorsByCourse[courseName]) errorsByCourse[courseName].push(translate[language].unknownCompany);
          else errorsByCourse[courseName] = [translate[language].unknownCompany];
        } else {
          companyId = company._id;
        }
      }
    } else if (courseType === INTRA_HOLDING) {
      if (!course.holding) {
        if (errorsByCourse[courseName]) errorsByCourse[courseName].push(translate[language].missingHolding);
        else errorsByCourse[courseName] = [translate[language].missingHolding];
      } else {
        const holding = await Holding
          .findOne({ name: { $regex: new RegExp(`^${UtilsHelper.escapeRegex(course.holding)}$`, 'i') } })
          .lean();
        if (!holding) {
          if (errorsByCourse[courseName]) errorsByCourse[courseName].push(translate[language].unknownHolding);
          else errorsByCourse[courseName] = [translate[language].unknownHolding];
        } else {
          holdingId = holding._id;
        }
      }
    }

    let operationsRepresentativeId = null;
    if (!course.operationsRepresentative) {
      if (errorsByCourse[courseName]) {
        errorsByCourse[courseName].push(translate[language].missingOperationsRepresentative);
      } else errorsByCourse[courseName] = [translate[language].missingOperationsRepresentative];
    } else if (!course.operationsRepresentative.match(EMAIL_VALIDATION)) {
      if (errorsByCourse[courseName]) {
        errorsByCourse[courseName].push(translate[language].incorrectEmailForOperationsRepresentative);
      } else errorsByCourse[courseName] = [translate[language].incorrectEmailForOperationsRepresentative];
    } else {
      const operationsRepresentative = await User
        .findOne(
          {
            'local.email': course.operationsRepresentative.toLowerCase(),
            'role.vendor': trainingOrganisationManagerRole._id,
          },
          { _id: 1 })
        .lean();
      operationsRepresentativeId = get(operationsRepresentative, '_id');
      if (!operationsRepresentative) {
        if (errorsByCourse[courseName]) {
          errorsByCourse[courseName].push(translate[language].unknownOperationsRepresentative);
        } else errorsByCourse[courseName] = [translate[language].unknownOperationsRepresentative];
      }
    }

    let salesRepresentativeId = null;
    if (course.salesRepresentative) {
      if (!course.salesRepresentative.match(EMAIL_VALIDATION)) {
        if (errorsByCourse[courseName]) {
          errorsByCourse[courseName].push(translate[language].incorrectEmailForSalesRepresentative);
        } else errorsByCourse[courseName] = [translate[language].incorrectEmailForSalesRepresentative];
      } else {
        const salesRepresentative = await User
          .findOne(
            {
              'local.email': course.salesRepresentative.toLowerCase(),
              'role.vendor': trainingOrganisationManagerRole._id,
            },
            { _id: 1 })
          .lean();
        salesRepresentativeId = get(salesRepresentative, '_id');
        if (!salesRepresentative) {
          if (errorsByCourse[courseName]) {
            errorsByCourse[courseName].push(translate[language].unknownSalesRepresentative);
          } else errorsByCourse[courseName] = [translate[language].unknownSalesRepresentative];
        }
      }
    }

    let formattedDate = '';
    if (course.estimatedStartDate) {
      const date = new Date(course.estimatedStartDate);
      const isValid = !Number.isNaN(date.getTime());
      if (isValid) {
        formattedDate = CompaniDate(date).toISO();
      } else if (errorsByCourse[courseName]) errorsByCourse[courseName].push(translate[language].incorrectDate);
      else errorsByCourse[courseName] = [translate[language].incorrectDate];
    }

    let maxTrainees = null;
    if ([INTRA, INTRA_HOLDING].includes(courseType)) {
      if (!course.maxTrainees) {
        if (errorsByCourse[courseName]) errorsByCourse[courseName].push(translate[language].missingMaxTrainees);
        else errorsByCourse[courseName] = [translate[language].missingMaxTrainees];
      } else {
        const parsedMaxTrainees = Number(course.maxTrainees);
        if (!Number.isInteger(parsedMaxTrainees) || parsedMaxTrainees <= 0) {
          if (errorsByCourse[courseName]) errorsByCourse[courseName].push(translate[language].invalidMaxTrainees);
          else errorsByCourse[courseName] = [translate[language].invalidMaxTrainees];
        } else {
          maxTrainees = parsedMaxTrainees;
        }
      }
    } else if (course.maxTrainees) {
      if (errorsByCourse[courseName]) errorsByCourse[courseName].push(translate[language].unexpectedMaxTrainees);
      else errorsByCourse[courseName] = [translate[language].unexpectedMaxTrainees];
    }

    let expectedBillsCount = null;
    if (courseType === INTRA) {
      if (course.expectedBillsCount) {
        const parsedExpectedBillsCount = Number(course.expectedBillsCount);
        if (!Number.isInteger(parsedExpectedBillsCount) || parsedExpectedBillsCount < 0) {
          if (errorsByCourse[courseName]) {
            errorsByCourse[courseName].push(translate[language].invalidExpectedBillsCount);
          } else errorsByCourse[courseName] = [translate[language].invalidExpectedBillsCount];
        } else {
          expectedBillsCount = parsedExpectedBillsCount;
        }
      }
    } else if (course.expectedBillsCount) {
      if (errorsByCourse[courseName]) errorsByCourse[courseName].push(translate[language].unexpectedBillCount);
      else errorsByCourse[courseName] = [translate[language].unexpectedBillCount];
    }

    const prices = {};
    if (courseType === INTRA) {
      if (course.globalPrice) {
        const globalPrice = Number(course.globalPrice);
        if (Number.isNaN(globalPrice) || globalPrice <= 0) {
          if (errorsByCourse[courseName]) errorsByCourse[courseName].push(translate[language].invalidGlobalPrice);
          else errorsByCourse[courseName] = [translate[language].invalidGlobalPrice];
        } else prices.global = globalPrice;
      }
      if (course.trainerFees) {
        if (!course.globalPrice) {
          if (errorsByCourse[courseName]) errorsByCourse[courseName].push(translate[language].missingGlobalPrice);
          else errorsByCourse[courseName] = [translate[language].missingGlobalPrice];
        }
        const trainerFees = Number(course.trainerFees);
        if (Number.isNaN(trainerFees) || trainerFees <= 0) {
          if (errorsByCourse[courseName]) errorsByCourse[courseName].push(translate[language].invalidTrainerFees);
          else errorsByCourse[courseName] = [translate[language].invalidTrainerFees];
        } else prices.trainerFees = trainerFees;
      }
    } else if (course.globalPrice || course.trainerFees) {
      if (errorsByCourse[courseName]) errorsByCourse[courseName].push(translate[language].unexpectedPrice);
      else errorsByCourse[courseName] = [translate[language].unexpectedPrice];
    }

    let hasCertifyingTest = null;
    if (!course.hasCertifyingTest) {
      if (errorsByCourse[courseName]) errorsByCourse[courseName].push(translate[language].missingHasCertifyingTest);
      else errorsByCourse[courseName] = [translate[language].missingHasCertifyingTest];
    } else if (!['true', 'false'].includes(course.hasCertifyingTest.toLowerCase())) {
      if (errorsByCourse[courseName]) errorsByCourse[courseName].push(translate[language].invalidHasCertifyingTest);
      else errorsByCourse[courseName] = [translate[language].invalidHasCertifyingTest];
    } else {
      hasCertifyingTest = course.hasCertifyingTest.toLowerCase() === 'true';
    }

    if (!course.certificateGenerationMode) {
      if (errorsByCourse[courseName]) {
        errorsByCourse[courseName].push(translate[language].missingCertificateGenerationMode);
      } else errorsByCourse[courseName] = [translate[language].missingCertificateGenerationMode];
    } else if (![GLOBAL, MONTHLY].includes(course.certificateGenerationMode.toLowerCase())) {
      if (errorsByCourse[courseName]) {
        errorsByCourse[courseName].push(translate[language].invalidCertificateGenerationMode);
      } else errorsByCourse[courseName] = [translate[language].invalidCertificateGenerationMode];
    }

    if (!course.tradeName) {
      if (errorsByCourse[courseName]) errorsByCourse[courseName].push(translate[language].missingTradeName);
      else errorsByCourse[courseName] = [translate[language].missingTradeName];
    }

    const billingPurchaseList = [];
    for (const column of costColumns) {
      if (!course[column.key]) continue;

      const cost = NumbersHelper.toFixedToFloat(Number(course[column.key]));
      if (Number.isNaN(cost) || cost <= 0) {
        if (errorsByCourse[courseName]) errorsByCourse[courseName].push(translate[language][column.error]);
        else errorsByCourse[courseName] = [translate[language][column.error]];
      } else billingPurchaseList.push({ billingItem: column.billingItem, price: cost, count: 1 });
    }

    if (!errorsByCourse[courseName]) {
      formattedCourseList.push({
        subProgram: course.subProgram,
        type: courseType,
        ...(courseType === INTRA && { company: companyId }),
        ...(courseType === INTRA_HOLDING && { holding: holdingId }),
        operationsRepresentative: operationsRepresentativeId,
        ...salesRepresentativeId && { salesRepresentative: salesRepresentativeId },
        ...(formattedDate && { estimatedStartDate: formattedDate }),
        ...(maxTrainees && { maxTrainees }),
        ...(expectedBillsCount && { expectedBillsCount }),
        ...(course.misc && { misc: course.misc.slice(0, 100) }),
        ...(Object.keys(prices).length && { prices }),
        hasCertifyingTest,
        certificateGenerationMode: course.certificateGenerationMode.toLowerCase(),
        tradeName: course.tradeName.slice(0, 200),
        ...(billingPurchaseList.length && { billingPurchaseList }),
      });
    }

    i += 1;
  }

  if (Object.keys(errorsByCourse).length) {
    const error = Boom.badData();
    error.output.payload.errorsByCourse = errorsByCourse;
    throw error;
  }

  return formattedCourseList;
};

exports.authorizeGetAllDocuments = async (req) => {
  const { credentials } = req.auth;
  const loggedUserVendorRole = get(credentials, 'role.vendor.name');
  if (!loggedUserVendorRole && !req.query.isClientInterface) throw Boom.forbidden();

  const course = await Course.findOne({ _id: req.params._id }, { companies: 1 }).lean();
  if (!course) throw Boom.notFound();

  if (req.query.isClientInterface) {
    if (!has(credentials, 'role.client')) throw Boom.badRequest();
    const hasAccessToCompany = course.companies
      .some(company => UtilsHelper.hasUserAccessToCompany(credentials, company));
    if (!hasAccessToCompany) throw Boom.forbidden();
  }
  return null;
};

exports.authorizeCourseBillingPurchaseAddition = async (req) => {
  const { billingItem } = req.payload;

  const billingItemExists = await CourseBillingItem.countDocuments({ _id: billingItem, type: COURSE }, { limit: 1 });
  if (!billingItemExists) throw Boom.notFound();

  const course = await Course.findOne({ _id: req.params._id }).lean();
  if (!course) throw Boom.notFound();

  if (course.billingPurchaseList?.find(p => UtilsHelper.areObjectIdsEquals(p.billingItem, billingItem))) {
    throw Boom.conflict(translate[language].courseBillingItemAlreadyAddedToCourse);
  }

  return null;
};

exports.authorizeCourseBillingPurchaseEdition = async (req) => {
  const { _id: courseId, billingPurchaseId } = req.params;

  const course = await Course
    .findOne({ _id: courseId, 'billingPurchaseList._id': billingPurchaseId })
    .populate({ path: 'billingPurchaseList', select: 'billingItem', populate: { path: 'billingItem', select: 'type' } })
    .lean();
  if (!course) throw Boom.notFound();
  const billingPurchase = course.billingPurchaseList
    .find(p => UtilsHelper.areObjectIdsEquals(billingPurchaseId, p._id));
  if (!req.payload) {
    if (billingPurchase.billingItem.type !== COURSE) throw Boom.forbidden();
  } else if (![COURSE, TRAINER_SALARY].includes(billingPurchase.billingItem.type)) {
    const { price, count } = req.payload;
    const isPriceOrCountEdited = price !== billingPurchase.price || count !== billingPurchase.count;
    if (isPriceOrCountEdited) throw Boom.forbidden();
  }

  return null;
};

const checkInterruptionEditionRights = (course, credentials) => {
  if (!course) throw Boom.notFound();
  if (course.archivedAt) throw Boom.forbidden();

  const userVendorRole = get(credentials, 'role.vendor.name');
  if (![TRAINING_ORGANISATION_MANAGER, VENDOR_ADMIN].includes(userVendorRole)) throw Boom.forbidden();
};

const checkInterruptionDates = (payload, otherInterruptions) => {
  if (payload.endDate && !CompaniDate(payload.startDate).isBefore(payload.endDate)) {
    throw Boom.badRequest(translate[language].interruptionEndDateBeforeStartDate);
  }

  if (!payload.endDate && otherInterruptions.some(interruption => !interruption.endDate)) {
    throw Boom.conflict(translate[language].ongoingInterruptionAlreadyExists);
  }

  const isOverlapping = otherInterruptions.some(interruption =>
    (!interruption.endDate || CompaniDate(payload.startDate).isBefore(interruption.endDate)) &&
    (!payload.endDate || CompaniDate(interruption.startDate).isBefore(payload.endDate)));
  if (isOverlapping) throw Boom.conflict(translate[language].interruptionsOverlap);
};

exports.authorizeInterruptionAddition = async (req) => {
  const { params: { _id: courseId }, payload, auth: { credentials } } = req;

  const course = await Course.findOne({ _id: courseId }, { interruptions: 1, archivedAt: 1 }).lean();
  checkInterruptionEditionRights(course, credentials);

  checkInterruptionDates(payload, course.interruptions || []);

  return null;
};

exports.authorizeInterruptionEdition = async (req) => {
  const { params: { _id: courseId, interruptionId }, payload, auth: { credentials } } = req;

  const course = await Course
    .findOne({ _id: courseId, 'interruptions._id': interruptionId }, { interruptions: 1, archivedAt: 1 })
    .lean();
  checkInterruptionEditionRights(course, credentials);

  const otherInterruptions = course.interruptions
    .filter(interruption => !UtilsHelper.areObjectIdsEquals(interruption._id, interruptionId));
  checkInterruptionDates(payload, otherInterruptions);

  return null;
};

exports.authorizeInterruptionDeletion = async (req) => {
  const { params: { _id: courseId, interruptionId }, auth: { credentials } } = req;

  const course = await Course
    .findOne({ _id: courseId, 'interruptions._id': interruptionId }, { archivedAt: 1 })
    .lean();
  checkInterruptionEditionRights(course, credentials);

  return null;
};

exports.authorizeTrainerBillsGet = async (req) => {
  try {
    const { trainer: trainerId } = req.query;

    if (trainerId) {
      const trainer = await User.countDocuments({ _id: trainerId, 'role.vendor': { $exists: true } });
      if (!trainer) throw Boom.notFound();
    }

    return null;
  } catch (e) {
    req.log('error', e);
    return Boom.isBoom(e) ? e : Boom.badImplementation(e);
  }
};
