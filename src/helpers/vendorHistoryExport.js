const compact = require('lodash/compact');
const get = require('lodash/get');
const uniqBy = require('lodash/uniqBy');
const groupBy = require('lodash/groupBy');
const pick = require('lodash/pick');
const {
  NO_DATA,
  INTRA,
  ON_SITE,
  REMOTE,
  STEP_TYPES,
  EXPECTATIONS,
  END_OF_COURSE,
  OPEN_QUESTION,
  SURVEY,
  QUESTION_ANSWER,
  TRAINING_ORGANISATION_MANAGER,
  VENDOR_ADMIN,
  BILLING_DOCUMENTS,
  CREDIT_NOTE,
  BILL,
  PAYMENT_TYPES_LIST,
  PAYMENT_NATURE_LIST,
  DD_MM_YYYY,
  HH_MM_SS,
  DAY,
  ESTIMATED_START_DATE_EDITION,
  E_LEARNING,
  SELF_POSITIONNING,
  START_COURSE,
  END_COURSE,
  SINGLE,
  COURSE_TYPES,
  INTRA_HOLDING,
  INTER_B2B,
  PAYMENT_STATUS_LIST,
  PRESENT,
  DRAFT,
  SLOT_STATUS,
  MINUTE,
  DRIVING,
} = require('./constants');
const { CompaniDate } = require('./dates/companiDates');
const { CompaniDuration } = require('./dates/companiDurations');
const DatesUtilsHelper = require('./dates/utils');
const UtilsHelper = require('./utils');
const NumbersHelper = require('./numbers');
const CourseBillHelper = require('./courseBills');
const CourseHelper = require('./courses');
const CourseSlotHelper = require('./courseSlots');
const AttendanceSheet = require('../models/AttendanceSheet');
const CourseSmsHistory = require('../models/CourseSmsHistory');
const CourseSlot = require('../models/CourseSlot');
const CourseBill = require('../models/CourseBill');
const CourseCreditNote = require('../models/CourseCreditNote');
const DistanceMatrixHelper = require('./distanceMatrix');
const CourseRepository = require('../repositories/CourseRepository');
const QuestionnaireHistory = require('../models/QuestionnaireHistory');
const CourseHistory = require('../models/CourseHistory');
const Questionnaire = require('../models/Questionnaire');
const CoursePayment = require('../models/CoursePayment');
const TrainerPayment = require('../models/TrainerPayment');
const ActivityHistory = require('../models/ActivityHistory');
const Course = require('../models/Course');

const getEndOfCourse = (slotsGroupedByDate, slotsToPlan) => {
  if (slotsToPlan.length) return '';
  if (slotsGroupedByDate.length) {
    const lastDate = slotsGroupedByDate.length - 1;
    const lastSlot = slotsGroupedByDate[lastDate].length - 1;
    return CompaniDate(slotsGroupedByDate[lastDate][lastSlot].endDate).format(DD_MM_YYYY);
  }
  return '';
};

const getStartOfCourse = slotsGroupedByDate => (slotsGroupedByDate.length
  ? CompaniDate(slotsGroupedByDate[0][0].startDate).format(DD_MM_YYYY)
  : '');

const isSlotInInterval = (slot, startDate, endDate) => CompaniDate(slot.startDate).isAfter(startDate) &&
  CompaniDate(slot.endDate).isBefore(endDate);

const getAttendancesCountInfos = (course) => {
  const attendances = course.slots.map(slot => slot.attendances).flat();
  const presences = attendances.filter(a => a.status === PRESENT);
  const courseTraineeList = course.trainees.map(trainee => trainee._id);
  const subscribedAttendances = presences
    .filter(attendance => UtilsHelper.doesArrayIncludeId(courseTraineeList, attendance.trainee))
    .length;

  const upComingSlots = course.slots.filter(slot => CompaniDate().isBefore(slot.startDate));
  const attendancesToCome = upComingSlots.reduce((acc, slot) => {
    if (slot.trainees) return acc + slot.trainees.length;
    return acc + course.trainees.length;
  }, 0);

  const unsubscribedTrainees = uniqBy(presences.map(a => a.trainee), trainee => trainee.toString())
    .filter(attendanceTrainee => !UtilsHelper.doesArrayIncludeId(courseTraineeList, attendanceTrainee))
    .length;

  const unsubscribedAttendances = presences.length - subscribedAttendances;

  const expectedAttendancesCount = course.slots.reduce((acc, slot) => {
    if (slot.trainees) return acc + slot.trainees.length;
    return acc + course.trainees.length;
  }, 0);

  return {
    subscribedAttendances,
    unsubscribedAttendances,
    absences: attendances.length - presences.length,
    emptyAttendances: expectedAttendancesCount - (attendances.length - unsubscribedAttendances) - attendancesToCome,
    unsubscribedTrainees,
    pastSlots: course.slots.length - upComingSlots.length,
  };
};

const getBillsInfos = (course) => {
  const validatedBillsWithoutCreditNote = course.bills.filter(bill => !bill.courseCreditNote && bill.billedAt);
  const draftBills = course.bills.filter(bill => !bill.billedAt);

  const payerList =
    [...new Set(validatedBillsWithoutCreditNote.map(bill => get(bill, 'payer.name')))]
      .sort((a, b) => a.localeCompare(b))
      .toString();
  const computedAmounts = validatedBillsWithoutCreditNote.map(bill => CourseBillHelper.computeAmounts(bill));
  const draftNetExclTaxes = draftBills.length
    ? draftBills
      .map(bill => CourseBillHelper.getDetailWithTaxes(bill).netExclTaxes)
      .reduce((acc, value) => acc + value, 0)
    : '';

  const amountsInfos = validatedBillsWithoutCreditNote.length
    ? {
      netInclTaxes: computedAmounts.map(amount => amount.netInclTaxes).reduce((acc, value) => acc + value, 0),
      netExclTaxes: computedAmounts.map(amount => amount.netExclTaxes).reduce((acc, value) => acc + value, 0),
      draftNetExclTaxes,
      paid: computedAmounts.map(amount => amount.paid).reduce((acc, value) => acc + value, 0),
      total: computedAmounts.map(amount => amount.total).reduce((acc, value) => acc + value, 0),
    }
    : { netExclTaxes: '', netInclTaxes: '', paid: '', total: '', draftNetExclTaxes };

  if ([INTRA, SINGLE].includes(course.type)) {
    const billsCountForExport = {
      validatedBillsCount: validatedBillsWithoutCreditNote.length,
      expectedBillsCount: course.expectedBillsCount,
    };
    const isBilled = !!course.expectedBillsCount &&
      validatedBillsWithoutCreditNote.length === course.expectedBillsCount;

    return { isBilled, billsCountForExport, payerList, ...amountsInfos };
  }

  const validatedBillsCount = validatedBillsWithoutCreditNote
    .map(bill => bill.companies.length).reduce((acc, value) => acc + value, 0);
  const billsCountForExport = {
    validatedBillsCount,
    expectedBillsCount: course.companies.length * 3,
  };
  const isBilled = course.companies.length && validatedBillsCount === course.companies.length * 3;

  return { isBilled, billsCountForExport, payerList, ...amountsInfos };
};

const getBillingPurchasesAmounts = (course, billingItemNames) => {
  const amountsByName = (course.billingPurchaseList || []).reduce((acc, purchase) => {
    const { name } = purchase.billingItem;
    acc[name] = NumbersHelper.add(acc[name] || 0, NumbersHelper.multiply(purchase.price, purchase.count));
    return acc;
  }, {});

  return billingItemNames.reduce((acc, name) => {
    acc[name] = UtilsHelper.formatFloatForExport(amountsByName[name] || 0);
    return acc;
  }, {});
};

const getProgress = (pastSlots, course) =>
  UtilsHelper.formatFloatForExport(pastSlots / (course.slots.length + course.slotsToPlan.length));

const getCourseCompletion = async (course) => {
  const courseActivitiesIds = course.subProgram.steps.map(s => s.activities).flat();
  const courseTraineesIds = course.trainees.map(t => t._id);
  const courseActivityHistories = await ActivityHistory
    .find({ $and: [{ activity: { $in: courseActivitiesIds }, user: { $in: courseTraineesIds } }] })
    .lean();
  const activityHistoriesGroupedByActivity = groupBy(courseActivityHistories, 'activity');
  const elearningSteps = course.subProgram.steps.filter(s => s.type === E_LEARNING);

  let totalStepProgress = 0;
  for (const step of elearningSteps) {
    let totalActivityProgress = 0;
    for (const activity of step.activities) {
      const traineesWithAH = Object.keys(groupBy(activityHistoriesGroupedByActivity[activity], 'user'));

      const activityAverageProgress = course.trainees.length
        ? NumbersHelper.divide(traineesWithAH.length, course.trainees.length)
        : 0;
      totalActivityProgress = NumbersHelper.add(totalActivityProgress, activityAverageProgress);
    }

    const stepAverageProgress = NumbersHelper.divide(totalActivityProgress, step.activities.length);
    totalStepProgress = NumbersHelper.add(totalStepProgress, stepAverageProgress);
  }
  return elearningSteps.length
    ? NumbersHelper.toFixedToFloat(NumbersHelper.divide(totalStepProgress, elearningSteps.length))
    : 0;
};

const formatTrainersName = courseTrainers => courseTrainers
  .map(trainer => UtilsHelper.formatIdentity(trainer.identity, 'FL'))
  .join(', ');

const formatCourseForExport = async (
  course,
  courseQH,
  smsCount,
  asCount,
  estimatedStartDateHistory,
  billingItemNames
) => {
  const slotsGroupedByDate = CourseHelper.groupSlotsByDate(course.slots);
  const {
    subscribedAttendances,
    unsubscribedAttendances,
    absences,
    emptyAttendances,
    unsubscribedTrainees,
    pastSlots,
  } = getAttendancesCountInfos(course);

  const expectactionQuestionnaireAnswers = courseQH
    .filter(qh => qh.questionnaire.type === EXPECTATIONS)
    .length;
  const endQuestionnaireAnswers = courseQH
    .filter(qh => qh.questionnaire.type === END_OF_COURSE)
    .length;

  const {
    isBilled,
    billsCountForExport,
    payerList,
    netInclTaxes,
    netExclTaxes,
    draftNetExclTaxes,
    paid,
    total,
  } = getBillsInfos(course);

  const companiesName = course.companies.map(co => co.name).sort((a, b) => a.localeCompare(b)).toString();

  const courseCompletion = await getCourseCompletion(course);

  let priceDetails = '';
  let price = 0;
  if (course.prices) {
    if ([INTRA_HOLDING, INTER_B2B].includes(course.type)) {
      course.companies.forEach((company) => {
        const companyPrice = course.prices.find(p => UtilsHelper.areObjectIdsEquals(p.company, company._id));

        if (!companyPrice) return;

        let formattedPrice = UtilsHelper.formatPrice(companyPrice.global);
        price = NumbersHelper.add(price, companyPrice.global);

        if (companyPrice.trainerFees) {
          formattedPrice += ` (+ frais gestion: ${UtilsHelper.formatPrice(companyPrice.trainerFees)})`;
          price = NumbersHelper.add(price, companyPrice.trainerFees);
        }

        priceDetails += `\n${company.name}: ${formattedPrice}`;
      });
    } else {
      let formattedPrice = UtilsHelper.formatPrice(course.prices[0].global);
      price = NumbersHelper.add(price, course.prices[0].global);

      if (course.prices[0].trainerFees) {
        formattedPrice += ` (+ frais gestion: ${UtilsHelper.formatPrice(course.prices[0].trainerFees)})`;
        price = NumbersHelper.add(price, course.prices[0].trainerFees);
      }

      priceDetails += formattedPrice;
    }
  }

  const companiesHolding = [...new Set(compact(course.companies.map(c => get(c, 'holding.name'))))];

  const billingPurchaseColumns = getBillingPurchasesAmounts(course, billingItemNames);
  const totalCost = (course.billingPurchaseList || []).reduce((acc, value) => NumbersHelper.add(acc, value.price), 0) ||
    0;
  const grossMargin = price ? NumbersHelper.subtract(price, totalCost) : '';
  const grossMarginRatio = grossMargin ? NumbersHelper.multiply(NumbersHelper.divide(grossMargin, price), 100) : '';

  return {
    Identifiant: course._id,
    Type: COURSE_TYPES[course.type],
    Payeur: payerList || '',
    Structure: companiesName || '',
    'Société mère': companiesHolding.length ? companiesHolding.join(', ') : get(course, 'holding.name', ''),
    'Nom commercial': course.tradeName || '',
    Programme: get(course, 'subProgram.program.name') || '',
    'Id programme': get(course, 'subProgram.program._id') || '',
    'Sous-Programme': get(course, 'subProgram.name') || '',
    'Infos complémentaires': course.misc,
    Intervenant·es: formatTrainersName(get(course, 'trainers', [])),
    'Début de formation': getStartOfCourse(slotsGroupedByDate),
    'Fin de formation': getEndOfCourse(slotsGroupedByDate, course.slotsToPlan),
    'Chargé des opérations': UtilsHelper.formatIdentity(get(course, 'operationsRepresentative.identity') || '', 'FL'),
    'Contact pour la formation': UtilsHelper.formatIdentity(get(course, 'contact.identity') || '', 'FL'),
    'Nombre d\'inscrits': get(course, 'trainees.length'),
    'Nombre de dates': slotsGroupedByDate.length,
    'Nombre de créneaux': get(course, 'slots.length'),
    'Nombre de créneaux à planifier': get(course, 'slotsToPlan.length'),
    'Durée Totale': UtilsHelper.getTotalDurationForExport(course.slots),
    'Nombre de SMS envoyés': smsCount,
    'Nombre de personnes connectées à l\'app': course.trainees
      .filter(trainee => trainee.firstMobileConnectionDate).length,
    'Complétion eLearning moyenne': UtilsHelper.formatFloatForExport(courseCompletion),
    'Nombre de réponses au questionnaire de recueil des attentes': expectactionQuestionnaireAnswers,
    'Nombre de réponses au questionnaire de satisfaction': endQuestionnaireAnswers,
    'Date de démarrage souhaitée': course.estimatedStartDate
      ? CompaniDate(course.estimatedStartDate).format(DD_MM_YYYY)
      : '',
    'Première date de démarrage souhaitée': estimatedStartDateHistory
      ? CompaniDate(estimatedStartDateHistory[0].update.estimatedStartDate.to).format(DD_MM_YYYY)
      : '',
    'Nombre de feuilles d\'émargement chargées': asCount,
    'Nombre de présences': subscribedAttendances,
    'Nombre d\'absences': absences,
    'Nombre d\'émargements non remplis': emptyAttendances,
    'Nombre de stagiaires non prévus': unsubscribedTrainees,
    'Nombre de présences non prévues': unsubscribedAttendances,
    Avancement: getProgress(pastSlots, course),
    Archivée: course.archivedAt ? 'Oui' : 'Non',
    'Date d\'archivage': course.archivedAt ? CompaniDate(course.archivedAt).format(DD_MM_YYYY) : '',
    'Prix de la formation': UtilsHelper.formatFloatForExport(price),
    'Détail du prix': priceDetails,
    'Nombre de factures validées': billsCountForExport.validatedBillsCount,
    'Nombre de factures attendues': billsCountForExport.expectedBillsCount,
    Facturée: isBilled ? 'Oui' : 'Non',
    'Montant à facturer HT': UtilsHelper.formatFloatForExport(draftNetExclTaxes),
    'Montant facturé HT': UtilsHelper.formatFloatForExport(netExclTaxes),
    'Montant facturé TTC': UtilsHelper.formatFloatForExport(netInclTaxes),
    'Montant réglé': UtilsHelper.formatFloatForExport(paid),
    Solde: UtilsHelper.formatFloatForExport(total),
    ...billingPurchaseColumns,
    ...course.type !== SINGLE && {
      'Marge brute (€)': UtilsHelper.formatFloatForExport(grossMargin),
      'Marge brute (%)': UtilsHelper.formatFloatForExport(grossMarginRatio),
    },
    'Date de création': CompaniDate(course.createdAt).format(DD_MM_YYYY),
    ...course.type === SINGLE && { 'Id apprenant·e': get(course, 'trainees[0]._id') || '' },
  };
};

exports.exportCourseHistory = async (startDate, endDate, credentials, courseTypes) => {
  const courses = await CourseRepository.findCoursesForExport(startDate, endDate, credentials, courseTypes);

  const filteredCourses = courses
    .filter(course => !course.slots.length || course.slots.some(slot => isSlotInInterval(slot, startDate, endDate)));

  if (!filteredCourses.length) return [[NO_DATA]];

  const courseIds = filteredCourses.map(course => course._id);
  const isVendorUser = [TRAINING_ORGANISATION_MANAGER, VENDOR_ADMIN].includes(get(credentials, 'role.vendor.name'));
  const [
    questionnaireHistories,
    smsList,
    attendanceSheetList,
    estimatedStartDateHistories,
  ] = await Promise.all([
    QuestionnaireHistory
      .find({ course: { $in: courseIds } })
      .select('course questionnaire')
      .populate({ path: 'questionnaire', select: 'type' })
      .setOptions({ isVendorUser })
      .lean(),
    CourseSmsHistory.find({ course: { $in: courseIds } }).select('course').lean(),
    AttendanceSheet.find({ course: { $in: courseIds } }).select('course').setOptions({ isVendorUser }).lean(),
    CourseHistory.find(
      {
        course: { $in: courseIds },
        action: ESTIMATED_START_DATE_EDITION,
        update: { estimatedStartDate: { from: '' } },
      },
      { course: 1, update: 1 }
    ).lean(),
  ]);

  const rows = [];
  const groupedSms = groupBy(smsList, 'course');
  const grouppedAttendanceSheets = groupBy(attendanceSheetList, 'course');
  const groupedCourseQuestionnaireHistories = groupBy(questionnaireHistories, 'course');
  const groupedEstimatedStartDateHistories = groupBy(estimatedStartDateHistories, 'course');
  const billingItemNames = [
    ...new Set(filteredCourses.flatMap(course => (course.billingPurchaseList || []).map(p => p.billingItem.name))),
  ];

  for (const course of filteredCourses) {
    const smsCount = (groupedSms[course._id] || []).length;
    const asCount = (grouppedAttendanceSheets[course._id] || []).length;
    const courseQH = groupedCourseQuestionnaireHistories[course._id] || [];
    const estimatedStartDateHistory = groupedEstimatedStartDateHistories[course._id];

    rows.push(
      await formatCourseForExport(course, courseQH, smsCount, asCount, estimatedStartDateHistory, billingItemNames)
    );
  }

  return [Object.keys(rows[0]), ...rows.map(d => Object.values(d))];
};

const getAddress = (slot) => {
  if (get(slot, 'step.type') === ON_SITE) return get(slot, 'address.fullAddress') || '';
  if (get(slot, 'step.type') === REMOTE) return slot.meetingLink || '';

  return '';
};

const getDistanceForExport = async (query, cache) => {
  const key = `${query.origins}|${query.destinations}|${query.mode}`;
  if (!cache.has(key)) {
    try {
      const distanceMatrix = await DistanceMatrixHelper.getOrCreateDistanceMatrix(query);
      cache.set(key, distanceMatrix ? UtilsHelper.formatFloatForExport(distanceMatrix.distance / 1000, 2) : '');
    } catch (e) {
      console.error(e);
      cache.set(key, '');
    }
  }

  return cache.get(key);
};

exports.exportCourseSlotHistory = async (startDate, endDate, credentials, courseTypes) => {
  const distanceCache = new Map();
  const courseSlots = await CourseSlot.find({ startDate: { $lte: endDate }, endDate: { $gte: startDate } })
    .populate({ path: 'step', select: 'type name durationCountedPerTrainer' })
    .populate({
      path: 'course',
      select: 'type trainees misc subProgram companies tradeName rolesPerTrainer',
      match: { type: { $in: courseTypes } },
      populate: [
        { path: 'companies', select: 'name' },
        { path: 'trainees', select: 'identity' },
        { path: 'subProgram', select: 'program trainerPriceVersions', populate: [{ path: 'program', select: 'name' }] },
      ],
    })
    .populate({
      path: 'attendances',
      options: {
        isVendorUser: [TRAINING_ORGANISATION_MANAGER, VENDOR_ADMIN].includes(get(credentials, 'role.vendor.name')),
      },
    })
    .populate({ path: 'trainers', select: 'identity contact' })
    .populate({
      path: 'trainerBillings.trainerBill',
      select: 'number',
      populate: { path: 'payment', select: 'status' },
    })
    .lean();
  const filteredCourseSlots = courseSlots.filter(s => s.course);

  const rows = [];
  for (const slot of filteredCourseSlots) {
    const slotDuration = UtilsHelper.getDurationForExport(slot);

    let slotAmount = '';
    let hasUnresolvedHourlyAmount = false;
    if (slot.course.type === SINGLE) {
      const duration = CompaniDate(slot.endDate).diff(slot.startDate, MINUTE);
      const durationObj = CompaniDuration(duration).asHours();
      const hourlyAmounts = (slot.trainers || []).map(trainer => CourseSlotHelper.getHourlyAmount(slot, trainer._id));
      hasUnresolvedHourlyAmount = hourlyAmounts.includes(null);
      const totalHourlyAmount = hourlyAmounts.reduce((acc, amount) => NumbersHelper.add(acc, amount || 0), 0);
      slotAmount = NumbersHelper.multiply(durationObj, totalHourlyAmount);
    }

    const presences = [];
    const absences = [];
    const traineesIds = slot.course.trainees.map(t => t._id);
    slot.attendances.forEach((attendance) => {
      const isCourseTrainee = UtilsHelper.doesArrayIncludeId(traineesIds, attendance.trainee);
      if (!isCourseTrainee) return;
      if (attendance.status === PRESENT) presences.push(attendance);
      else absences.push(attendance);
    });
    const presencesCount = presences.length;
    const absencesCount = absences.length;
    const absencesDuration = NumbersHelper.multiply(absencesCount, Number(slotDuration.replace(',', '.')));

    let trainersData;
    if (slot.trainers.length === 1) {
      const { status, trainerBilling } = CourseSlotHelper.getSlotStatus(slot, slot.trainers[0]._id);
      const trainerAddress = get(slot.trainers[0], 'contact.address.fullAddress', '');
      const slotAddress = get(slot, 'address.fullAddress');
      trainersData = {
        status: SLOT_STATUS[status],
        bills: get(trainerBilling, 'trainerBill') ? trainerBilling.trainerBill.number : '',
        addresses: trainerAddress,
        distances: '',
      };
      if (!courseTypes.includes(SINGLE) && slotAddress && trainerAddress) {
        const query = { origins: trainerAddress, destinations: slotAddress, mode: DRIVING };
        trainersData.distances = await getDistanceForExport(query, distanceCache);
      }
    } else {
      trainersData = { status: [], bills: [], addresses: [], distances: [] };
      for (const trainer of (slot.trainers || [])) {
        const { status, trainerBilling } = CourseSlotHelper.getSlotStatus(slot, trainer._id);
        const trainerIdentity = UtilsHelper.formatIdentity(trainer.identity, 'FL');

        trainersData.status.push(`${trainerIdentity} : ${SLOT_STATUS[status]}`);
        if (get(trainerBilling, 'trainerBill')) {
          trainersData.bills.push(`${trainerIdentity} : ${trainerBilling.trainerBill.number}`);
        }
        const trainerAddress = get(trainer, 'contact.address.fullAddress');
        if (trainerAddress) {
          trainersData.addresses.push(`${trainerIdentity} : ${trainerAddress}`);
          const slotAddress = get(slot, 'address.fullAddress');
          if (!courseTypes.includes(SINGLE) && slotAddress && trainerAddress) {
            const query = { origins: trainerAddress, destinations: slotAddress, mode: DRIVING };
            const distance = await getDistanceForExport(query, distanceCache);
            if (distance) trainersData.distances.push(`${trainerIdentity} : ${distance}`);
          }
        }
      }
      trainersData.status = trainersData.status.join(', ');
      trainersData.bills = trainersData.bills.join(', ');
      trainersData.addresses = trainersData.addresses.join(', ');
      trainersData.distances = trainersData.distances.join(', ');
    }

    rows.push({
      'Id Créneau': slot._id,
      'Id Formation': slot.course._id,
      Formation: CourseHelper.composeCourseName(slot.course),
      Étape: get(slot, 'step.name') || '',
      Type: STEP_TYPES[get(slot, 'step.type')] || '',
      ...(courseTypes.includes(SINGLE) &&
        { Apprenant: UtilsHelper.formatIdentity(slot.course.trainees[0].identity, 'FL') }),
      'Date de création': CompaniDate(slot.createdAt).format(`${DD_MM_YYYY} ${HH_MM_SS}`) || '',
      'Date de début': CompaniDate(slot.startDate).format(`${DD_MM_YYYY} ${HH_MM_SS}`) || '',
      'Date de fin': CompaniDate(slot.endDate).format(`${DD_MM_YYYY} ${HH_MM_SS}`) || '',
      Durée: slotDuration,
      Adresse: getAddress(slot),
      'Nombre de présences': presencesCount,
      'Nombre d\'absences': absencesCount,
      'Durée absences': UtilsHelper.formatFloatForExport(absencesDuration),
      'Nombre de présences non prévues': slot.attendances.length - presencesCount - absencesCount,
      'Nombre d\'émargements non remplis': (slot.trainees ? slot.trainees.length : slot.course.trainees.length)
        - presencesCount - absencesCount,
      ...(!courseTypes.includes(SINGLE) && {
        'Nombre d\'apprenants non concernés': slot.trainees
          ? slot.course.trainees.filter(t => !UtilsHelper.doesArrayIncludeId(slot.trainees, t._id)).length
          : 0,
      }),
      Intervenants: (slot.trainers || []).map(t => UtilsHelper.formatIdentity(t.identity, 'FL')).join(', '),
      ...(courseTypes.includes(SINGLE) && {
        Statut: trainersData.status,
        'Facture intervenant': trainersData.bills,
        Montant: hasUnresolvedHourlyAmount ? 'Erreur' : UtilsHelper.formatFloatForExport(slotAmount),
      }),
      ...(!courseTypes.includes(SINGLE) && {
        'Adresse(s) intervenant(s)': trainersData.addresses,
        Distances: trainersData.distances,
      }),
      ...(courseTypes.includes(SINGLE) && { 'Id apprenant·e': get(slot, 'course.trainees[0]._id') || '' }),
    });
  }

  return rows.length ? [Object.keys(rows[0]), ...rows.map(d => Object.values(d))] : [[NO_DATA]];
};

const _findAnswerText = (answers, answerId) => {
  const answer = answers.find(qa => UtilsHelper.areObjectIdsEquals(qa._id, answerId));

  return answer ? answer.text : '';
};

const _getAnswerForExport = (questionnaireCard, questionnaireHistoryAnswersList) => {
  const qAnswer = questionnaireHistoryAnswersList
    .find(qa => UtilsHelper.areObjectIdsEquals(qa.card._id, questionnaireCard._id));

  return qAnswer
    ? qAnswer.answerList
      .map(a => (UtilsHelper.isStringedObjectId(a) ? _findAnswerText(qAnswer.card.qcAnswers, a) : a))
      .join()
    : '';
};

exports.exportEndOfCourseQuestionnaireHistory = async (startDate, endDate, credentials) => {
  const rows = [];
  const isRofOrAdmin = [TRAINING_ORGANISATION_MANAGER, VENDOR_ADMIN].includes(get(credentials, 'role.vendor.name'));

  const endOfCourseQuestionnaires = await Questionnaire
    .find({ type: END_OF_COURSE, status: { $ne: DRAFT } })
    .populate({ path: 'cards', select: 'question template' })
    .populate({
      path: 'histories',
      options: { isVendorUser: isRofOrAdmin },
      match: { createdAt: { $gte: startDate, $lte: endDate } },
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
    })
    .lean({ virtuals: true });

  const cards = endOfCourseQuestionnaires
    .filter(q => get(q, 'histories.length'))
    .sort(DatesUtilsHelper.ascendingSortBy('publishedAt'))
    .flatMap(q => q.cards)
    .filter(card => [OPEN_QUESTION, SURVEY, QUESTION_ANSWER].includes(card.template));

  for (const qHistory of endOfCourseQuestionnaires.flatMap(q => q.histories)) {
    const questionsAnswers = cards
      .reduce((acc, card) => {
        acc[card.question] = _getAnswerForExport(card, qHistory.questionnaireAnswersList);
        return acc;
      }, {});

    const row = {
      'Id formation': get(qHistory, 'course._id') || '',
      'Nom commercial': get(qHistory, 'course.tradeName') || '',
      Programme: get(qHistory, 'course.subProgram.program.name') || '',
      'Sous-programme': get(qHistory, 'course.subProgram.name') || '',
      'Prénom Nom intervenant·e': formatTrainersName(get(qHistory, 'course.trainers', [])),
      Structure: get(qHistory, 'company.name'),
      'Date de réponse': CompaniDate(qHistory.createdAt).format(`${DD_MM_YYYY} ${HH_MM_SS}`),
      'Origine de réponse': qHistory.origin,
      'Prénom Nom répondant(e)': UtilsHelper.formatIdentity(get(qHistory, 'user.identity') || '', 'FL'),
      'Mail répondant(e)': get(qHistory, 'user.local.email'),
      'Numéro de tél répondant(e)': get(qHistory, 'user.contact.phone')
        ? `${UtilsHelper.formatPhone(qHistory.user.contact)}`
        : '',
      ...questionsAnswers,
    };

    rows.push(row);
  }

  return rows.length ? [Object.keys(rows[0]), ...rows.map(d => Object.values(d))] : [[NO_DATA]];
};

const formatCommonInfos = (bill, netInclTaxes, netExclTaxes) => {
  const companyName = bill.course.type === INTRA ? `${bill.companies[0].name} - ` : '';
  const misc = bill.course.misc ? ` - ${bill.course.misc}` : '';
  const courseName = `${companyName}${bill.course.tradeName}${misc}`;

  const { bic, iban, debitMandates } = bill.payer;
  const lastMandate = UtilsHelper.getLastVersion(debitMandates || [], 'createdAt');

  return {
    'Id formation': bill.course._id,
    Formation: courseName,
    Programme: bill.course.subProgram.program.name,
    Apprenant: bill.course.type === SINGLE ? UtilsHelper.formatIdentity(bill.course.trainees[0].identity, 'FL') : '',
    Structure: bill.companies.map(c => c.name).join(', '),
    'Id payeur': bill.payer._id,
    Payeur: bill.payer.name,
    'Coordonnées bancaires du payeur renseignées': bic && iban ? 'Oui' : 'Non',
    'Date de signature de mandat du payeur': get(lastMandate, 'signedAt') && get(lastMandate, 'file.link')
      ? CompaniDate(lastMandate.signedAt).format(DD_MM_YYYY)
      : '',
    'Montant HT': UtilsHelper.formatFloatForExport(netExclTaxes),
    'Montant TTC': UtilsHelper.formatFloatForExport(netInclTaxes),
  };
};

const getCourseSlotInfo = (courseId, slotDataMap, slotsToPlanMap) => {
  const id = courseId.toString();
  const defaultSlots = {
    slotsCount: 0, pastSlotsCount: 0, firstSlotDate: null, lastSlotDate: null, allSlotDates: [],
  };
  const slots = slotDataMap.get(id) || defaultSlots;
  const slotsToPlanCount = slotsToPlanMap.get(id)?.slotsToPlanCount || 0;
  const middleIndex = Math.floor((slots.slotsCount + slotsToPlanCount - 1) / 2);

  return {
    slotsCount: slots.slotsCount,
    slotsToPlanCount,
    pastSlots: slots.pastSlotsCount,
    firstSlotDate: slots.firstSlotDate || null,
    middleSlotDate: middleIndex < slots.slotsCount ? slots.allSlotDates[middleIndex] : null,
    lastSlotDate: !slotsToPlanCount ? slots.lastSlotDate || null : null,
  };
};

exports.exportCourseBillAndCreditNoteHistory = async (startDate, endDate, credentials) => {
  const isVendorUser = [TRAINING_ORGANISATION_MANAGER, VENDOR_ADMIN].includes(get(credentials, 'role.vendor.name'));
  const [courseBills, courseCreditNotes] = await Promise.all([
    CourseBill
      .find({ billedAt: { $lte: endDate, $gte: startDate } })
      .populate({
        path: 'course',
        select: 'subProgram misc type trainees tradeName',
        populate: [
          { path: 'subProgram', select: 'program hourlyPaymentPlans', populate: { path: 'program', select: 'name' } },
          { path: 'trainees', select: 'identity' },
        ],
      })
      .populate({ path: 'companies', select: 'name' })
      .populate({ path: 'payer.company', select: 'name bic iban debitMandates' })
      .populate({ path: 'payer.fundingOrganisation', select: 'name' })
      .populate({ path: 'courseCreditNote', select: 'number', options: { isVendorUser } })
      .populate({
        path: 'coursePayments',
        select: 'netInclTaxes nature status',
        options: { isVendorUser },
        populate: { path: 'xmlSEPAFileInfos', select: 'name -coursePayments createdAt', options: { isVendorUser } },
      })
      .setOptions({ isVendorUser })
      .lean(),
    CourseCreditNote
      .find({ date: { $lte: endDate, $gte: startDate } })
      .populate({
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
      })
      .setOptions({ isVendorUser })
      .lean(),
  ]);

  const courseIds = uniqBy(
    [...courseBills.map(b => b.course._id), ...courseCreditNotes.map(cn => cn.courseBill.course._id)],
    id => id.toHexString()
  );

  if (!courseIds.length) return [[NO_DATA]];

  const [slotData, slotsToPlanData] = await Promise.all([
    CourseSlot.aggregate([
      { $match: { course: { $in: courseIds }, startDate: { $exists: true } } },
      { $sort: { startDate: 1 } },
      {
        $group: {
          _id: '$course',
          slotsCount: { $sum: 1 },
          pastSlotsCount: { $sum: { $cond: [{ $lte: ['$startDate', CompaniDate().toDate()] }, 1, 0] } },
          firstSlotDate: { $first: '$startDate' },
          lastSlotDate: { $last: '$startDate' },
          allSlotDates: { $push: '$startDate' },
        },
      },
    ]),
    CourseSlot.aggregate([
      { $match: { course: { $in: courseIds }, startDate: { $exists: false } } },
      { $group: { _id: '$course', slotsToPlanCount: { $sum: 1 } } },
    ]),
  ]);

  const slotDataMap = new Map(slotData.map(s => [s._id.toHexString(), s]));
  const slotsToPlanMap = new Map(slotsToPlanData.map(s => [s._id.toHexString(), s]));
  const rows = [];
  for (const bill of courseBills) {
    const {
      netInclTaxes,
      netExclTaxes,
      paid,
      total,
    } = CourseBillHelper.computeAmounts(bill);
    const slotInfo = getCourseSlotInfo(bill.course._id, slotDataMap, slotsToPlanMap);
    const commonInfos = formatCommonInfos(bill, netInclTaxes, netExclTaxes);
    const xmlSEPAFileInfos = compact((bill.coursePayments || []).map(p => (get(p, 'xmlSEPAFileInfos'))));

    const hourlyPaymentPlan = bill.hourlyPaymentPlan
      ? bill.course.subProgram.hourlyPaymentPlans
        .find(p => UtilsHelper.areObjectIdsEquals(bill.hourlyPaymentPlan, p._id))?.name || ''
      : '';

    const formattedBill = {
      Nature: BILLING_DOCUMENTS[BILL],
      Identifiant: bill.number,
      Date: CompaniDate(bill.billedAt).format(DD_MM_YYYY),
      ...commonInfos,
      'Montant réglé': bill.courseCreditNote
        ? UtilsHelper.formatFloatForExport(NumbersHelper.subtract(paid, netInclTaxes))
        : UtilsHelper.formatFloatForExport(paid),
      'Lot de prélèvement': xmlSEPAFileInfos.map(xml => xml.name).join(','),
      'Date du lot de prélèvement': xmlSEPAFileInfos
        .map(xml => (CompaniDate(xml.createdAt).format(DD_MM_YYYY)))
        .join(','),
      'Document lié': get(bill, 'courseCreditNote.number') || '',
      'Montant soldé': bill.courseCreditNote ? UtilsHelper.formatFloatForExport(netInclTaxes) : '',
      Solde: UtilsHelper.formatFloatForExport(total),
      'Envoyé le': (bill.sendingDates || []).map(date => CompaniDate(date).format(DD_MM_YYYY)).join(', '),
      Avancement: UtilsHelper
        .formatFloatForExport(slotInfo.pastSlots / (slotInfo.slotsCount + slotInfo.slotsToPlanCount)),
      'Début de la formation': slotInfo.firstSlotDate ? CompaniDate(slotInfo.firstSlotDate).format(DD_MM_YYYY) : '',
      'Milieu de la formation': slotInfo.middleSlotDate ? CompaniDate(slotInfo.middleSlotDate).format(DD_MM_YYYY) : '',
      'Fin de la formation': slotInfo.lastSlotDate ? CompaniDate(slotInfo.lastSlotDate).format(DD_MM_YYYY) : '',
      'Facture au réel': bill.hourlyPaymentPlan ? 'Oui' : 'Non',
      'Grille tarifaire': hourlyPaymentPlan,
    };

    rows.push(formattedBill);
  }

  for (const creditNote of courseCreditNotes) {
    const { netInclTaxes, netExclTaxes } = CourseBillHelper.computeAmounts(
      { ...creditNote.courseBill, courseCreditNote: { _id: creditNote._id } }
    );
    const commonInfos = formatCommonInfos(creditNote.courseBill, netInclTaxes, netExclTaxes);

    const formattedCreditNote = {
      Nature: BILLING_DOCUMENTS[CREDIT_NOTE],
      Identifiant: creditNote.number,
      Date: CompaniDate(creditNote.date).format(DD_MM_YYYY),
      ...commonInfos,
      'Montant réglé': '',
      'Lot de prélèvement': '',
      'Date du lot de prélèvement': '',
      'Document lié': creditNote.courseBill.number,
      'Montant soldé': '',
      Solde: '',
      'Envoyé le': '',
      Avancement: '',
      'Début de la formation': '',
      'Milieu de la formation': '',
      'Fin de la formation': '',
    };

    rows.push(formattedCreditNote);
  }

  return rows.length ? [Object.keys(rows[0]), ...rows.map(d => Object.values(d))] : [[NO_DATA]];
};

const getInterruptionDatesForExport = (interruptionDates) => {
  let isCourseInterrupted = 'Non';
  const now = CompaniDate();
  const interruptionDatesList = (interruptionDates || [])
    .map((interruption) => {
      const end = interruption.endDate ? CompaniDate(interruption.endDate).format(DD_MM_YYYY) : 'en cours';
      const isActive = CompaniDate(interruption.startDate).isBefore(now) &&
        (!interruption.endDate || CompaniDate(interruption.endDate).isAfter(now));
      if (isActive) isCourseInterrupted = 'Oui';
      return `${CompaniDate(interruption.startDate).format(DD_MM_YYYY)} - ${end}`;
    })
    .join(', ');

  return { interruptionDatesList, isCourseInterrupted };
};

exports.exportDraftCourseBillHistory = async (startDate, endDate, credentials) => {
  const isVendorUser = [TRAINING_ORGANISATION_MANAGER, VENDOR_ADMIN].includes(get(credentials, 'role.vendor.name'));
  const courseBills = await CourseBill
    .find({ billedAt: { $exists: false }, maturityDate: { $lte: endDate, $gte: startDate } })
    .populate({
      path: 'course',
      select: 'subProgram type trainees archivedAt interruptionDates',
      populate: [
        { path: 'subProgram', select: 'program hourlyPaymentPlans', populate: { path: 'program', select: 'name' } },
        { path: 'trainees', select: 'identity' },
      ],
    })
    .populate({
      path: 'companies',
      select: 'name',
      populate: { path: 'holding', populate: { path: 'holding', select: 'name' } },
    })
    .setOptions({ isVendorUser })
    .lean();

  if (!courseBills.length) return [[NO_DATA]];

  const rows = [];
  for (const bill of courseBills) {
    const { netExclTaxes, netInclTaxes } = CourseBillHelper.getDetailWithTaxes(bill);
    const companiesHolding = [...new Set(compact(bill.companies.map(c => get(c, 'holding.name'))))];
    const { interruptionDatesList, isCourseInterrupted } = getInterruptionDatesForExport(bill.course.interruptionDates);
    const hourlyPaymentPlan = bill.hourlyPaymentPlan
      ? bill.course.subProgram.hourlyPaymentPlans
        .find(p => UtilsHelper.areObjectIdsEquals(bill.hourlyPaymentPlan, p._id))?.name || ''
      : '';

    rows.push({
      'Id formation': bill.course._id,
      Programme: get(bill, 'course.subProgram.program.name') || '',
      'Id apprenant': bill.course.type === SINGLE ? bill.course.trainees[0]._id : '',
      Apprenant: bill.course.type === SINGLE ? UtilsHelper.formatIdentity(bill.course.trainees[0].identity, 'FL') : '',
      Structure: bill.companies.map(c => c.name).join(', '),
      'Société mère': companiesHolding.join(', '),
      'Date de facturation': CompaniDate(bill.maturityDate).format(DD_MM_YYYY),
      Description: bill.mainFee.description || '',
      'Montant HT': UtilsHelper.formatFloatForExport(netExclTaxes),
      'Montant TTC': UtilsHelper.formatFloatForExport(netInclTaxes),
      'Taux TVA': UtilsHelper.formatFloatForExport(bill.vat || 0),
      'Date d\'archivage': bill.course.archivedAt ? CompaniDate(bill.course.archivedAt).format(DD_MM_YYYY) : '',
      'En pause': isCourseInterrupted,
      'Liste des pauses': interruptionDatesList,
      'Facture au réel': bill.hourlyPaymentPlan ? 'Oui' : 'Non',
      'Grille tarifaire': hourlyPaymentPlan,
    });
  }

  return [Object.keys(rows[0]), ...rows.map(d => Object.values(d))];
};

exports.exportCoursePaymentHistory = async (startDate, endDate, credentials) => {
  const isVendorUser = [TRAINING_ORGANISATION_MANAGER, VENDOR_ADMIN].includes(get(credentials, 'role.vendor.name'));
  const paymentsOnPeriod = await CoursePayment.find({ date: { $lte: endDate, $gte: startDate } }, { courseBill: 1 })
    .setOptions({ isVendorUser })
    .lean();

  if (!paymentsOnPeriod.length) return [[NO_DATA]];

  const allPaymentsForCourseBills = await CoursePayment.find(
    { courseBill: { $in: paymentsOnPeriod.map(p => p.courseBill) } },
    { nature: 1, number: 1, date: 1, courseBill: 1, type: 1, netInclTaxes: 1, status: 1 }
  )
    .populate({
      path: 'courseBill',
      option: { isVendorUser },
      select: 'number payer course',
      populate: { path: 'course', select: 'type trainees', populate: { path: 'trainees', select: 'identity' } },
    })
    .populate({ path: 'xmlSEPAFileInfos', select: 'name createdAt', options: { isVendorUser } })
    .setOptions({ isVendorUser })
    .lean();

  const groupedAllPayments = Object.values(groupBy(allPaymentsForCourseBills, 'courseBill._id'))
    .map(paymentsByBill => [...paymentsByBill].sort(DatesUtilsHelper.ascendingSortBy('date')));

  const rows = groupedAllPayments
    .flatMap(billPayments => billPayments
      .reduce((acc, payment, paymentIndex) => {
        if (CompaniDate(payment.date).isSameOrBetween(startDate, endDate, DAY)) {
          acc.push({
            Nature: PAYMENT_NATURE_LIST[payment.nature],
            Identifiant: payment.number,
            Date: CompaniDate(payment.date).format(DD_MM_YYYY),
            'Facture associée': payment.courseBill.number,
            'Id payeur facture': payment.courseBill.payer._id,
            'Numéro du paiement (parmi ceux de la même facture)': paymentIndex + 1,
            'Moyen de paiement': PAYMENT_TYPES_LIST[payment.type],
            Montant: UtilsHelper.formatFloatForExport(payment.netInclTaxes),
            Statut: PAYMENT_STATUS_LIST[payment.status],
            'Nom de lot fichier XML': get(payment, 'xmlSEPAFileInfos.name', ''),
            'Date d\'effet du prélèvement': get(payment, 'xmlSEPAFileInfos.createdAt')
              ? CompaniDate(payment.xmlSEPAFileInfos.createdAt).add('P2D').format(DD_MM_YYYY)
              : '',
            Apprenant: payment.courseBill.course.type === SINGLE
              ? UtilsHelper.formatIdentity(payment.courseBill.course.trainees[0].identity, 'FL')
              : '',
          });
        }
        return acc;
      }, [])
    );

  return [Object.keys(rows[0]), ...rows.map(d => Object.values(d))];
};

exports.exportTrainerPaymentHistory = async (startDate, endDate, credentials) => {
  const isVendorUser = [TRAINING_ORGANISATION_MANAGER, VENDOR_ADMIN].includes(get(credentials, 'role.vendor.name'));
  const payments = await TrainerPayment.find({ date: { $lte: endDate, $gte: startDate } })
    .populate({ path: 'trainerBill', select: 'number trainer', populate: { path: 'trainer', select: 'identity' } })
    .populate({ path: 'trainerPaymentsXmlFileInfos', select: 'name createdAt', options: { isVendorUser } })
    .lean();

  if (!payments.length) return [[NO_DATA]];

  const rows = payments.map(payment => ({
    'Identifiant du paiement': payment.number,
    'Date du paiement': CompaniDate(payment.date).format(DD_MM_YYYY),
    'Facture associée': payment.trainerBill.number,
    'Id Intervenant': payment.trainerBill.trainer._id,
    'Nom de l\'intervenant': UtilsHelper.formatIdentity(payment.trainerBill.trainer.identity, 'FL'),
    'Montant du paiement': UtilsHelper.formatFloatForExport(payment.amount),
    'Statut du paiement': PAYMENT_STATUS_LIST[payment.status],
    'Nom de lot fichier XML': get(payment, 'trainerPaymentsXmlFileInfos.name', ''),
    'Date d\'effet du virement': get(payment, 'trainerPaymentsXmlFileInfos.createdAt')
      ? CompaniDate(payment.trainerPaymentsXmlFileInfos.createdAt).format(DD_MM_YYYY)
      : '',
  }));

  return [Object.keys(rows[0]), ...rows.map(d => Object.values(d))];
};

exports.exportSelfPositionningQuestionnaireHistory = async (startDate, endDate, credentials) => {
  const isVendorUser = [TRAINING_ORGANISATION_MANAGER, VENDOR_ADMIN].includes(get(credentials, 'role.vendor.name'));

  const slots = await CourseSlot
    .find({ startDate: { $lte: endDate }, endDate: { $gte: startDate } }, { course: 1 })
    .lean();

  const courses = await Course
    .find(
      { _id: { $in: [...new Set(slots.map(s => s.course))] } },
      { slots: 1, slotsToPlan: 1, type: 1, subProgram: 1, trainees: 1, trainers: 1, misc: 1, tradeName: 1 }
    )
    .populate({ path: 'slotsToPlan' })
    .populate({ path: 'slots', select: 'startDate endDate' })
    .populate({ path: 'subProgram', select: 'program name', populate: [{ path: 'program', select: 'name' }] })
    .populate({ path: 'trainers', select: 'identity' })
    .lean();

  const filteredCourses = courses.filter((course) => {
    if ((course.slotsToPlan || []).length) return false;

    const slotsCount = course.slots.length;
    const lastEndSlot = course.slots[slotsCount - 1].endDate;
    return lastEndSlot && CompaniDate(lastEndSlot).isAfter(startDate) && CompaniDate(lastEndSlot).isBefore(endDate);
  });

  const courseIds = filteredCourses.map(c => c._id);
  const questionnaireHistories = await QuestionnaireHistory
    .find({ course: { $in: courseIds } }, { questionnaire: 1, course: 1, timeline: 1, questionnaireAnswersList: 1 })
    .populate({ path: 'questionnaire', select: 'type' })
    .populate({ path: 'questionnaireAnswersList.card' })
    .setOptions({ isVendorUser })
    .lean();

  const qHistoriesGroupByCourse = groupBy(
    questionnaireHistories.filter(qH => qH.questionnaire.type === SELF_POSITIONNING),
    'course'
  );

  const rows = [];
  for (const course of filteredCourses) {
    const progressByCard = {};
    const selfPositionningHistories = qHistoriesGroupByCourse[course._id];
    if (!selfPositionningHistories) continue;

    const {
      startSelfPositionningHistories,
      endSelfPositionningHistories,
    } = selfPositionningHistories.reduce((acc, h) => {
      if (h.timeline === START_COURSE) acc.startSelfPositionningHistories.push(h);
      if (h.timeline === END_COURSE) acc.endSelfPositionningHistories.push(h);
      return acc;
    }, { startSelfPositionningHistories: [], endSelfPositionningHistories: [] });

    const startSelfPositionningAnswers = startSelfPositionningHistories
      .flatMap(h => h.questionnaireAnswersList.filter(a => a.card.template === SURVEY).map(q => q.answerList)).flat();

    let startAnswersAverage;
    if (startSelfPositionningAnswers.length) {
      startAnswersAverage = NumbersHelper.divide(
        startSelfPositionningAnswers.reduce((acc, val) => NumbersHelper.add(acc, val), 0),
        startSelfPositionningAnswers.length
      );
    }

    const endSelfPositionningAnswers = endSelfPositionningHistories
      .flatMap(h => h.questionnaireAnswersList.filter(a => a.card.template === SURVEY).map(q => q.answerList)).flat();

    let endAnswersAverage;
    if (endSelfPositionningAnswers.length) {
      endAnswersAverage = NumbersHelper.divide(
        endSelfPositionningAnswers.reduce((acc, val) => NumbersHelper.add(acc, val), 0),
        endSelfPositionningAnswers.length
      );
    }

    const formattedStartAnswers = startSelfPositionningHistories
      .flatMap(h => h.questionnaireAnswersList
        .filter(a => a.card.template === SURVEY)
        .map(q => pick(q, ['card', 'answerList']))
      );
    const startAnswersByCard = groupBy(formattedStartAnswers, 'card.question');

    const formattedEndAnswers = endSelfPositionningHistories
      .flatMap(h => h.questionnaireAnswersList
        .filter(a => a.card.template === SURVEY)
        .map(q => pick(q, ['card', 'answerList']))
      );
    const endAnswersByCard = groupBy(formattedEndAnswers, 'card.question');

    for (const cardQuestion of Object.keys(startAnswersByCard)) {
      const startHistories = startAnswersByCard[cardQuestion] || [];
      const startAnswers = startHistories.flatMap(h => h.answerList);

      let startAverage;
      if (startAnswers.length) {
        startAverage = NumbersHelper.divide(
          startAnswers.reduce((acc, val) => NumbersHelper.add(acc, val), 0),
          startAnswers.length
        );
      }

      const endHistories = endAnswersByCard[cardQuestion] || [];
      const endAnswers = endHistories.flatMap(h => h.answerList);

      let endAverage;
      if (endAnswers.length) {
        endAverage = NumbersHelper.divide(
          endAnswers.reduce((acc, val) => NumbersHelper.add(acc, val), 0),
          endAnswers.length
        );
      }

      if (startAverage && endAverage) progressByCard[cardQuestion] = NumbersHelper.subtract(endAverage, startAverage);
    }

    const { maxProgressQuestion, maxProgress, minProgressQuestion, minProgress } = Object.entries(progressByCard)
      .reduce((acc, [question, value]) => ({
        maxProgressQuestion: NumbersHelper.isGreaterThan(value, acc.maxProgress) ? question : acc.maxProgressQuestion,
        maxProgress: NumbersHelper.isGreaterThan(value, acc.maxProgress) ? value : acc.maxProgress,
        minProgressQuestion: NumbersHelper.isLessThan(value, acc.minProgress) ? question : acc.minProgressQuestion,
        minProgress: NumbersHelper.isLessThan(value, acc.minProgress) ? value : acc.minProgress,
      }), { maxProgressQuestion: '', maxProgress: -10, minProgressQuestion: '', minProgress: 10 });

    rows.push({
      'Id formation': course._id,
      'Nom commercial': course.tradeName || '',
      Programme: course.subProgram.program.name || '',
      'Infos complémentaires': course.misc,
      'Sous-programme': course.subProgram.name || '',
      'Prénom Nom intervenant': formatTrainersName(course.trainers),
      'Nombre d\'apprenants inscrits': course.trainees.length,
      'Nombre de réponses au questionnaire de début': startSelfPositionningHistories.length,
      'Moyenne de l’auto-positionnement de début': startAnswersAverage
        ? UtilsHelper.formatFloatForExport(startAnswersAverage)
        : '',
      'Nombre de réponses au questionnaire de fin': endSelfPositionningHistories.length,
      'Moyenne de l’auto-positionnement de fin': endAnswersAverage
        ? UtilsHelper.formatFloatForExport(endAnswersAverage)
        : '',
      'Delta entre la moyenne de début et de fin': endAnswersAverage && startAnswersAverage
        ? UtilsHelper.formatFloatForExport(NumbersHelper.subtract(endAnswersAverage, startAnswersAverage))
        : '',
      'Question ayant la plus grande progression': maxProgressQuestion,
      'Progression maximale associée': maxProgressQuestion && UtilsHelper.formatFloatForExport(maxProgress),
      'Question ayant la plus faible progression': minProgressQuestion,
      'Progression minimale associée': minProgressQuestion && UtilsHelper.formatFloatForExport(minProgress),
    });
  }

  return rows.length
    ? [Object.keys(rows[0]), ...rows.map(d => Object.values(d))]
    : [['Aucune donnée sur la période sélectionnée']];
};
