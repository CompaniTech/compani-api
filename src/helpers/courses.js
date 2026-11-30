const { ObjectId } = require('mongodb');
const path = require('path');
const get = require('lodash/get');
const pick = require('lodash/pick');
const has = require('lodash/has');
const uniqBy = require('lodash/uniqBy');
const isEmpty = require('lodash/isEmpty');
const omit = require('lodash/omit');
const groupBy = require('lodash/groupBy');
const keyBy = require('lodash/keyBy');
const mapValues = require('lodash/mapValues');
const set = require('lodash/set');
const fs = require('fs');
const os = require('os');
const Boom = require('@hapi/boom');
const { isObjectIdOrHexString } = require('mongoose');
const { CompaniDate } = require('./dates/companiDates');
const Company = require('../models/Company');
const Course = require('../models/Course');
const Gsheets = require('../models/Google/Sheets');
const User = require('../models/User');
const UserCompany = require('../models/UserCompany');
const Questionnaire = require('../models/Questionnaire');
const QuestionnaireHistory = require('../models/QuestionnaireHistory');
const CourseSmsHistory = require('../models/CourseSmsHistory');
const ActivityHistory = require('../models/ActivityHistory');
const Attendance = require('../models/Attendance');
const SubProgram = require('../models/SubProgram');
const TrainingContract = require('../models/TrainingContract');
const TrainerMission = require('../models/TrainerMission');
const StudyTrack = require('../models/StudyTrack');
const CourseRepository = require('../repositories/CourseRepository');
const UtilsHelper = require('./utils');
const DatesUtilsHelper = require('./dates/utils');
const ZipHelper = require('./zip');
const SmsHelper = require('./sms');
const CourseBillsHelper = require('./courseBills');
const CourseCreditNotesHelper = require('./courseCreditNotes');
const DocxHelper = require('./docx');
const FileHelper = require('./file');
const GCloudStorageHelper = require('./gCloudStorage');
const StepsHelper = require('./steps');
const TrainingContractsHelper = require('./trainingContracts');
const TrainerMissionsHelper = require('./trainerMissions');
const UserCompaniesHelper = require('./userCompanies');
const StudyTracksHelper = require('./studyTracks');
const drive = require('../models/Google/Drive');
const {
  INTRA,
  INTER_B2B,
  COURSE_SMS,
  STRICTLY_E_LEARNING,
  BLENDED,
  DRAFT,
  REJECTED,
  ON_SITE,
  E_LEARNING,
  WEBAPP,
  VENDOR_ADMIN,
  TRAINING_ORGANISATION_MANAGER,
  TRAINER,
  CLIENT_ADMIN,
  COACH,
  REMOTE,
  OPERATIONS,
  HHhMM,
  DD_MM_YYYY,
  HH_MM,
  PT0S,
  DAY,
  VENDOR_ROLES,
  COURSE,
  TRAINEE,
  PEDAGOGY,
  QUESTIONNAIRE,
  INTRA_HOLDING,
  ALL_WORD,
  PDF,
  CUSTOM,
  OFFICIAL,
  SHORT_DURATION_H_MM,
  END_COURSE,
  DAY_D_MONTH_YEAR,
  MOBILE,
  SINGLE,
  TRAINER_ADDITION,
  TRAINER_DELETION,
  COURSE_RESTART,
  COURSE_INTERRUPTION,
  MONTHLY,
  PRESENT,
  MISSING,
  SECOND,
  MONTH,
  TRAINER_SALARY,
  PARTIALLY_INVOICED,
  NOT_INVOICED,
  INVOICED,
  PAID,
  VAEI_COACH,
  ARCHITECT,
  INTER_B2C,
} = require('./constants');
const CompaniesHelper = require('./companies');
const CourseHistoriesHelper = require('./courseHistories');
const EmailHelper = require('./email');
const gDriveStorageHelper = require('./gDriveStorage');
const NotificationHelper = require('./notifications');
const UsersHelper = require('./users');
const VendorCompaniesHelper = require('./vendorCompanies');
const InterAttendanceSheet = require('../data/pdf/attendanceSheet/interAttendanceSheet');
const IntraAttendanceSheet = require('../data/pdf/attendanceSheet/intraAttendanceSheet');
const CourseConvocation = require('../data/pdf/courseConvocation');
const CompletionCertificatePdf = require('../data/pdf/completionCertificate');
const TrainingContractPdf = require('../data/pdf/trainingContract');
const CourseBill = require('../models/CourseBill');
const CourseSlot = require('../models/CourseSlot');
const TrainerBill = require('../models/TrainerBill');
const CourseHistory = require('../models/CourseHistory');
const CompletionCertificate = require('../models/CompletionCertificate');
const CourseBillingItem = require('../models/CourseBillingItem');
const { CompaniDuration } = require('./dates/companiDurations');
const NumbersHelper = require('./numbers');

exports.createCourse = async (payload, credentials) => {
  let coursePayload = payload.company
    ? { ...omit(payload, ['company', 'coach', 'architect']), companies: [payload.company] }
    : omit(payload, ['coach', 'architect']);

  const subProgram = await SubProgram
    .findOne({ _id: payload.subProgram }, { steps: 1, sheetTemplateId: 1, folderId: 1, trainerPriceVersions: 1 })
    .populate({ path: 'steps', select: '_id type theoreticalDuration' })
    .lean();

  if (payload.type === SINGLE) {
    const company = await UserCompany
      .findOne(
        { user: payload.trainee, $or: [{ endDate: { $gt: CompaniDate().toISO() } }, { endDate: { $exists: false } }] },
        { company: 1 }
      )
      .lean();

    const trainee = await User
      .findOne({ _id: payload.trainee }, { identity: 1, 'local.email': 1, contact: 1 })
      .populate({ path: 'company', populate: { path: 'company', select: 'name' } })
      .lean();

    if (subProgram.folderId && subProgram.sheetTemplateId) {
      const { folderId, gSheetId } = await gDriveStorageHelper.createCourseFolderAndSheet({
        traineeName: UtilsHelper.formatIdentity(trainee.identity, 'FL'),
        traineeEmail: trainee.local.email,
        traineePhone: UtilsHelper.formatPhone(trainee.contact || {}),
        traineeCompany: trainee.company.name,
        parentFolderId: subProgram.folderId,
        templateId: subProgram.sheetTemplateId,
        ...payload.coach && { coach: payload.coach },
        ...payload.architect && { architect: payload.architect },
      });

      coursePayload.folderId = folderId;
      coursePayload.gSheetId = gSheetId;
    }

    coursePayload = { ...omit(coursePayload, 'trainee'), companies: [company.company] };
    const courseContent = 'Vous y trouverez tous les rendez-vous de la formation ainsi que les modules théoriques '
      + '(e-learning) pour vous accompagner dans cette formation.';
    await EmailHelper.sendWelcome(TRAINEE, trainee.local.email, courseContent);

    if (get(trainee, 'contact.phone')) {
      await SmsHelper.send({
        tag: COURSE_SMS,
        content: 'Téléchargez et connectez vous à l\'application Compani via ce lien https://apple.co/33kKzcU (Apple) '
          + 'ou https://bit.ly/3en5OkF (Android) et explorez vos premiers e-learnings !',
        recipient: `${trainee.contact.countryCode}${trainee.contact.phone.substring(1)}`,
        sender: 'Compani',
      });
    }
  }

  if (payload.prices) {
    coursePayload = {
      ...coursePayload,
      prices: [{
        global: payload.prices.global,
        ...payload.prices.trainerFees && { trainerFees: payload.prices.trainerFees },
        company: coursePayload.companies[0],
      }],
    };
  }

  const course = await Course.create(coursePayload);

  const steps = subProgram.steps.filter(step => [REMOTE, ON_SITE].includes(step.type));
  if (course.type !== SINGLE) {
    const lastPriceVersion = UtilsHelper.getLastVersion(subProgram.trainerPriceVersions || [], 'effectiveDate');
    if (lastPriceVersion) {
      const hasPriceAndDurationForEveryStep = steps.length && steps.every(step => step.theoreticalDuration &&
        lastPriceVersion.prices.some(p => UtilsHelper.areObjectIdsEquals(p.step, step._id)));

      if (hasPriceAndDurationForEveryStep) {
        const totalPrice = steps.reduce((acc, step) => {
          // Several prices for the same step mean it is differentiated by trainer role (e.g. co-intervention) :
          // the step's total cost is the sum of every role's rate, not just one of them.
          const stepPrices = lastPriceVersion.prices.filter(p => UtilsHelper.areObjectIdsEquals(p.step, step._id));
          const stepHourlyAmount = stepPrices.reduce((sum, p) => NumbersHelper.add(sum, p.hourlyAmount), 0);
          const stepDurationInHours = CompaniDuration(step.theoreticalDuration).asHours();

          return NumbersHelper.add(acc, NumbersHelper.multiply(stepHourlyAmount, stepDurationInHours));
        }, 0);

        const trainerSalaryBillingItem = await CourseBillingItem.findOne({ type: TRAINER_SALARY }, { _id: 1 }).lean();
        if (trainerSalaryBillingItem) {
          await exports.addBillingPurchase(
            course._id,
            { billingItem: trainerSalaryBillingItem._id, price: NumbersHelper.toNumber(totalPrice), count: 1 }
          );
        }
      }
    }
  }

  if (course.estimatedStartDate) {
    await CourseHistoriesHelper.createHistoryOnEstimatedStartDateEdition(
      course._id,
      credentials._id,
      payload.estimatedStartDate
    );
  }

  const slots = steps.map(step => ({ course: course._id, step: step._id }));

  if (slots.length) await CourseSlot.insertMany(slots);

  if (course.type === SINGLE) {
    await exports.addTrainee(course._id, { trainee: payload.trainee }, credentials);
  }

  return course;
};

exports.getTotalTheoreticalDuration = course => (course.subProgram.steps.length
  ? course.subProgram.steps.reduce(
    (acc, value) => (value.theoreticalDuration ? acc.add(value.theoreticalDuration) : acc),
    CompaniDuration()
  ).toISO()
  : PT0S
);

const listStrictlyElearningForCompany = async (query, origin) => {
  const courses = await CourseRepository.findCourseAndPopulate(
    { ...omit(query, 'company'), accessRules: { $in: [query.company, []] } },
    origin
  );

  return courses.map(course => ({
    ...course,
    totalTheoreticalDuration: exports.getTotalTheoreticalDuration(course),
    trainees: course.trainees.filter(t =>
      (t.company ? UtilsHelper.areObjectIdsEquals(t.company._id, query.company) : false)),
  }));
};

const listBlendedForCompany = async (query, origin) => {
  const courses = await CourseRepository.findCourseAndPopulate(
    { ...omit(query, ['company']), companies: query.company },
    origin,
    true
  );

  // We sort courses by _id to have a consistent sort in the kanban even for two courses with same lastSlot's startDate
  const intraOrSingleCourses = courses
    .filter(course => [INTRA, SINGLE].includes(course.type))
    .sort((a, b) => UtilsHelper.sortStrings(a._id.toHexString(), b._id.toHexString()));
  const interOrIntraHoldingCourses = courses
    .filter(course => [INTER_B2B, INTRA_HOLDING].includes(course.type))
    .sort((a, b) => UtilsHelper.sortStrings(a._id.toHexString(), b._id.toHexString()));

  const traineesCompanyForCourseList = {};
  for (const course of interOrIntraHoldingCourses) {
    const traineesCompanyAtCourseRegistration = await CourseHistoriesHelper
      .getCompanyAtCourseRegistrationList({ key: COURSE, value: course._id }, { key: TRAINEE, value: course.trainees });
    const traineesCompany = mapValues(keyBy(traineesCompanyAtCourseRegistration, 'trainee'), 'company');

    traineesCompanyForCourseList[course._id] = traineesCompany;
  }

  return [
    ...intraOrSingleCourses,
    ...interOrIntraHoldingCourses
      .map(course => ({
        ...course,
        trainees: course.trainees
          .filter(tId => UtilsHelper.areObjectIdsEquals(traineesCompanyForCourseList[course._id][tId], query.company)),
      })),
  ];
};

const formatQuery = (query, credentials) => {
  const formattedQuery = omit(UtilsHelper.formatQueryWithArchive(query), ['holding', 'trainer']);

  if (has(query, 'holding')) {
    set(formattedQuery, '$or', [{ companies: { $in: credentials.holding.companies } }, { holding: query.holding }]);
  }

  if (has(query, 'trainer')) set(formattedQuery, 'trainers', query.trainer);

  if (Array.isArray(query.type)) set(formattedQuery, 'type', { $in: query.type });

  return formattedQuery;
};

const formatCourseStepsList = (course, trainerIdRequestingOperations = null) => {
  if (course.subProgram.isStrictlyELearning) return [];

  const courseName = course.tradeName;
  const courseMisc = course.misc || '';
  const courseSteps = get(course, 'subProgram.steps');
  const stepSlotsList = groupBy(
    course.slots
      .filter(s => get(s, 'step._id') &&
        (!trainerIdRequestingOperations || UtilsHelper.doesArrayIncludeId(s.trainers, trainerIdRequestingOperations))),
    s => s.step._id
  );

  return Object.entries(stepSlotsList)
    .filter(([, stepSlots]) => !!stepSlots.find(slot => CompaniDate().isBefore(slot.endDate)))
    .map(([stepId, stepSlots]) => {
      const nextSlot = stepSlots.find(slot => CompaniDate().isBefore(slot.endDate));
      const slotsSorted = stepSlots.sort(DatesUtilsHelper.ascendingSortBy('endDate'));
      const stepIndex = courseSteps.map(step => step._id.toHexString()).indexOf(stepId);

      return {
        name: courseName,
        misc: courseMisc,
        stepIndex,
        nextSlot: nextSlot.endDate,
        type: nextSlot.step.type,
        slots: slotsSorted.map(s => s.endDate),
        _id: slotsSorted[0]._id,
        progress: courseSteps[stepIndex].progress,
        courseId: course._id,
      };
    });
};

const listForOperations = async (query, origin, credentials) => {
  if (query.company && query.format === STRICTLY_E_LEARNING) {
    return listStrictlyElearningForCompany(query, origin);
  }
  const formattedQuery = formatQuery(query, credentials);
  if (query.company) return listBlendedForCompany(formattedQuery, origin);

  const courses = await CourseRepository.findCourseAndPopulate(formattedQuery, origin);

  if (query.format === STRICTLY_E_LEARNING) {
    return courses
      .map(course => ({ ...course, totalTheoreticalDuration: exports.getTotalTheoreticalDuration(course) }));
  }

  if (origin === MOBILE) {
    return {
      courses: courses.sort((a, b) => UtilsHelper.sortStrings(a._id.toHexString(), b._id.toHexString())),
      nextSteps: courses.map(c => formatCourseStepsList(c, query.trainer))
        .flat()
        .filter(step => step.slots && step.slots.length)
        .sort(DatesUtilsHelper.ascendingSortBy('nextSlot')),
    };
  }

  return courses.sort((a, b) => UtilsHelper.sortStrings(a._id.toHexString(), b._id.toHexString()));
};

const listForPedagogy = async (query, origin, credentials) => {
  const traineeOrTutorId = query.trainee || get(credentials, '_id');
  const shouldQueryCompanies = !!query.holding || !!query.company;
  const companies = [];
  if (query.holding) companies.push(...credentials.holding.companies);
  if (query.company) companies.push(query.company);

  const courses = await Course.find(
    {
      $and: [
        { $or: [{ trainees: traineeOrTutorId }, { tutors: traineeOrTutorId }] },
        {
          $or: [
            {
              format: STRICTLY_E_LEARNING,
              ...(shouldQueryCompanies && { $or: [{ accessRules: [] }, { accessRules: { $in: companies } }] }),
            },
            { format: BLENDED, ...(shouldQueryCompanies && { companies: { $in: companies } }) },
          ],
        },
      ],
    },
    { _id: 1, tutors: 1 }
  )
    .lean();

  const traineeCourseIds = [];
  const tutorCourseIds = [];
  courses.forEach((course) => {
    if (UtilsHelper.doesArrayIncludeId(course.tutors, traineeOrTutorId)) tutorCourseIds.push(course._id);
    else traineeCourseIds.push(course._id);
  });

  let traineeCourses = [];
  let tutorCourses = [];

  if (traineeCourseIds.length) {
    traineeCourses = await Course
      .find({ _id: { $in: traineeCourseIds } }, { _id: 1, misc: 1, type: 1, format: 1, tradeName: 1 })
      .populate({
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
      })
      .populate({
        path: 'slots',
        select: 'startDate endDate step trainees trainers',
        populate: [
          { path: 'step', select: 'type durationCountedPerTrainer' },
          {
            path: 'attendances',
            match: { trainee: traineeOrTutorId, ...(shouldQueryCompanies && { company: { $in: companies } }) },
            options: {
              isVendorUser: [TRAINING_ORGANISATION_MANAGER, VENDOR_ADMIN]
                .includes(get(credentials, 'role.vendor.name')),
              requestingOwnInfos: UtilsHelper.areObjectIdsEquals(traineeOrTutorId, credentials._id),
            },
          },
        ],
      })
      .lean({ autopopulate: true, virtuals: true });
  }

  if (tutorCourseIds.length) {
    tutorCourses = await Course
      .find({ _id: { $in: tutorCourseIds } }, { _id: 1, misc: 1, type: 1, format: 1, tutors: 1, tradeName: 1 })
      .populate({
        path: 'subProgram',
        select: 'program steps',
        populate: [
          { path: 'program', select: 'image description' },
          { path: 'steps', select: 'type theoreticalDuration' },
        ],
      })
      .lean();
  }

  let filteredTraineeCourses = traineeCourses;
  if (shouldQueryCompanies) {
    const companyAtCourseRegistration = await CourseHistoriesHelper.getCompanyAtCourseRegistrationList(
      { key: TRAINEE, value: traineeOrTutorId }, { key: COURSE, value: courses.map(course => course._id) }
    );
    const traineeCompanies = mapValues(keyBy(companyAtCourseRegistration, 'course'), 'company');
    filteredTraineeCourses = traineeCourses
      .filter(course => course.format === STRICTLY_E_LEARNING ||
        UtilsHelper.doesArrayIncludeId(companies, traineeCompanies[course._id]));
  }

  const shouldComputePresence = true;

  const onGoing = [];
  const achieved = [];
  const formattedTraineeCourses = filteredTraineeCourses
    .map((course) => {
      const courseWithProgress = exports.formatCourseWithProgress(course, traineeOrTutorId, shouldComputePresence);

      if (origin === MOBILE) {
        let progress;
        if (courseWithProgress.format === STRICTLY_E_LEARNING) progress = courseWithProgress.progress.eLearning || 0;
        else progress = courseWithProgress.progress.blended || 0;
        if (progress < 1) onGoing.push(courseWithProgress);
        else achieved.push(courseWithProgress);
      }

      return courseWithProgress;
    });

  if (origin === MOBILE) {
    return {
      tutorCourses,
      traineeCourses: { onGoing, achieved },
      nextSteps: onGoing.map(c => formatCourseStepsList(c))
        .flat()
        .filter(step => step.slots && step.slots.length)
        .sort(DatesUtilsHelper.ascendingSortBy('nextSlot')),
    };
  }
  return { tutorCourses, traineeCourses: formattedTraineeCourses };
};

exports.list = async (query, credentials) => {
  const filteredQuery = omit(query, ['origin', 'action']);
  return query.action === OPERATIONS
    ? listForOperations(filteredQuery, query.origin, credentials)
    : listForPedagogy(filteredQuery, query.origin, credentials);
};

exports.getCourseProgress = (steps) => {
  if (!steps || !steps.length) return {};

  const blendedStepsCombinedProgress = steps
    .map(step => (has(step, 'progress.live') ? step.progress.live : step.progress.eLearning))
    .reduce((acc, value) => acc + value, 0);

  const elearningProgressSteps = steps.filter(step => has(step, 'progress.eLearning'));
  const eLearningStepsCombinedProgress = elearningProgressSteps
    .map(step => step.progress.eLearning)
    .reduce((acc, value) => acc + value, 0);

  const presenceProgressSteps = steps.filter(step => step.progress.presence);
  const combinedPresenceProgress = presenceProgressSteps.length
    ? {
      attendanceDuration: presenceProgressSteps
        .map(step => step.progress.presence.attendanceDuration)
        .reduce((acc, attendanceDuration) => acc.add(attendanceDuration), CompaniDuration())
        .toISO(),
      maxDuration: presenceProgressSteps
        .map(step => step.progress.presence.maxDuration)
        .reduce((acc, maxDuration) => acc.add(maxDuration), CompaniDuration())
        .toISO(),
    }
    : null;

  return {
    blended: blendedStepsCombinedProgress / steps.length,
    ...(elearningProgressSteps.length && { eLearning: eLearningStepsCombinedProgress / elearningProgressSteps.length }),
    ...(combinedPresenceProgress && { presence: combinedPresenceProgress }),
  };
};

const isConcernedBySlot = (slot, userId) => !slot.trainees || !userId ||
  UtilsHelper.doesArrayIncludeId(slot.trainees, userId);

exports.formatCourseWithProgress = (course, userId, shouldComputePresence = false, shouldFormatSlots = false) => {
  const slotsGroupedByStep = groupBy(course.slots, 'step._id');
  const steps = course.subProgram.steps
    .map((step) => {
      const slots = (slotsGroupedByStep[step._id] || []).filter(s => isConcernedBySlot(s, userId)) || [];

      return { ...step, slots, progress: StepsHelper.getProgress(step, slots, shouldComputePresence) };
    });

  return {
    ...course,
    ...shouldFormatSlots
      ? {
        slots: [...new Set(
          course.slots
            .filter(slot => isConcernedBySlot(slot, userId))
            .map(slot => UtilsHelper.capitalize(CompaniDate(slot.startDate).format(DAY_D_MONTH_YEAR)))
        )],
      }
      : { slots: course.slots.filter(slot => isConcernedBySlot(slot, userId)) },
    subProgram: { ...course.subProgram, steps },
    progress: exports.getCourseProgress(steps),
  };
};

const _formatUserWithGenericContactInfos = user => ({
  ...omit(user, 'contact'),
  local: { email: process.env.MANAGEMENT_COMPANI_EMAIL },
});

const _formatSingleCourseInterlocutors = course => ({
  operationsRepresentative: _formatUserWithGenericContactInfos(course.operationsRepresentative),
  ...(course.contact && { contact: { _id: course.contact._id } }),
});

const getCourseForOperations = async (courseId, credentials, origin) => {
  const isRofOrAdmin = [VENDOR_ADMIN, TRAINING_ORGANISATION_MANAGER].includes(get(credentials, 'role.vendor.name'));
  const canSeeLoginCode = [VENDOR_ADMIN, TRAINING_ORGANISATION_MANAGER, TRAINER]
    .includes(get(credentials, 'role.vendor.name')) ||
    [CLIENT_ADMIN, COACH].includes(get(credentials, 'role.client.name'));
  const loginCodeSelect = canSeeLoginCode ? ' loginCode' : '';

  const fetchedCourse = await Course.findOne({ _id: courseId })
    .populate([
      {
        path: 'companies',
        select: 'name',
        ...(origin === WEBAPP && { populate: { path: 'holding', populate: { path: 'holding', select: 'name' } } }),
      },
      {
        path: 'trainees',
        select: 'identity.firstname identity.lastname local.email contact picture.link '
          + `firstMobileConnectionDate${loginCodeSelect}`,
        populate: { path: 'company' },
      },
      {
        path: 'companyRepresentative',
        select: 'identity.firstname identity.lastname contact local.email picture.link',
      },
      {
        path: 'subProgram',
        select: origin === WEBAPP ? 'program steps paymentPlans hourlyPaymentPlans archivedAt' : 'program steps',
        populate: [
          { path: 'program', select: 'learningGoals' },
          ...(origin === WEBAPP
            ? [
              {
                path: 'steps',
                select: 'name type theoreticalDuration durationCountedPerTrainer',
                populate: { path: 'activities', select: 'name type' },
              },
              { path: 'hourlyPaymentPlans.prices.step', select: 'name' },
            ]
            : [{ path: 'steps', select: 'name' }]
          ),
        ],
      },
      ...(origin === WEBAPP
        ? [
          {
            path: 'tutors',
            select: 'identity.firstname identity.lastname contact local.email picture.link '
              + `firstMobileConnectionDate${loginCodeSelect}`,
          },
          {
            path: 'slots',
            select: 'step startDate endDate address meetingLink trainees trainers trainerBillings',
            populate: [
              { path: 'trainers', select: 'identity' },
              ...(get(credentials, 'role.vendor.name')
                ? [{ path: 'missingAttendances', select: 'trainee', options: { isVendorUser: true } }]
                : []),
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
          ...get(credentials, 'role.vendor.name') ? [{ path: 'questionnaires' }] : [],
          ...(isRofOrAdmin
            ? [
              { path: 'trainerMissions', select: '_id trainer', options: { isVendorUser: true } },
              {
                path: 'bills',
                select: '_id companies hourlyPaymentPlan maturityDate',
                options: { isVendorUser: true },
              },
            ]
            : []),
        ]
        : [{
          path: 'slots',
          select: 'step startDate endDate trainees trainers',
          options: { sort: { startDate: 1 } },
          populate: {
            path: 'missingAttendances',
            select: 'trainee',
            options: { isVendorUser: !!get(credentials, 'role.vendor.name') },
          },
        }]
      ),
    ])
    .lean();

  let courseTrainees = fetchedCourse.trainees;
  const isBlended = fetchedCourse.format === BLENDED;
  if (isBlended) {
    const traineesCompanyAtCourseRegistration = await CourseHistoriesHelper.getCompanyAtCourseRegistrationList(
      { key: COURSE, value: courseId }, { key: TRAINEE, value: fetchedCourse.trainees.map(t => t._id) }
    );

    const traineesCompany = mapValues(keyBy(traineesCompanyAtCourseRegistration, 'trainee'), 'company');
    courseTrainees = fetchedCourse.trainees
      .map(trainee => ({ ...trainee, registrationCompany: traineesCompany[trainee._id] }));
  }

  // A coach/client_admin is not supposed to read infos on trainees from other companies
  // espacially for INTER_B2B courses.
  const trainees = get(credentials, 'role.vendor')
    ? courseTrainees
    : courseTrainees.filter(t => UtilsHelper
      .hasUserAccessToCompany(credentials, get(t, isBlended ? 'registrationCompany' : 'company')));

  const traineesIds = trainees.map(t => t._id);
  const slots = get(credentials, 'role.vendor')
    ? fetchedCourse.slots
    : (fetchedCourse.slots || [])
      .filter(s => !s.trainees || s.trainees.some(t => UtilsHelper.doesArrayIncludeId(traineesIds, t)))
      .map(s => (!s.trainees
        ? s
        : { ...s, trainees: s.trainees.filter(t => UtilsHelper.doesArrayIncludeId(traineesIds, t)) }
      ));

  return {
    ...fetchedCourse,
    totalTheoreticalDuration: exports.getTotalTheoreticalDuration(fetchedCourse),
    trainees,
    ...isBlended && { slots },
    ...(origin === WEBAPP && fetchedCourse.type === SINGLE && _formatSingleCourseInterlocutors(fetchedCourse)),
  };
};

const getCourseForQuestionnaire = async courseId => Course
  .findOne({ _id: courseId }, { subProgram: 1, type: 1, trainers: 1, trainees: 1, misc: 1, tradeName: 1 })
  .populate({ path: 'trainers', select: 'identity.firstname identity.lastname' })
  .populate({ path: 'trainees', select: 'identity.firstname identity.lastname local.email' })
  .populate({ path: 'subProgram', select: 'program', populate: [{ path: 'program', select: '_id' }] })
  .lean({ virtuals: true });

exports.getCourse = async (query, params, credentials) => {
  switch (query.action) {
    case QUESTIONNAIRE:
      return getCourseForQuestionnaire(params._id);
    case OPERATIONS:
      return getCourseForOperations(params._id, credentials, query.origin);
    case PEDAGOGY:
      return _getCourseForPedagogy(params._id, credentials);
    default:
      return null;
  }
};

exports.selectUserHistory = (histories) => {
  const groupedHistories = Object.values(groupBy(histories, 'user'));

  return groupedHistories.map(userHistories => UtilsHelper.getLastVersion(userHistories, 'createdAt'));
};

exports.formatActivity = (activity) => {
  const followUp = {};
  const filteredHistories = exports.selectUserHistory(activity.activityHistories);
  for (const history of filteredHistories) {
    for (const answer of history.questionnaireAnswersList) {
      const { answerList } = answer;
      if (answerList.length === 1 && !answerList[0].trim()) continue;

      if (!followUp[answer.card._id]) followUp[answer.card._id] = { ...answer.card, answers: [] };
      followUp[answer.card._id].answers.push(
        ...answerList.map(a => ({ answer: a, trainee: history.user, history: history._id }))
      );
    }
  }

  return {
    ...activity,
    followUp: Object.values(followUp),
    activityHistories: activity.activityHistories.map(a => a._id),
  };
};

exports.formatStep = step => ({ ...step, activities: step.activities.map(a => exports.formatActivity(a)) });

exports.getCourseFollowUp = async (course, query, credentials) => {
  const companies = [];
  if (query.company) companies.push(query.company);
  if (query.holding) companies.push(...credentials.holding.companies);
  const courseWithTrainees = query.trainee
    ? { trainees: [query.trainee] }
    : await Course.findOne({ _id: course }, { trainees: 1, format: 1 }).lean();

  const courseFollowUp = await Course.findOne({ _id: course }, { subProgram: 1 })
    .populate({
      path: 'subProgram',
      select: 'name steps',
      populate: {
        path: 'steps',
        select: 'name activities type',
        populate: {
          path: 'activities',
          select: 'name type',
          populate: { path: 'activityHistories', match: { user: { $in: courseWithTrainees.trainees } } },
        },
      },
    })
    .populate({
      path: 'trainees',
      select: `identity.firstname identity.lastname firstMobileConnectionDate${query.trainee ? '' : ' loginCode'}`,
      populate: { path: 'company' },
    })
    .lean();

  if (query.trainee) {
    return {
      trainee: exports.getTraineesWithElearningProgress(courseFollowUp.trainees, courseFollowUp.subProgram.steps)[0],
    };
  }

  let filteredTrainees;
  if (!companies.length) filteredTrainees = courseFollowUp.trainees;
  else if (courseWithTrainees.format === STRICTLY_E_LEARNING) {
    filteredTrainees = courseFollowUp.trainees.filter(t => UtilsHelper.doesArrayIncludeId(companies, t.company));
  } else {
    const traineesCompanyAtCourseRegistration = await CourseHistoriesHelper.getCompanyAtCourseRegistrationList(
      { key: COURSE, value: course }, { key: TRAINEE, value: courseFollowUp.trainees.map(t => t._id) }
    );
    const traineesCompany = mapValues(keyBy(traineesCompanyAtCourseRegistration, 'trainee'), 'company');
    filteredTrainees = courseFollowUp.trainees
      .filter(trainee => UtilsHelper.doesArrayIncludeId(companies, traineesCompany[trainee._id]));
  }

  return {
    ...courseFollowUp,
    subProgram: {
      ...courseFollowUp.subProgram,
      steps: courseFollowUp.subProgram.steps.map(s => exports.formatStep(s)),
    },
    trainees: exports.getTraineesWithElearningProgress(filteredTrainees, courseFollowUp.subProgram.steps),
  };
};

exports.getQuestionnaireAnswers = async (courseId) => {
  const course = await Course.findOne({ _id: courseId })
    .populate({
      path: 'subProgram',
      select: 'steps',
      populate: [
        {
          path: 'steps',
          select: 'activities',
          populate: {
            path: 'activities',
            populate: {
              path: 'activityHistories',
              populate: { path: 'questionnaireAnswersList.card', select: '-createdAt -updatedAt' },
            },
          },
        },
      ],
    })
    .lean();

  const courseActivities = get(course, 'subProgram.steps', []).map(step => step.activities).flat();
  const activitiesWithFollowUp = courseActivities.map(activity => exports.formatActivity(activity));

  return activitiesWithFollowUp.filter(act => act.followUp.length).map(act => act.followUp).flat();
};

const _computeTraineeElearningProgress = (traineeId, steps) => {
  const formattedSteps = steps
    .filter(step => step.type === E_LEARNING)
    .map((s) => {
      const traineeStep = {
        ...s,
        activities: s.activities.map(a => ({
          ...omit(a, 'groupedHistories'),
          activityHistories: a.groupedHistories[traineeId] || [],
        })),
      };

      return { ...traineeStep, progress: StepsHelper.getProgress(traineeStep) };
    });

  return { steps: formattedSteps, progress: exports.getCourseProgress(formattedSteps) };
};

exports.getTraineesWithElearningProgress = (trainees, steps) => {
  const stepsWithGroupedHistories = steps.map(s => ({
    ...s,
    activities: s.activities.map(a => ({ ...a, groupedHistories: groupBy(a.activityHistories, 'user') })),
  }));

  return trainees.map(t => ({ ...t, ..._computeTraineeElearningProgress(t._id, stepsWithGroupedHistories) }));
};

const _formatCourseForPedagogy = (course) => {
  const isOperationsRepresentativeContact = course.type === SINGLE &&
    UtilsHelper.areObjectIdsEquals(get(course, 'contact._id'), course.operationsRepresentative);
  const formattedCourse = omit(course, 'operationsRepresentative');
  if (!isOperationsRepresentativeContact) return formattedCourse;

  return { ...formattedCourse, contact: _formatUserWithGenericContactInfos(course.contact) };
};

const _getCourseForPedagogy = async (courseId, credentials) => {
  const fetchedCourse = await Course.findOne({ _id: courseId })
    .populate({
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
              { path: 'activityHistories', match: { user: credentials._id } },
              { path: 'cards', select: 'template' },
            ],
          },
        },
      ],
    })
    .populate({
      path: 'slots',
      select: 'startDate endDate step address meetingLink trainees trainers',
      populate: { path: 'step', select: 'type durationCountedPerTrainer' },
      options: { sort: { startDate: 1 } },
    })
    .populate({ path: 'slotsToPlan', select: '_id' })
    .populate({ path: 'trainers', select: 'identity.firstname identity.lastname biography picture' })
    .populate({ path: 'tutors', select: 'identity.firstname identity.lastname picture' })
    .populate({ path: 'contact', select: 'identity.firstname identity.lastname contact local.email' })
    .populate({
      path: 'attendanceSheets',
      match: { $or: [{ trainee: credentials._id }, { 'slots.traineesSignature.traineeId': credentials._id }] },
      options: { requestingOwnInfos: true },
      populate: [{ path: 'slots.slotId', select: 'startDate endDate step' }, { path: 'trainer', select: 'identity' }],
    })
    .populate({ path: 'questionnaires' })
    .select('_id misc format type trainees gSheetId certificateGenerationMode tradeName operationsRepresentative')
    .lean({ autopopulate: true, virtuals: true });

  const course = _formatCourseForPedagogy(fetchedCourse);
  const courseTrainerIds = course.trainers ? course.trainers.map(trainer => trainer._id) : [];
  const isTrainer = UtilsHelper.doesArrayIncludeId(courseTrainerIds, credentials._id);
  const courseTutorIds = course.tutors ? course.tutors.map(tutor => tutor._id) : [];
  const isTutor = UtilsHelper.doesArrayIncludeId(courseTutorIds, credentials._id);
  if (isTrainer) {
    const slotsGroupedByStep = groupBy(course.slots, 'step._id');

    return {
      ...omit(course, 'trainees'),
      slots: [...new Set(
        course.slots.map(slot => UtilsHelper.capitalize(CompaniDate(slot.startDate).format(DAY_D_MONTH_YEAR)))
      )],
      subProgram: {
        ...course.subProgram,
        steps: course.subProgram.steps.map((step) => {
          const slots = slotsGroupedByStep[step._id] || [];

          return {
            ...step,
            slots,
            activities: step.activities.map(activity => ({ ...omit(activity, 'activityHistories') })),
          };
        }),
      },
    };
  }

  if (!course.subProgram.isStrictlyELearning) {
    let areLastSlotAttendancesValidated = false;
    const TUTOR_SUBPROGRAM_IDS = process.env.TUTOR_SUBPROGRAM_IDS.split(',').map(id => new ObjectId(id));
    const isTutorCourse = UtilsHelper.doesArrayIncludeId(TUTOR_SUBPROGRAM_IDS, course.subProgram._id);
    if (!isTutor && !isTutorCourse && !get(course, 'slotsToPlan.length') &&
      course.certificateGenerationMode !== MONTHLY) {
      const slots = course.slots
        .filter(s => !s.trainees || UtilsHelper.doesArrayIncludeId(s.trainees, credentials._id));
      const attendances = await Attendance
        .countDocuments({ trainee: credentials._id, courseSlot: { $in: slots.map(s => s._id) } });
      areLastSlotAttendancesValidated = attendances === slots.length;
    }

    return {
      ...exports.formatCourseWithProgress(course, !isTutor ? credentials._id : null, false, true),
      areLastSlotAttendancesValidated,
      ...course.attendanceSheets && {
        attendanceSheets: course.attendanceSheets.map(as => ({
          ...as,
          ...as.slots && { slots: as.slots.map(s => ({ ...omit(s, 'slotId'), ...s.slotId })) },
        })),
      },
    };
  }

  return exports.formatCourseWithProgress(course, null, false, true);
};

exports.updateCourse = async (courseId, payload, credentials) => {
  let setFields = payload;
  let unsetFields = {};
  let pushFields = {};

  if (has(payload, 'certifiedTrainees') && !payload.certifiedTrainees.length) {
    setFields = omit(setFields, 'certifiedTrainees');
    unsetFields = { ...unsetFields, certifiedTrainees: '' };
  }

  if (payload.archivedAt === '') {
    setFields = omit(setFields, 'archivedAt');
    unsetFields = { ...unsetFields, archivedAt: '', isAbandoned: '' };
  }

  if (payload.salesRepresentative === '') {
    setFields = omit(setFields, 'salesRepresentative');
    unsetFields = { ...unsetFields, salesRepresentative: '' };
  }

  if (payload.contact === '') {
    setFields = omit(setFields, 'contact');
    unsetFields = { ...unsetFields, contact: '' };
  }

  if (payload.prices) {
    const course = await Course.findOne({ _id: courseId }, { prices: 1 }).lean();
    const courseAlreadyHasPriceForCompany = course.prices && course.prices
      .find(price => UtilsHelper.areObjectIdsEquals(price.company, payload.prices.company));
    if (!courseAlreadyHasPriceForCompany) {
      pushFields = { prices: payload.prices };
      setFields = { ...omit(setFields, 'prices') };
    } else {
      setFields = {
        ...setFields,
        prices: course.prices.map((p) => {
          let price = p;
          if (UtilsHelper.areObjectIdsEquals(p.company, payload.prices.company)) {
            if (payload.prices.global) price = { ...price, global: payload.prices.global };
            if (has(payload.prices, 'trainerFees')) {
              price = payload.prices.trainerFees
                ? { ...price, trainerFees: payload.prices.trainerFees }
                : { ...omit(price, 'trainerFees') };
            }
          }
          return price;
        }),
      };
    }
  }

  let historyAction;
  let isCourseInterrupted = false;
  if (payload.interruptionDate) {
    setFields = omit(setFields, 'interruptionDate');

    const course = await Course.findOne({ _id: courseId }, { interruptionDates: 1 }).lean();
    const interruptionDates = course.interruptionDates || [];

    isCourseInterrupted = interruptionDates.some(d => !d.endDate);

    const updatedInterruptionDates = isCourseInterrupted
      ? interruptionDates.map(d => (!d.endDate ? { ...d, endDate: payload.interruptionDate } : d))
      : [...interruptionDates, { startDate: payload.interruptionDate }];

    setFields = { ...setFields, interruptionDates: updatedInterruptionDates };
    historyAction = !isCourseInterrupted ? COURSE_INTERRUPTION : COURSE_RESTART;
  }

  const formattedPayload = {
    ...(!isEmpty(setFields) && { $set: { ...setFields } }),
    ...(!isEmpty(unsetFields) && { $unset: { ...unsetFields } }),
    ...(!isEmpty(pushFields) && { $push: { ...pushFields } }),
  };

  const courseFromDb = await Course.findOneAndUpdate({ _id: courseId }, formattedPayload).lean();

  const estimatedStartDateUpdated = payload.estimatedStartDate && (!courseFromDb.estimatedStartDate ||
    !CompaniDate(payload.estimatedStartDate).isSame(courseFromDb.estimatedStartDate, DAY));
  if (estimatedStartDateUpdated) {
    CourseHistoriesHelper.createHistoryOnEstimatedStartDateEdition(
      courseId,
      credentials._id,
      payload.estimatedStartDate,
      courseFromDb.estimatedStartDate
    );
  }

  if (has(payload, 'interruptionDate')) {
    await CourseHistoriesHelper
      .createHistoryOnCourseInterruptionOrRestart({ courseId, action: historyAction }, credentials._id);

    if (isCourseInterrupted) {
      const interruptionStartDate = CompaniDate(courseFromDb.interruptionDates.find(d => !d.endDate).startDate)
        .startOf(DAY)
        .toISO();
      const interruptionEndDate = payload.interruptionDate;

      const courseBillsAfterLastInterruptionStartDate = await CourseBill
        .find({ course: courseId, maturityDate: { $gte: interruptionStartDate } })
        .setOptions({ isVendorUser: true })
        .lean();
      if (courseBillsAfterLastInterruptionStartDate.length) {
        const interruptionDuration = CompaniDate(interruptionEndDate).diff(interruptionStartDate, SECOND);

        let singleCourseTrainees = [];
        let singleCourseTrainers = [];
        if (courseFromDb.type === SINGLE) {
          const course = await Course.findOne({ _id: courseId }, { trainees: 1, trainers: 1 })
            .populate({ path: 'trainees', select: 'identity' })
            .populate({ path: 'trainers', select: 'identity' })
            .lean();
          singleCourseTrainees = course.trainees;
          singleCourseTrainers = course.trainers || [];
        }

        const promises = [];
        for (const bill of courseBillsAfterLastInterruptionStartDate) {
          const maturityDate = CompaniDate(bill.maturityDate).add(interruptionDuration);
          const billPayload = { maturityDate: maturityDate.toISO() };
          if (courseFromDb.type === SINGLE) {
            billPayload['mainFee.description'] = UtilsHelper
              .formatSingleCourseBillDescription(maturityDate, singleCourseTrainees, singleCourseTrainers);
          }
          promises.push(CourseBill.updateOne({ _id: bill._id }, { $set: billPayload }));
        }

        await Promise.all(promises);
      }
    }
  }

  return courseFromDb;
};

exports.deleteCourse = async (courseId) => {
  const course = await Course.findOne({ _id: courseId }, { studyTrack: 1 }).lean();

  const trainingContractList = await TrainingContract
    .find({ course: courseId }, { _id: 1 })
    .setOptions({ isVendorUser: true })
    .lean();

  const trainerMissions = await TrainerMission
    .find({ courses: courseId, cancelledAt: { $exists: true } }, { _id: 1, file: 1 })
    .lean();

  return Promise.all([
    Course.deleteOne({ _id: courseId }),
    ...course.studyTrack ? [StudyTrack.deleteOne({ _id: course.studyTrack, isReusable: { $ne: true } })] : [],
    CourseBill.deleteMany({
      course: courseId,
      $or: [{ billedAt: { $exists: false } }, { billedAt: { $not: { $type: 'date' } } }],
    }),
    CourseSmsHistory.deleteMany({ course: courseId }),
    QuestionnaireHistory.deleteMany({ course: courseId }),
    CourseHistory.deleteMany({ course: courseId }),
    CourseSlot.deleteMany({ course: courseId }),
    ...(trainingContractList.length
      ? [TrainingContractsHelper.deleteMany(trainingContractList.map(tc => tc._id))]
      : []
    ),
    ...(trainerMissions.length
      ? [
        TrainerMission.deleteMany({ _id: { $in: trainerMissions.map(tm => tm._id) } }),
        ...trainerMissions.map(tm => GCloudStorageHelper.deleteCourseFile(tm.file.publicId)),
      ]
      : []),
  ]);
};

exports.sendSMS = async (courseId, payload, credentials) => {
  const course = await Course.findById(courseId)
    .populate({ path: 'trainees', select: '_id contact' })
    .lean();

  const promises = [];
  const missingPhones = [];
  for (const trainee of course.trainees) {
    if (!get(trainee, 'contact.phone')) missingPhones.push(trainee._id);
    else {
      promises.push(SmsHelper.send({
        recipient: `${trainee.contact.countryCode}${trainee.contact.phone.substring(1)}`,
        sender: 'Compani',
        content: payload.content,
        tag: COURSE_SMS,
      }));
    }
  }

  const smsSentStatus = await Promise.allSettled(promises);
  if (!smsSentStatus.length) return;

  if (smsSentStatus.every(res => res.status === REJECTED)) throw Boom.badRequest(smsSentStatus[0].reason);
  else {
    await CourseSmsHistory.create({
      type: payload.type,
      course: courseId,
      message: payload.content,
      sender: credentials._id,
      missingPhones,
    });
  }
};

exports.getSMSHistory = async courseId => CourseSmsHistory.find({ course: courseId })
  .populate({ path: 'sender', select: 'identity.firstname identity.lastname' })
  .populate({ path: 'missingPhones', select: 'identity.firstname identity.lastname' })
  .lean();

exports.addTrainee = async (courseId, payload, credentials) => {
  const course = await Course.findOneAndUpdate(
    { _id: courseId },
    { $addToSet: { trainees: payload.trainee, ...(payload.isCertified && { certifiedTrainees: payload.trainee }) } },
    { projection: { companies: 1, type: 1 } }
  );

  const trainee = await User
    .findOne(
      { _id: payload.trainee },
      { formationExpoTokenList: 1, firstMobileConnectionDate: 1, loginCode: 1, 'local.password': 1 }
    )
    .lean();

  if (!trainee.firstMobileConnectionDate && !trainee.loginCode && !get(trainee, 'local.password')) {
    const loginCode = UtilsHelper.generateVerificationCode();
    await User.updateOne({ _id: payload.trainee }, { $set: { loginCode } });
  }

  await Promise.all([
    CourseHistoriesHelper.createHistoryOnTraineeAddition(
      {
        course: courseId,
        traineeId: trainee._id,
        company: [INTRA, SINGLE].includes(course.type) ? course.companies[0] : payload.company,
      },
      credentials._id
    ),
    NotificationHelper.sendBlendedCourseRegistrationNotification(trainee, courseId),
  ]);
};

exports.registerToELearningCourse = async (courseId, credentials) =>
  Course.updateOne({ _id: courseId }, { $addToSet: { trainees: credentials._id } });

exports.removeCourseTrainee = async (courseId, traineeId, user) => {
  const slots = await CourseSlot.find({ course: courseId }, { _id: 1 }).lean();

  return Promise.all([
    CourseHistoriesHelper.createHistoryOnTraineeDeletion({ course: courseId, traineeId }, user._id),
    Course.updateOne({ _id: courseId }, { $pull: { trainees: traineeId, certifiedTrainees: traineeId } }),
    Attendance.deleteMany({ courseSlot: { $in: slots.map(slot => slot._id) }, trainee: traineeId, status: MISSING }),
  ]);
};

exports.formatIntraCourseSlotsForPdf = slot => ({
  _id: slot._id,
  startHour: CompaniDate(slot.startDate).format(HHhMM),
  endHour: CompaniDate(slot.endDate).format(HHhMM),
  ...slot.trainees && { trainees: slot.trainees },
});

exports.formatInterCourseSlotsForPdf = (slot) => {
  const duration = UtilsHelper.getDuration(slot.startDate, slot.endDate);

  return {
    _id: slot._id,
    address: get(slot, 'address.fullAddress') || null,
    date: CompaniDate(slot.startDate).format(DD_MM_YYYY),
    startHour: CompaniDate(slot.startDate).format(HH_MM),
    endHour: CompaniDate(slot.endDate).format(HH_MM),
    duration,
    ...slot.trainees && { trainees: slot.trainees },
  };
};

exports.groupSlotsByDate = (slots) => {
  const group = groupBy(slots, slot => CompaniDate(slot.startDate).format(DD_MM_YYYY));

  return Object.values(group).sort((a, b) => DatesUtilsHelper.ascendingSortBy('startDate')(a[0], b[0]));
};

const getLiveDuration = (steps) => {
  const theoreticalDurationList = steps.filter(step => step.type !== E_LEARNING).map(step => step.theoreticalDuration);

  return theoreticalDurationList
    .reduce((acc, duration) => acc.add(duration), CompaniDuration())
    .format(SHORT_DURATION_H_MM);
};

exports.formatIntraCourseForPdf = async (course) => {
  const possibleMisc = course.misc ? ` - ${course.misc}` : '';
  const name = course.tradeName + possibleMisc;
  const courseData = {
    name,
    duration: getLiveDuration(course.subProgram.steps),
    company: UtilsHelper.formatName(course.companies),
    trainer: course.trainers.length === 1 ? UtilsHelper.formatIdentity(course.trainers[0].identity, 'FL') : '',
    type: course.type,
    maxTrainees: course.maxTrainees,
  };

  const slotsGroupedByDate = exports.groupSlotsByDate(course.slots);

  let traineesCompany;
  let companiesById;
  if (course.trainees.length && course.type === INTRA_HOLDING) {
    const traineesCompanyAtCourseRegistration = await CourseHistoriesHelper
      .getCompanyAtCourseRegistrationList({ key: COURSE, value: course._id }, { key: TRAINEE, value: course.trainees });
    traineesCompany = mapValues(keyBy(traineesCompanyAtCourseRegistration, 'trainee'), 'company');

    const companiesList = await Company
      .find({ _id: { $in: [...new Set(traineesCompanyAtCourseRegistration.map(t => t.company))] } }, { name: 1 })
      .lean();
    companiesById = mapValues(keyBy(companiesList, '_id'), 'name');
  }

  return {
    dates: slotsGroupedByDate.map(groupedSlots => ({
      course: { ...courseData },
      address: get(groupedSlots[0], 'address.fullAddress') || '',
      slots: groupedSlots.map(slot => exports.formatIntraCourseSlotsForPdf(slot)),
      date: CompaniDate(groupedSlots[0].startDate).format(DD_MM_YYYY),
    })),
    trainees: course.trainees.length
      ? course.trainees.map(trainee => ({
        _id: trainee._id,
        traineeName: UtilsHelper.formatIdentity(trainee.identity, 'FL'),
        ...(course.type === INTRA_HOLDING && { registrationCompany: companiesById[traineesCompany[trainee._id]] }),
      }))
      : [],
  };
};

exports.formatInterCourseForPdf = async (course) => {
  const possibleMisc = course.misc ? ` - ${course.misc}` : '';
  const name = course.tradeName + possibleMisc;
  const sortedSlots = course.slots ? course.slots.sort(DatesUtilsHelper.ascendingSortBy('startDate')) : [];

  const courseData = {
    name,
    slots: sortedSlots.map(exports.formatInterCourseSlotsForPdf),
    trainer: course.trainers.length === 1 ? UtilsHelper.formatIdentity(course.trainers[0].identity, 'FL') : '',
    firstDate: sortedSlots.length ? CompaniDate(sortedSlots[0].startDate).format(DD_MM_YYYY) : '',
    lastDate: sortedSlots.length
      ? CompaniDate(sortedSlots[sortedSlots.length - 1].startDate).format(DD_MM_YYYY)
      : '',
    duration: getLiveDuration(course.subProgram.steps),
  };

  const traineesCompanyAtCourseRegistration = await CourseHistoriesHelper
    .getCompanyAtCourseRegistrationList({ key: COURSE, value: course._id }, { key: TRAINEE, value: course.trainees });
  const traineesCompany = mapValues(keyBy(traineesCompanyAtCourseRegistration, 'trainee'), 'company');
  const companiesList = await Company
    .find({ _id: { $in: [...new Set(traineesCompanyAtCourseRegistration.map(t => t.company))] } }, { name: 1 })
    .lean();
  const companiesById = mapValues(keyBy(companiesList, '_id'), 'name');

  return {
    trainees: course.trainees.length
      ? course.trainees.map(trainee => ({
        _id: trainee._id,
        traineeName: UtilsHelper.formatIdentity(trainee.identity, 'FL'),
        registrationCompany: companiesById[traineesCompany[trainee._id]],
        course: { ...courseData },
      }))
      : [{ traineeName: '', registrationCompany: '', course: { ...courseData } }],
  };
};

exports.generateAttendanceSheets = async (courseId, query) => {
  const course = await Course
    .findOne({ _id: courseId }, { misc: 1, type: 1, maxTrainees: 1, tradeName: 1 })
    .populate({ path: 'companies', select: 'name' })
    .populate({ path: 'slots', select: 'startDate endDate address trainees' })
    .populate({ path: 'trainees', select: 'identity' })
    .populate({ path: 'trainers', select: 'identity' })
    .populate({
      path: 'subProgram',
      select: 'steps',
      populate: { path: 'steps', select: 'type theoreticalDuration' },
    })
    .lean();

  const pdf = [INTRA, INTRA_HOLDING].includes(course.type)
    ? await IntraAttendanceSheet
      .getPdf(await exports.formatIntraCourseForPdf(query.isPreFilled ? course : { ...course, trainees: [] }))
    : await InterAttendanceSheet.getPdf(await exports.formatInterCourseForPdf(course));

  return { fileName: 'emargement.pdf', pdf };
};

exports.formatCourseForDocuments = (course, type) => {
  const sortedCourseSlots = course.slots.sort(DatesUtilsHelper.ascendingSortBy('startDate'));

  const theoreticalDuration = course.subProgram.steps
    .filter(step => step.type === E_LEARNING)
    .reduce((acc, step) => acc.add(step.theoreticalDuration), CompaniDuration());

  const durationsByTrainee = {};
  for (const trainee of course.trainees) {
    const slots = course.slots.filter(slot => !slot.trainees ||
      UtilsHelper.doesArrayIncludeId(slot.trainees, trainee._id));
    const onSiteDuration = UtilsHelper.getTotalDuration(slots, false);

    const totalDuration = CompaniDuration(onSiteDuration)
      .add(CompaniDuration(theoreticalDuration))
      .format(SHORT_DURATION_H_MM);
    durationsByTrainee[trainee._id] = {
      onSite: CompaniDuration(onSiteDuration).format(SHORT_DURATION_H_MM),
      total: totalDuration,
    };
  }

  return {
    duration: { ...durationsByTrainee, eLearning: theoreticalDuration.format(SHORT_DURATION_H_MM) },
    learningGoals: get(course, 'subProgram.program.learningGoals') || '',
    subProgramId: course.subProgram._id,
    programName: (course.tradeName || '').toUpperCase(),
    startDate: CompaniDate(sortedCourseSlots[0].startDate).format(DD_MM_YYYY),
    endDate: CompaniDate(sortedCourseSlots[sortedCourseSlots.length - 1].endDate).format(DD_MM_YYYY),
    ...(type === OFFICIAL && { companyNamesById: mapValues(keyBy(course.companies, '_id'), 'name') }),
    steps: get(course, 'subProgram.steps'),
  };
};

const getELearningStepInfos = (step) => {
  const progress = step.activities.filter(activity => activity.activityHistories.length > 0).length;
  const maxProgress = step.activities.length;
  const stepProgress = maxProgress ? progress / maxProgress : 0;

  return { progress: stepProgress };
};

exports.getELearningDuration = (steps, traineeId, { startDate, endDate } = {}) => {
  const formattedSteps = steps
    .map((step) => {
      const activities = step.activities
        .map(a => ({
          ...a,
          activityHistories: a.activityHistories.filter(aH =>
            UtilsHelper.areObjectIdsEquals(aH.user, traineeId) &&
            (!(startDate || endDate) || (CompaniDate(aH.date).isSameOrBetween(startDate, endDate)))
          ),
        }));
      return { theoreticalDuration: step.theoreticalDuration, activities };
    });

  const eLearningDuration = formattedSteps.map((step) => {
    const { progress } = getELearningStepInfos(step);

    return progress ? progress * CompaniDuration(step.theoreticalDuration).asSeconds() : 0;
  }).reduce((acc, val) => acc.add(CompaniDuration({ seconds: val })), CompaniDuration());

  return eLearningDuration;
};

exports.getRealELearningDuration = (activityHistories) => {
  const eLearningDuration = activityHistories
    .map(ah => ah.duration || PT0S)
    .reduce((acc, val) => acc.add(CompaniDuration(val)), CompaniDuration());

  return eLearningDuration;
};

exports.getTraineeELearningDuration = async (course, traineeId, dates) => {
  const REAL_ELEARNING_DURATION_SUBPROGRAM_IDS = process.env.REAL_ELEARNING_DURATION_SUBPROGRAM_IDS
    .split(',')
    .map(id => new ObjectId(id));

  const eLearningSteps = course.subProgram.steps.filter(step => step.type === E_LEARNING);
  const activityHistories = await ActivityHistory
    .find({ activity: { $in: eLearningSteps.flatMap(s => s.activities) }, user: traineeId })
    .lean();

  if (UtilsHelper.doesArrayIncludeId(REAL_ELEARNING_DURATION_SUBPROGRAM_IDS, course.subProgram._id)) {
    const filteredActivityHistories = dates
      ? activityHistories.filter(aH => CompaniDate(aH.date).isSameOrBetween(dates.startDate, dates.endDate))
      : activityHistories;

    return exports.getRealELearningDuration(filteredActivityHistories);
  }

  const activityHistoriesGroupedByActivity = groupBy(activityHistories, 'activity');
  const eLearningStepsWithAH = eLearningSteps.map(s => ({
    ...s,
    activities: s.activities.map(a => ({ _id: a, activityHistories: activityHistoriesGroupedByActivity[a] || [] })),
  }));

  return exports.getELearningDuration(eLearningStepsWithAH, traineeId, dates);
};

exports.getTraineeDurations = async (course, traineeId, dates) => {
  const slots = dates
    ? course.slots.filter(slot => CompaniDate(slot.startDate).isSameOrBetween(dates.startDate, dates.endDate))
    : course.slots;

  const attendances = await Attendance
    .find({ trainee: traineeId, courseSlot: { $in: slots.map(s => s._id) }, status: PRESENT })
    .setOptions({ isVendorUser: true })
    .lean();
  const slotsWithAttendance = slots
    .filter(slot => UtilsHelper.doesArrayIncludeId(attendances.map(a => a.courseSlot), slot._id));

  const eLearningDuration = await exports.getTraineeELearningDuration(course, traineeId, dates);

  return { slotsWithAttendance, eLearningDuration };
};

const getTraineeInformations = (
  trainee,
  courseAttendances,
  steps,
  subProgramId,
  companiesNames = null,
  vaeSupportDuration = 0
) => {
  const REAL_ELEARNING_DURATION_SUBPROGRAM_IDS = process.env.REAL_ELEARNING_DURATION_SUBPROGRAM_IDS
    .split(',')
    .map(id => new ObjectId(id));

  const identity = UtilsHelper.formatIdentity(trainee.identity, 'FL');

  const traineeSlots = courseAttendances
    .filter(a => UtilsHelper.areObjectIdsEquals(trainee._id, a.trainee))
    .map(a => a.courseSlot);

  const attendanceDuration = UtilsHelper.getTotalDuration(traineeSlots, false);

  const eLearningSteps = steps.filter(s => s.type === E_LEARNING);

  let eLearningDuration;
  if (UtilsHelper.doesArrayIncludeId(REAL_ELEARNING_DURATION_SUBPROGRAM_IDS, subProgramId)) {
    const activityHistories = uniqBy(
      eLearningSteps
        .flatMap(s => s.activities
          .flatMap(a => a.activityHistories
            .filter(aH => UtilsHelper.areObjectIdsEquals(aH.user, trainee._id))
          )
        ),
      '_id'
    );
    eLearningDuration = exports.getRealELearningDuration(activityHistories);
  } else {
    eLearningDuration = exports.getELearningDuration(eLearningSteps, trainee._id);
  }

  const totalDuration = CompaniDuration(attendanceDuration)
    .add(CompaniDuration(eLearningDuration))
    .format(SHORT_DURATION_H_MM);

  return {
    _id: trainee._id,
    identity,
    attendanceDuration: CompaniDuration(attendanceDuration)
      .subtract({ minutes: vaeSupportDuration })
      .format(SHORT_DURATION_H_MM),
    ...(companiesNames && { companyName: companiesNames[trainee.company] }),
    eLearningDuration: CompaniDuration(eLearningDuration).format(SHORT_DURATION_H_MM),
    totalDuration,
  };
};

const computeAttendancesByStep = (traineeId, allAttendances, course, vaeSupportDuration) => {
  const { slots: courseSlots, subProgram } = course;
  const { steps } = subProgram;
  const slotStepMap = new Map(courseSlots.filter(slot => slot.step).map(slot => [slot._id.toHexString(), slot.step]));

  const durationByStepId = new Map();
  for (const attendance of allAttendances.filter(a => UtilsHelper.areObjectIdsEquals(a.trainee, traineeId))) {
    const { courseSlot } = attendance;
    const step = courseSlot._id ? slotStepMap.get(courseSlot._id.toHexString()) : courseSlot.step;
    if (!step) continue;

    const stepId = step._id.toHexString();
    if (!durationByStepId.has(stepId)) durationByStepId.set(stepId, { step, duration: CompaniDuration() });
    const entry = durationByStepId.get(stepId);
    entry.duration = entry.duration.add(UtilsHelper.getMultipliedSlotDuration(courseSlot, 'minutes', step));
  }

  if (vaeSupportDuration) {
    const COACHING_STEP_IDS = UtilsHelper.getEnvObjectIds('COACHING_STEP_IDS');
    for (const [stepId, data] of durationByStepId) {
      if (UtilsHelper.doesArrayIncludeId(COACHING_STEP_IDS, stepId)) {
        const vaeSupport = CompaniDuration({ minutes: vaeSupportDuration });
        data.duration = data.duration.isLongerThan(vaeSupport)
          ? data.duration.subtract(vaeSupport)
          : CompaniDuration();
        break;
      }
    }
  }

  const result = [];
  const processedStepIds = new Set();

  for (const step of steps) {
    processedStepIds.add(step._id.toHexString());

    const data = durationByStepId.get(step._id.toHexString());
    if (data) result.push({ stepName: step.name, duration: data.duration.format(SHORT_DURATION_H_MM) });
  }

  for (const [stepId, data] of durationByStepId) {
    if (!processedStepIds.has(stepId)) {
      result.push({ stepName: data.step.name, duration: data.duration.format(SHORT_DURATION_H_MM) });
    }
  }

  return result;
};

const computeVAESupportDuration = async (course, traineeId, credentials) => {
  const { _id: courseId, subProgram, isAbandoned, companies } = course;
  const { _id: subProgramId } = subProgram;
  const companyIds = companies.map(c => c._id);
  const requestingOwnCompanyInfos = UtilsHelper.doesArrayIncludeId(companyIds, get(credentials, 'company._id'));
  const vaeSupportConfig = UtilsHelper.getVAESupportConfigs(subProgramId);
  if (!vaeSupportConfig) return 0;

  const vaeSupportStartMonth = CompaniDate(course.slots[0].startDate)
    .startOf(MONTH)
    .add(`P${vaeSupportConfig.offsetMonths}M`)
    .toISO();

  if (CompaniDate().isBefore(vaeSupportStartMonth) || isAbandoned) return 0;

  const ccsWithVAE = await CompletionCertificate
    .find(
      { course: courseId, trainee: traineeId, vaeSupportRemainingMinutes: { $exists: true } },
      { vaeSupportRemainingMinutes: 1 }
    )
    .setOptions({ isVendorUser: has(credentials, 'role.vendor.name'), requestingOwnInfos: requestingOwnCompanyInfos })
    .lean();

  if (!ccsWithVAE.length) return vaeSupportConfig.vaeDurationMinutes;

  const minRemaining = Math.min(...ccsWithVAE.map(cc => cc.vaeSupportRemainingMinutes));
  return vaeSupportConfig.vaeDurationMinutes - minRemaining;
};

const generateCompletionCertificatePdf = async (courseData, courseAttendances, trainee) => {
  const {
    _id,
    identity,
    attendanceDuration,
    eLearningDuration,
    totalDuration,
  } = getTraineeInformations(trainee, courseAttendances, courseData.steps, courseData.subProgramId);

  const pdf = await CompletionCertificatePdf.getPdf({
    ...omit(courseData, ['companyNamesById', 'steps']),
    trainee: { _id, identity, attendanceDuration, eLearningDuration, totalDuration },
    date: CompaniDate().format(DD_MM_YYYY),
  });

  return { file: pdf, name: `Attestation - ${identity}.pdf` };
};

exports.generateOfficialCompletionCertificatePdf = async (courseData, courseAttendances, trainee) => {
  const {
    _id,
    identity,
    attendanceDuration,
    companyName,
    eLearningDuration,
    totalDuration,
  } = getTraineeInformations(
    trainee,
    courseAttendances,
    courseData.steps,
    courseData.subProgramId,
    courseData.companyNamesById,
    courseData.monthlyGlobalCertificateData && courseData.monthlyGlobalCertificateData[trainee._id].vaeSupportDuration
  );

  const { trainingContractStartDate, ...monthlyGlobalCertificateData } =
    (courseData.monthlyGlobalCertificateData && courseData.monthlyGlobalCertificateData[_id]) || {};

  const pdf = await CompletionCertificatePdf.getPdf(
    {
      ...omit(courseData, ['companyNamesById', 'steps', 'certificateGenerationModeIsMonthly']),
      trainee: { _id, identity, attendanceDuration, companyName, eLearningDuration, totalDuration },
      date: CompaniDate().format(DD_MM_YYYY),
      ...(courseData.certificateGenerationModeIsMonthly && { monthlyGlobalCertificateData }),
      ...(trainingContractStartDate && { trainingContractStartDate }),
    },
    OFFICIAL
  );

  return { file: pdf, name: `Certificat - ${identity}.pdf` };
};

const generateCompletionCertificateWord = async (course, attendances, trainee, templatePath, type) => {
  const {
    identity,
    attendanceDuration,
    companyName,
    eLearningDuration,
    totalDuration,
  } = getTraineeInformations(trainee, attendances, course.steps, course.subProgramId, course.companyNamesById);

  const filePath = await DocxHelper.createDocx(
    templatePath,
    {
      ...omit(course, ['companyNamesById', 'steps']),
      duration: { onSite: course.duration[trainee._id].onSite, total: course.duration[trainee._id].total },
      trainee: { identity, attendanceDuration, ...(companyName && { companyName }), eLearningDuration, totalDuration },
      date: CompaniDate().format(DD_MM_YYYY),
    }
  );

  const docType = type === OFFICIAL ? 'Certificat' : 'Attestation';
  return { name: `${docType} - ${identity}.docx`, file: fs.createReadStream(filePath) };
};

const getTraineeList = async (course, credentials, isClientInterface) => {
  const isRofOrAdmin = [VENDOR_ADMIN, TRAINING_ORGANISATION_MANAGER].includes(get(credentials, 'role.vendor.name'));
  const isCourseTrainer = get(credentials, 'role.vendor.name') === TRAINER &&
    UtilsHelper.doesArrayIncludeId(course.trainers, credentials._id);
  const canAccessAllTrainees = (isRofOrAdmin || isCourseTrainer) && !isClientInterface;

  const traineesCompanyAtCourseRegistration = await CourseHistoriesHelper
    .getCompanyAtCourseRegistrationList({ key: COURSE, value: course._id }, { key: TRAINEE, value: course.trainees });
  const traineesCompany = mapValues(keyBy(traineesCompanyAtCourseRegistration, 'trainee'), 'company');

  const traineeList = course.trainees.map(t => ({ ...t, company: traineesCompany[t._id] }));
  if (canAccessAllTrainees) return traineeList;

  return traineeList.filter(trainee => UtilsHelper.hasUserAccessToCompany(credentials, trainee.company));
};

const generateCompletionCertificateAllWord = async (courseData, attendances, traineeList, type) => {
  const tmpFilePath = path.join(os.tmpdir(), 'certificate_template.docx');

  let fileId;
  if (type === CUSTOM) {
    fileId = courseData.duration.eLearning === '0h'
      ? process.env.GOOGLE_DRIVE_TRAINING_CERTIFICATE_TEMPLATE_ID
      : process.env.GOOGLE_DRIVE_TRAINING_CERTIFICATE_TEMPLATE_WITH_ELEARNING_ID;
  } else {
    fileId = courseData.duration.eLearning === '0h'
      ? process.env.GOOGLE_DRIVE_OFFICIAL_TRAINING_CERTIFICATE_TEMPLATE_ID
      : process.env.GOOGLE_DRIVE_OFFICIAL_TRAINING_CERTIFICATE_TEMPLATE_WITH_ELEARNING_ID;
  }

  await drive.downloadFileById({ fileId, tmpFilePath });

  const promises = traineeList
    .map(t => generateCompletionCertificateWord(courseData, attendances, t, tmpFilePath, type));

  const fileName = type === CUSTOM ? 'attestations_word.zip' : 'certificats_word.zip';
  return ZipHelper.generateZip(fileName, await Promise.all(promises));
};

exports.getUnsubscribedAttendances = async (course, isVendorUser) => {
  const coursesWithSameProgram = await Course
    .find({
      _id: { $ne: course._id },
      format: BLENDED,
      subProgram: { $in: course.subPrograms },
      companies: { $in: course.companies },
    })
    .populate({
      path: 'slots',
      select: 'attendances startDate endDate step trainers',
      populate: [
        {
          path: 'attendances',
          match: {
            status: PRESENT,
            ...(course.companies.length && { company: { $in: course.companies } }),
            ...(course.trainees.length && { trainee: { $in: course.trainees } }),
          },
          options: { isVendorUser },
        },
        { path: 'step', select: 'durationCountedPerTrainer' },
      ],
    })
    .lean();

  const unsubscribedAttendances = coursesWithSameProgram.map(c => c.slots
    .map((slot) => {
      const { attendances: attendanceList } = slot;
      if (!attendanceList) return {};

      return attendanceList
        .filter(a => UtilsHelper.doesArrayIncludeId(course.trainees, a.trainee) &&
          !UtilsHelper.doesArrayIncludeId(c.trainees, a.trainee))
        .map(a => ({
          ...pick(a, ['trainee', 'company']),
          courseSlot: pick(slot, ['startDate', 'endDate', 'step', 'trainers']),
        }));
    }));

  return unsubscribedAttendances.flat(2);
};

exports.getAllAttendances = async (course, courseTrainees, isVendorUser) => {
  const attendances = await Attendance
    .find({ courseSlot: course.slots.map(s => s._id), company: { $in: course.companies }, status: PRESENT })
    .populate({
      path: 'courseSlot',
      select: 'startDate endDate trainers step',
      populate: { path: 'step', select: 'durationCountedPerTrainer' },
    })
    .setOptions({ isVendorUser })
    .lean();

  const unsubscribedAttendances = await exports.getUnsubscribedAttendances(
    {
      _id: course._id,
      companies: course.companies.map(c => c._id),
      trainees: courseTrainees.trainees,
      subPrograms: get(course, 'subProgram.program.subPrograms'),
    },
    isVendorUser
  );

  return [...attendances, ...unsubscribedAttendances];
};

exports.generateCompletionCertificates = async (courseId, credentials, query) => {
  const { format, type, isClientInterface } = query;
  const isVendorUser = VENDOR_ROLES.includes(get(credentials, 'role.vendor.name'));

  const courseTrainees = await Course.findOne({ _id: courseId }, { trainees: 1 }).lean();

  const course = await Course.findOne({ _id: courseId })
    .populate({
      path: 'slots',
      select: 'startDate endDate trainees trainers step',
      populate: { path: 'step', select: 'name durationCountedPerTrainer' },
    })
    .populate({ path: 'trainees', select: 'identity' })
    .populate(
      {
        path: 'subProgram',
        select: 'program steps',
        populate: [
          { path: 'program', select: 'learningGoals subPrograms' },
          {
            path: 'steps',
            select: 'type theoreticalDuration name',
            populate: {
              path: 'activities',
              populate: { path: 'activityHistories', match: { user: { $in: courseTrainees.trainees } } },
            },
          },
        ],
      })
    .populate({ path: 'companies', select: 'name' })
    .lean();

  const allAttendances = await exports.getAllAttendances(course, courseTrainees, isVendorUser);

  const courseData = exports.formatCourseForDocuments(course, type);
  if (format === PDF) {
    const trainee = course.trainees.find(t => UtilsHelper.areObjectIdsEquals(t._id, credentials._id));

    return generateCompletionCertificatePdf(courseData, allAttendances, trainee);
  }

  const traineeList = await getTraineeList(course, credentials, isClientInterface);
  if (format === ALL_WORD) {
    return generateCompletionCertificateAllWord(courseData, allAttendances, traineeList, type, courseId);
  }

  if (type === OFFICIAL) {
    if (course.certificateGenerationMode === MONTHLY) {
      const VAEI_SUBPROGRAM_IDS = process.env.VAEI_SUBPROGRAM_IDS.split(',').map(id => new ObjectId(id));
      const PRI_SUBPROGRAM_IDS = process.env.PRI_SUBPROGRAM_IDS.split(',').map(id => new ObjectId(id));
      courseData.certificateGenerationModeIsMonthly = true;
      courseData.isAbandoned = !!course.isAbandoned;
      courseData.isVAEISubProgram = UtilsHelper.doesArrayIncludeId(VAEI_SUBPROGRAM_IDS, courseData.subProgramId);
      courseData.isPRISubProgram = UtilsHelper.doesArrayIncludeId(PRI_SUBPROGRAM_IDS, courseData.subProgramId);

      const trainingContracts = await TrainingContract
        .find({ course: course._id, startDate: { $exists: true } }, { company: 1, startDate: 1 })
        .sort({ startDate: 1 })
        .setOptions({ isVendorUser: true })
        .lean();

      const monthlyGlobalCertificateData = await Promise.all(
        traineeList.map(async (trainee) => {
          const vaeSupportDuration = await computeVAESupportDuration(course, trainee._id, credentials);
          const attendancesByStep = computeAttendancesByStep(trainee._id, allAttendances, course, vaeSupportDuration);
          const trainingContract = trainee.company
            ? trainingContracts.find(tc => UtilsHelper.areObjectIdsEquals(tc.company, trainee.company) && tc.startDate)
            : null;
          const trainingContractStartDate = trainingContract
            ? CompaniDate(trainingContract.startDate).format(DD_MM_YYYY)
            : undefined;

          return { traineeId: trainee._id, attendancesByStep, vaeSupportDuration, trainingContractStartDate };
        })
      );

      courseData.monthlyGlobalCertificateData = Object.fromEntries(
        monthlyGlobalCertificateData.map(d => [
          d.traineeId,
          {
            attendancesByStep: d.attendancesByStep,
            vaeSupportDuration: d.vaeSupportDuration,
            ...(d.trainingContractStartDate && { trainingContractStartDate: d.trainingContractStartDate }),
          },
        ])
      );
    }
    const promises = traineeList
      .map(t => exports.generateOfficialCompletionCertificatePdf(courseData, allAttendances, t));
    return ZipHelper.generateZip('certificats_pdf.zip', await Promise.all(promises));
  }

  const promises = traineeList.map(t => generateCompletionCertificatePdf(courseData, allAttendances, t));
  return ZipHelper.generateZip('attestations_pdf.zip', await Promise.all(promises));
};

exports.addAccessRule = async (courseId, payload) => {
  await Course.updateOne({ _id: courseId }, { $addToSet: { accessRules: payload.companies } });

  const userCompanies = await UserCompany
    .find(
      {
        company: { $in: payload.companies },
        $or: [{ endDate: { $gt: CompaniDate().endOf(DAY).toISO() } }, { endDate: { $exists: false } }],
      },
      { user: 1 }
    ).lean();

  const userIds = userCompanies.map(u => u.user);
  const query = { _id: { $in: userIds }, formationExpoTokenList: { $exists: true, $not: { $size: 0 } } };

  await NotificationHelper.sendNewElearningCourseNotification(courseId, query);
};

exports.deleteAccessRule = async (courseId, accessRuleId) => Course.updateOne(
  { _id: courseId },
  { $pull: { accessRules: accessRuleId } }
);

exports.formatHoursForConvocation = slots => slots.reduce(
  (acc, slot) => {
    const slotHours = UtilsHelper.formatIntervalHourly(slot);

    return acc === '' ? slotHours : `${acc} / ${slotHours}`;
  },
  ''
);

exports.formatCourseForConvocationPdf = (course) => {
  const slotsGroupedByDate = exports.groupSlotsByDate(course.slots);

  const slots = slotsGroupedByDate.map(groupedSlots => ({
    ...(get(groupedSlots[0], 'address.fullAddress') && { address: get(groupedSlots[0], 'address.fullAddress') }),
    ...(groupedSlots[0].meetingLink && { meetingLink: groupedSlots[0].meetingLink }),
    hours: exports.formatHoursForConvocation(groupedSlots),
    date: CompaniDate(groupedSlots[0].startDate).format(DD_MM_YYYY),
  }));
  const contact = {
    formattedIdentity: UtilsHelper.formatIdentity(get(course, 'contact.identity'), 'FL'),
    email: get(course, 'contact.local.email'),
    formattedPhone: get(course, 'contact.contact.phone') ? UtilsHelper.formatPhone(course.contact.contact) : '',
  };
  const formattedTrainers = course.trainers.map(trainer => ({
    ...trainer,
    formattedIdentity: UtilsHelper.formatIdentity(trainer.identity, 'FL'),
  }));

  return { ...course, trainers: formattedTrainers, contact, slots };
};

exports.generateConvocationPdf = async (courseId) => {
  const course = await Course.findOne({ _id: courseId }, { misc: 1, tradeName: 1 })
    .populate({
      path: 'subProgram',
      select: 'program',
      populate: { path: 'program', select: 'description' },
    })
    .populate({ path: 'slots', select: 'startDate endDate address meetingLink' })
    .populate({ path: 'slotsToPlan', select: '_id' })
    .populate({ path: 'contact', select: 'identity.firstname identity.lastname contact local.email' })
    .populate({ path: 'trainers', select: 'identity.firstname identity.lastname biography' })
    .lean();

  const courseName = (course.tradeName || '').split(' ').join('-') || 'Formation';

  const pdf = await CourseConvocation.getPdf(exports.formatCourseForConvocationPdf(course));

  return { pdf, courseName };
};

exports.getQuestionnaires = async (courseId, credentials) => {
  const isVendorUser = !!get(credentials, 'role.vendor');
  const questionnaires = await Questionnaire.find({ status: { $ne: DRAFT } })
    .select('type name')
    .populate({
      path: 'historiesCount',
      match: { course: courseId, questionnaireAnswersList: { $ne: [] } },
      options: { isVendorUser },
    })
    .populate({
      path: 'histories',
      select: 'timeline isValidated',
      match: { course: courseId, questionnaireAnswersList: { $ne: [] }, timeline: END_COURSE },
      options: { isVendorUser },
    })
    .lean();

  return questionnaires.filter(questionnaire => questionnaire.historiesCount);
};

exports.addCourseCompany = async (courseId, payload, credentials) => {
  await Course.updateOne({ _id: courseId }, { $addToSet: { companies: payload.company } });

  await CourseHistoriesHelper.createHistoryOnCompanyAddition(
    { course: courseId, company: payload.company },
    credentials._id
  );
};

exports.removeCourseCompany = async (courseId, companyId, credentials) => {
  const trainingContract = await TrainingContract.findOne({ course: courseId, company: companyId }, { _id: 1 }).lean();

  return Promise.all([
    Course.updateOne({ _id: courseId }, { $pull: { companies: companyId, prices: { company: companyId } } }),
    CourseHistoriesHelper.createHistoryOnCompanyDeletion({ course: courseId, company: companyId }, credentials._id),
    ...trainingContract ? [TrainingContractsHelper.delete(trainingContract._id)] : [],
  ]);
};

exports.generateTrainingContract = async (courseId, payload) => {
  const course = await Course
    .findOne({ _id: courseId }, { maxTrainees: 1, misc: 1, type: 1, trainees: 1, prices: 1, tradeName: 1 })
    .populate([
      { path: 'companies', select: 'name address', match: { _id: payload.company } },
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
    ])
    .lean();

  const vendorCompany = await VendorCompaniesHelper.get();
  const formattedCourse = await TrainingContractsHelper
    .formatCourseForTrainingContract(course, vendorCompany, payload.price);
  const pdf = await TrainingContractPdf.getPdf(formattedCourse);
  const fileName = `convention_${formattedCourse.programName}_${formattedCourse.company.name}.pdf`;

  return { fileName, pdf };
};

exports.composeCourseName = (course) => {
  const companyName = course.type === INTRA ? `${course.companies[0].name} - ` : '';
  const misc = course.misc ? ` - ${course.misc}` : '';

  return companyName + course.tradeName + misc;
};

exports.addTrainer = async (courseId, payload, credentials) => {
  const roles = payload.roles && [...new Set(payload.roles)];
  const update = {
    $addToSet: {
      trainers: payload.trainer,
      ...roles?.length && { rolesPerTrainer: { trainer: payload.trainer, roles } },
    },
  };

  await Course.updateOne({ _id: courseId }, update);

  await CourseHistoriesHelper.createHistoryOnTrainerAdditionOrDeletion(
    { course: courseId, trainerId: payload.trainer, action: TRAINER_ADDITION },
    credentials._id
  );
};

exports.removeTrainer = async (courseId, trainerId, credentials) => {
  const trainerMission = await TrainerMission
    .findOne({ courses: courseId, trainer: trainerId, cancelledAt: { $exists: false } }, { _id: 1 })
    .lean();

  if (trainerMission) {
    await TrainerMissionsHelper.update(trainerMission._id, { cancelledAt: CompaniDate().startOf(DAY).toISO() });
  }

  const course = await Course.findOne({ _id: courseId }).lean();
  const trainerIsContact = UtilsHelper.areObjectIdsEquals(get(course, 'contact'), trainerId);

  const query = trainerIsContact
    ? { $pull: { trainers: trainerId, rolesPerTrainer: { trainer: trainerId } }, $unset: { contact: '' } }
    : { $pull: { trainers: trainerId, rolesPerTrainer: { trainer: trainerId } } };

  await Course.updateOne({ _id: courseId }, query);

  await CourseHistoriesHelper.createHistoryOnTrainerAdditionOrDeletion(
    { course: courseId, trainerId, action: TRAINER_DELETION },
    credentials._id
  );
};

exports.updateTrainerRoles = async (courseId, trainerId, payload, credentials) => {
  const course = await Course.findOne({ _id: courseId }, { rolesPerTrainer: 1 }).lean();
  const previousEntry = (course.rolesPerTrainer || [])
    .find(rpt => UtilsHelper.areObjectIdsEquals(rpt.trainer, trainerId));
  const previousRoles = previousEntry ? previousEntry.roles : [];
  const roles = [...new Set(payload.roles)];
  const hasSameRoles = previousRoles.length === roles.length && previousRoles.every(role => roles.includes(role));
  if (hasSameRoles) return;

  if (!roles.length) {
    await Course.updateOne({ _id: courseId }, { $pull: { rolesPerTrainer: { trainer: trainerId } } });
  } else if (previousRoles.length) {
    await Course.updateOne(
      { _id: courseId },
      { $set: { 'rolesPerTrainer.$[elem].roles': roles } },
      { arrayFilters: [{ 'elem.trainer': trainerId }] }
    );
  } else {
    await Course.updateOne({ _id: courseId }, { $push: { rolesPerTrainer: { trainer: trainerId, roles } } });
  }

  await CourseHistoriesHelper.createHistoryOnTrainerRoleUpdate(
    { course: courseId, trainerId, previousRoles, roles },
    credentials._id
  );
};

exports.addTutor = async (courseId, payload) => {
  const course = await Course.findOneAndUpdate({ _id: courseId }, { $addToSet: { tutors: payload.tutor } }).lean();

  const tutor = await User
    .findOne(
      { _id: payload.tutor },
      { firstMobileConnectionDate: 1, loginCode: 1, identity: 1, contact: 1, 'local.email': 1, 'local.password': 1 }
    )
    .lean();

  if (course.gSheetId) {
    const tutorName = UtilsHelper.formatIdentity(tutor.identity, 'FL');
    const tutorEmail = tutor.local.email;
    const tutorPhone = UtilsHelper.formatPhone(tutor.contact || {});

    await Gsheets.writeData({
      spreadsheetId: course.gSheetId,
      range: 'Coordonnées!B2:B4',
      values: [[tutorName], [tutorEmail], [tutorPhone ? `'${tutorPhone}` : '']],
    });
  }

  if (!(tutor.firstMobileConnectionDate || tutor.loginCode || get(tutor, 'local.password'))) {
    const loginCode = UtilsHelper.generateVerificationCode();
    await User.updateOne({ _id: payload.tutor }, { $set: { loginCode } });
  }

  return EmailHelper.addTutor(courseId, payload.tutor);
};

exports.removeTutor = async (courseId, tutorId) => {
  await Course.updateOne({ _id: courseId }, { $pull: { tutors: tutorId } });
};

exports.uploadTraineeCSV = async (courseId, learnerList, credentials) => {
  const course = await Course.findOne({ _id: courseId }, { trainees: 1 }).lean();
  for (const learner of learnerList) {
    let userId = learner._id;
    if (!userId) {
      const newUser = await UsersHelper.createUser({ ...learner, origin: WEBAPP }, credentials);
      userId = newUser._id;
      await EmailHelper.sendWelcome(TRAINEE, learner['local.email']);
    } else if (UtilsHelper.doesArrayIncludeId(course.trainees, userId)) continue;
    await exports.addTrainee(courseId, { trainee: userId, company: learner.company }, credentials);
  }
};

exports.uploadSingleCourseCSV = async (learnerList, credentials) => {
  for (const learner of learnerList) {
    let userId = learner._id;
    let { company } = learner;
    if (!isObjectIdOrHexString(company)) {
      const createdCompany = await Company.findOne({ name: company }).lean();
      if (createdCompany) company = createdCompany._id;
      else {
        const newCompany = await CompaniesHelper.createCompany({ name: company });
        company = newCompany._id;
      }
    }
    if (!userId) {
      const newUser = await UsersHelper.createUser(
        {
          ...omit(learner, ['operationsRepresentative', 'subProgram', 'coach', 'architect', 'tradeName', 'studyTrack']),
          company,
          origin: WEBAPP,
        },
        credentials
      );
      userId = newUser._id;
    } else {
      const courseAlreadyExists = await Course
        .countDocuments({ trainees: userId, type: SINGLE, subProgram: learner.subProgram });

      if (courseAlreadyExists) continue;

      const userCompany = await UserCompany.countDocuments({ user: userId, company });
      if (!userCompany) await UserCompaniesHelper.create({ user: userId, company });
    }

    const {
      subProgram,
      operationsRepresentative,
      estimatedStartDate,
      coach,
      architect,
      tradeName,
      studyTrack,
    } = learner;
    const identity = { firstname: learner['identity.firstname'], lastname: learner['identity.lastname'] };
    const payload = {
      subProgram,
      misc: UtilsHelper.formatIdentity(identity, 'FL'),
      type: SINGLE,
      salesRepresentative: operationsRepresentative,
      operationsRepresentative,
      expectedBillsCount: 21,
      certificateGenerationMode: MONTHLY,
      trainee: userId,
      hasCertifyingTest: false,
      estimatedStartDate,
      coach,
      architect,
      tradeName,
    };
    const course = await exports.createCourse(payload, credentials);
    if (studyTrack) await StudyTracksHelper.createCourseStudyTrack(studyTrack, course._id);
    if (coach) await exports.addTrainer(course._id, { trainer: coach._id, roles: [VAEI_COACH] }, credentials);
    if (architect) await exports.addTrainer(course._id, { trainer: architect._id, roles: [ARCHITECT] }, credentials);
  }
};

exports.uploadCollectiveCourseCSV = async (courseList, credentials) => {
  for (const course of courseList) {
    const payload = { ...omit(course, 'company'), ...course.company && { companies: [course.company] } };
    await exports.createCourse(payload, credentials);
  }
};

exports.downloadAllDocuments = async (courseId, credentials, query) => {
  const isVendorUser = !!get(credentials, 'role.vendor');
  const companies = [];
  if (query.isClientInterface) {
    if (get(credentials, 'role.holding')) companies.push(...credentials.holding.companies);
    else companies.push(get(credentials, 'company._id'));
  }

  const courseTrainees = await Course.findOne({ _id: courseId }, { trainees: 1 }).lean();

  const course = await Course
    .findOne({ _id: courseId })
    .populate({
      path: 'slots',
      select: 'startDate endDate trainees trainers step',
      populate: { path: 'step', select: 'durationCountedPerTrainer' },
    })
    .populate({ path: 'trainees', select: 'identity' })
    .populate(
      {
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
              populate: { path: 'activityHistories', match: { user: { $in: courseTrainees.trainees } } },
            },
          },
        ],
      }
    )
    .populate({ path: 'companies', select: 'name', ...(companies.length && { match: { _id: { $in: companies } } }) })
    .populate({
      path: 'attendanceSheets',
      match: { 'file.link': { $exists: true }, ...(companies.length && { companies: { $in: companies } }) },
      options: { isVendorUser, requestingOwnInfos: !!(query.isClientInterface && companies.length) },
      populate: { path: 'trainee', select: 'identity' },
    })
    .populate({
      path: 'bills',
      match: { billedAt: { $exists: true }, ...(companies.length && { companies: { $in: companies } }) },
      options: { isVendorUser, requestingOwnInfos: !!(query.isClientInterface && companies.length) },
      populate: [
        { path: 'companies', select: 'name address' },
        {
          path: 'courseCreditNote',
          options: { isVendorUser, requestingOwnInfos: !!(query.isClientInterface && companies.length) },
        },
      ],
    })
    .lean();

  const formattedAttendanceSheets = course.attendanceSheets
    .map(as => ({
      link: as.file.link,
      name: as.trainee
        ? UtilsHelper.formatIdentity(as.trainee.identity, 'FL')
        : CompaniDate(as.date).format(DD_MM_YYYY),
    }));

  const attendanceSheetFilesList = await FileHelper.downloadFiles(formattedAttendanceSheets);

  const courseBillsPromises = [];
  const courseCreditNotesPromises = [];
  course.bills.forEach((bill) => {
    courseBillsPromises.push(CourseBillsHelper.generateBillPdf(bill._id, bill.companies.map(c => c._id), credentials));
    if (bill.courseCreditNote) {
      courseCreditNotesPromises.push(CourseCreditNotesHelper.generateCreditNotePdf(bill.courseCreditNote._id));
    }
  });
  const courseBillFilesList = await Promise.all(courseBillsPromises);
  const courseCreditNoteFilesList = await Promise.all(courseCreditNotesPromises);
  const traineeList = await getTraineeList(course, credentials, query.isClientInterface);
  const courseData = exports.formatCourseForDocuments(course, OFFICIAL);

  const allAttendances = await exports.getAllAttendances(course, courseTrainees, isVendorUser);

  const certificatesPromises = traineeList
    .map(t => exports.generateOfficialCompletionCertificatePdf(courseData, allAttendances, t));

  return ZipHelper.generateZip(
    'documents',
    [
      ...attendanceSheetFilesList,
      ...courseBillFilesList.map(f => ({ file: f.pdf, name: `${f.billNumber}.pdf` })),
      ...courseCreditNoteFilesList.map(f => ({ file: f.pdf, name: `${f.creditNoteNumber}.pdf` })),
      ...await Promise.all(certificatesPromises),
    ]
  );
};

exports.addBillingPurchase = async (courseId, payload) =>
  Course.updateOne({ _id: courseId }, { $push: { billingPurchaseList: payload } });

exports.updateBillingPurchase = async (courseId, billingPurchaseId, payload) => Course.updateOne(
  { _id: courseId, 'billingPurchaseList._id': billingPurchaseId },
  {
    $set: {
      'billingPurchaseList.$.price': payload.price,
      'billingPurchaseList.$.count': payload.count,
      ...(!!payload.description && { 'billingPurchaseList.$.description': payload.description }),
    },
    ...(get(payload, 'description') === '' && { $unset: { 'billingPurchaseList.$.description': '' } }),
  }
);

exports.deleteBillingPurchase = async (courseId, billingPurchaseId) => Course.updateOne(
  { _id: courseId },
  { $pull: { billingPurchaseList: { _id: billingPurchaseId } } }
);

exports.getCourseTrainerSalary = (course) => {
  if (course.trainers.length !== 1) return undefined;

  const billingPurchaseList = course.billingPurchaseList || [];
  let salary = billingPurchaseList.find(item => item.billingItem?.type === TRAINER_SALARY);
  if (!salary) {
    const CONSULTING_PROGRAM_IDS = (process.env.CONSULTING_PROGRAM_IDS || '').split(',');
    if (UtilsHelper.doesArrayIncludeId(CONSULTING_PROGRAM_IDS, get(course, 'subProgram.program._id'))) {
      salary = billingPurchaseList
        .find(item => UtilsHelper.areObjectIdsEquals(item.billingItem?._id, process.env.CONSULTING_BILLING_ITEM));
    }
  }

  return salary ? NumbersHelper.toNumber(NumbersHelper.multiply(salary.price, salary.count)) : undefined;
};

// Trainer billing was not tracked in the app before September 1st, 2026:
// courses archived before this date are considered as paid
const TRAINER_PAYMENTS_START_DATE = '2026-08-31T22:00:00.000Z';

exports.listTrainersBilling = async (query) => {
  let courseIdsWithSlotsOrBillsInPeriod;
  if (query.startDate) {
    const slotsInPeriod = await CourseSlot
      .find({ startDate: { $gte: query.startDate }, endDate: { $lte: query.endDate } }, { course: 1 })
      .lean();
    const billsInPeriod = await TrainerBill
      .find({ submittedAt: { $gte: query.startDate, $lte: query.endDate }, course: { $exists: true } }, { course: 1 })
      .lean();
    courseIdsWithSlotsOrBillsInPeriod = uniqBy(
      [...slotsInPeriod.map(slot => slot.course), ...billsInPeriod.map(bill => bill.course)],
      id => id.toHexString()
    );
  }

  const courses = await Course
    .find(
      {
        ...(courseIdsWithSlotsOrBillsInPeriod && { _id: { $in: courseIdsWithSlotsOrBillsInPeriod } }),
        ...(query.trainer ? { trainers: query.trainer } : { 'trainers.0': { $exists: true } }),
        type: { $nin: [SINGLE, INTER_B2C] },
      },
      { trainers: 1, createdAt: 1, billingPurchaseList: 1, type: 1, misc: 1, tradeName: 1, archivedAt: 1 }
    )
    .populate({ path: 'companies', select: 'name' })
    .populate({ path: 'subProgram', select: 'program', populate: { path: 'program', select: 'name' } })
    .populate({ path: 'trainers', select: 'identity' })
    .populate({ path: 'billingPurchaseList.billingItem', select: 'type' })
    .sort({ createdAt: -1 })
    .lean();
  if (!courses.length) return [];

  const trainerBills = await TrainerBill
    .find(
      { course: { $in: courses.map(c => c._id) }, ...(query.trainer && { trainer: query.trainer }) },
      { course: 1, amount: 1, trainer: 1, submittedAt: 1 }
    )
    .populate({ path: 'payment', select: 'status' })
    .lean();
  const billsByTrainerAndCourse = groupBy(trainerBills, bill => `${bill.trainer}-${bill.course}`);

  const trainers = query.trainer
    ? [courses[0].trainers.find(t => UtilsHelper.areObjectIdsEquals(t._id, query.trainer))]
    : uniqBy(courses.flatMap(c => c.trainers), t => t._id.toHexString());

  const trainersBilling = [];
  for (const trainer of trainers) {
    const filteredTrainerCourses = courses
      .filter(course => UtilsHelper.doesArrayIncludeId(course.trainers.map(t => t._id), trainer._id));

    const trainerCourses = [];
    for (const course of filteredTrainerCourses) {
      const plannedSalary = exports.getCourseTrainerSalary(course);
      const courseBills = billsByTrainerAndCourse[`${trainer._id}-${course._id}`] || [];
      let invoicedAmount = 0;
      let paidAmount = 0;
      const billsSubmissionDates = [];
      for (const bill of courseBills) {
        invoicedAmount = NumbersHelper.add(invoicedAmount, bill.amount);
        if (bill.payment?.status === PAID) paidAmount = NumbersHelper.add(paidAmount, bill.amount);
        billsSubmissionDates.push(bill.submittedAt);
      }
      invoicedAmount = NumbersHelper.toNumber(invoicedAmount);
      paidAmount = NumbersHelper.toNumber(paidAmount);

      const isArchivedBeforePaymentsStart = !!course.archivedAt &&
        CompaniDate(course.archivedAt).isBefore(TRAINER_PAYMENTS_START_DATE);

      let status = INVOICED;
      if (isArchivedBeforePaymentsStart) status = PAID;
      else if (NumbersHelper.isEqualTo(invoicedAmount, 0)) status = NOT_INVOICED;
      else if (plannedSalary !== undefined && NumbersHelper.isLessThan(invoicedAmount, plannedSalary)) {
        status = PARTIALLY_INVOICED;
      } else if (NumbersHelper.isEqualTo(invoicedAmount, paidAmount)) {
        status = PAID;
      }

      trainerCourses.push({
        ...omit(course, ['billingPurchaseList', 'archivedAt']),
        ...(plannedSalary !== undefined && { plannedSalary }),
        invoicedAmount,
        paidAmount,
        status,
        ...(status === INVOICED && { billsSubmissionDates }),
      });
    }

    trainersBilling.push({ ...trainer, courses: trainerCourses });
  }

  return trainersBilling;
};
