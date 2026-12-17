const get = require('lodash/get');
const omit = require('lodash/omit');
const has = require('lodash/has');
const set = require('lodash/set');
const isEmpty = require('lodash/isEmpty');
const flat = require('flat');
const { ObjectId } = require('mongodb');
const { isObjectIdOrHexString } = require('mongoose');
const Intl = require('intl');
const crypto = require('crypto');
const { diacriticsMap } = require('../data/diacritics');
const { CIVILITY_LIST, SHORT_DURATION_H_MM, HHhMM, SECOND, MONTH_YEAR } = require('./constants');
const DatesHelper = require('./dates');
const { CompaniDate } = require('./dates/companiDates');
const { CompaniDuration } = require('./dates/companiDurations');
const NumbersHelper = require('./numbers');

exports.getLastVersion = (versions, dateKey) => {
  if (versions.length === 0) return null;
  if (versions.length === 1) return versions[0];

  return [...versions].sort(DatesHelper.descendingSort(dateKey))[0];
};

exports.getFirstVersion = (versions, dateKey) => {
  if (versions.length === 0) return null;
  if (versions.length === 1) return versions[0];

  return [...versions].sort(DatesHelper.ascendingSort(dateKey))[0];
};

exports.mergeLastVersionWithBaseObject = (baseObj, dateKey) => {
  const lastVersion = exports.getLastVersion(baseObj.versions, dateKey);
  if (!lastVersion) throw new Error('Unable to find last version from base object !');

  return { ...lastVersion, ...omit(baseObj, ['versions', 'createdAt']) };
};

const defaultFilterMethod = date => ver => DatesHelper.isSameOrBefore(ver.startDate, date, 'd') &&
  (!ver.endDate || DatesHelper.isSameOrAfter(ver.endDate, date, 'd'));

// `obj.versions` should be sort in descending order
exports.getMatchingVersion = (date, obj, dateKey, filterMethod = defaultFilterMethod) => {
  if (obj.versions.length === 0) return null;

  const matchingVersion = [...obj.versions]
    .filter(filterMethod(date))
    .sort(DatesHelper.descendingSort(dateKey))[0];
  if (!matchingVersion) return null;

  return {
    ...omit(obj, 'versions'),
    ...omit(matchingVersion, ['_id', 'createdAt']),
    versionId: matchingVersion._id,
  };
};

exports.getMatchingObject = (date, list, dateKey) => {
  if (list.length === 0) return null;

  const filteredAndSortedList = list
    .filter(h => DatesHelper.isSameOrBefore(h.startDate, date, 'd') &&
      (!h.endDate || DatesHelper.isSameOrAfter(h.endDate, date, 'd')))
    .sort(DatesHelper.descendingSort(dateKey));
  if (!filteredAndSortedList.length) return null;

  return filteredAndSortedList[0];
};

exports.getFixedNumber = (number, toFixedNb = 2) =>
  (Math.round(number * (10 ** toFixedNb)) / (10 ** toFixedNb)).toFixed(toFixedNb);

exports.removeSpaces = str => (str ? str.split(' ').join('') : '');

const roundFrenchPrice = (number) => {
  const nf = new Intl.NumberFormat(
    'fr-FR',
    { minimumFractionDigits: 2, style: 'currency', currency: 'EUR', currencyDisplay: 'symbol' }
  );

  const roundedNumber = NumbersHelper.toFixedToFloat(number);
  return nf.format(roundedNumber);
};

exports.formatPrice = val => (val ? roundFrenchPrice(val) : roundFrenchPrice(0));

exports.roundFrenchNumber = (number, digits) => {
  const nf = new Intl.NumberFormat(
    'fr-FR',
    { minimumFractionDigits: digits, style: 'decimal', maximumFractionDigits: digits }
  );

  const roundedNumber = NumbersHelper.toFixedToFloat(number, digits);
  return nf.format(roundedNumber);
};

exports.formatHour = val => (val ? `${exports.roundFrenchNumber(val, 2)}h` : `${exports.roundFrenchNumber(0, 2)}h`);

const roundFrenchPercentage = (number) => {
  const nf = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, style: 'percent' });

  const roundedNumber = NumbersHelper.toFixedToFloat(number, 4);
  return nf.format(roundedNumber);
};

exports.formatPercentage = val => (val ? roundFrenchPercentage(val) : roundFrenchPercentage(0));

exports.getFullTitleFromIdentity = (identity) => {
  if (!identity) return '';

  const lastname = identity.lastname || '';
  let fullTitle = [
    CIVILITY_LIST[identity.title] || '',
    identity.firstname || '',
    lastname.toUpperCase(),
  ];

  fullTitle = fullTitle.filter(value => !isEmpty(value));

  return fullTitle.join(' ');
};

exports.formatFloatForExport = (number, decimals = 2) => {
  if (number == null || Number.isNaN(number) || number === '') return '';
  return parseFloat(number).toFixed(decimals).replace('.', ',');
};

exports.formatArrayOrStringQueryParam = (param, keyName) =>
  (Array.isArray(param) ? param.map(id => ({ [keyName]: id })) : [{ [keyName]: param }]);

exports.formatQueryWithArchive = (query) => {
  const formattedQuery = omit(query, ['isArchived']);

  if (has(query, 'isArchived')) set(formattedQuery, 'archivedAt', { $exists: !!query.isArchived });

  return formattedQuery;
};

exports.capitalize = (s) => {
  if (typeof s !== 'string') return '';
  return s.charAt(0).toUpperCase() + s.slice(1);
};

exports.uncapitalize = (s) => {
  if (typeof s !== 'string') return '';
  return s.charAt(0).toLowerCase() + s.slice(1);
};

exports.formatIdentity = (identity, format) => {
  if (!identity) return '';
  const formatLower = format.toLowerCase();
  const values = [];

  for (let i = 0; i < format.length; i++) {
    let value;
    if (formatLower[i] === 'f') value = (identity.firstname || '').trim();
    else if (formatLower[i] === 'l') value = (identity.lastname || '').trim().toUpperCase();
    else if (formatLower[i] === 't') value = (CIVILITY_LIST[identity.title] || '').trim();

    if (!value) continue;

    if (formatLower[i] === format[i]) value = `${value.charAt(0).toUpperCase()}.`;
    values.push(value);
  }

  return values.join(' ');
};

exports.formatSingleCourseBillDescription = (maturityDate, trainees, trainers = []) => {
  const traineeName = trainees.length ? exports.formatIdentity(get(trainees[0], 'identity'), 'FL') : '';
  const trainersName = trainers.map(trainer => exports.formatIdentity(get(trainer, 'identity'), 'FL')).join(', ');

  return 'Facture liée à des frais pédagogiques \r\n'
    + 'Contrat de professionnalisation \r\n'
    + `ACCOMPAGNEMENT ${maturityDate.format(MONTH_YEAR)} \r\n`
    + `Nom de l'apprenant·e: ${traineeName} \r\n`
    + `Nom du / des intervenants: ${trainersName}`;
};
exports.flatQuery = (payload) => {
  const flattenPayload = flat(JSON.parse(JSON.stringify(payload)), { safe: true });

  const flattenPayloadWithObjectIds = {};
  for (const [key, value] of Object.entries(flattenPayload)) {
    flattenPayloadWithObjectIds[key] = isObjectIdOrHexString(value) ? new ObjectId(`${value}`) : value;
  }
  return flattenPayloadWithObjectIds;
};
exports.formatIdsArray = ids => (Array.isArray(ids) ? ids : [ids]);

exports.areObjectIdsEquals = (id1, id2) => !!id1 && !!id2 &&
  new ObjectId(`${id1}`).toHexString() === new ObjectId(`${id2}`).toHexString();

exports.doesArrayIncludeId = (array, id) => !!array && array.some(item => exports.areObjectIdsEquals(item, id));

exports.isStringedObjectId = value => typeof value === 'string' && !!value.match(/^[0-9a-fA-F]{24}$/);

exports.maskBankInfo = (value) => {
  if (!value) return undefined;
  if (value.length <= 4) return '*'.repeat(value.length);

  return `${value.slice(0, 2)}${'*'.repeat(value.length - 4)}${value.slice(-2)}`;
};

exports.formatPhone = contact => (contact.phone
  ? `${contact.countryCode} ${contact.phone.substring(1)
    .replace(/^(\d{1})(\d{2})(\d{2})(\d{2})(\d{2})$/, '$1 $2 $3 $4 $5')}`
  : '');

exports.computeHoursWithDiff = (pay, key) => {
  const hours = pay[key] || 0;
  const diff = pay.diff && pay.diff[key] ? pay.diff[key] : 0;

  return hours + diff;
};

// Returns a string
exports.getExclTaxes = (inclTaxes, vat) => {
  if (!vat) return NumbersHelper.toString(inclTaxes);

  const decimalVat = NumbersHelper.add(1, NumbersHelper.divide(vat, 100));

  return NumbersHelper.divide(inclTaxes, decimalVat);
};

exports.sumReduce = (array, key) => array.reduce((sum, b) => NumbersHelper.add(sum, (b[key] || 0)), 0);

exports.computeExclTaxesWithDiscount = (inclTaxes, discount, vat) => {
  if (!discount) return exports.getExclTaxes(inclTaxes, vat);

  const inclTaxesWithDiscount = NumbersHelper.subtract(inclTaxes, discount);

  return exports.getExclTaxes(inclTaxesWithDiscount, vat);
};

exports.getSlotDurationMultiplier = (slot, step = slot.step) => {
  if (!get(step, 'durationCountedPerTrainer')) return 1;

  return get(slot, 'trainers.length') || 1;
};

exports.getMultipliedSlotDuration = (tp, unit, step = tp.step) => {
  const diff = CompaniDuration(CompaniDate(tp.endDate).diff(tp.startDate, unit)).asSeconds();

  return { seconds: diff * exports.getSlotDurationMultiplier(tp, step) };
};

exports.getTotalDuration = (timePeriods, isResFormatted = true) => {
  const totalDuration = timePeriods.reduce(
    (acc, tp) => acc.add(exports.getMultipliedSlotDuration(tp, 'minutes')),
    CompaniDuration()
  );

  return isResFormatted ? totalDuration.format(SHORT_DURATION_H_MM) : totalDuration;
};

exports.getTotalDurationForExport = (timePeriods) => {
  const totalDuration = timePeriods.reduce(
    (acc, tp) => acc.add(exports.getMultipliedSlotDuration(tp, 'minutes')),
    CompaniDuration()
  );

  return exports.formatFloatForExport(totalDuration.asHours());
};

exports.getISOTotalDuration = timePeriods => timePeriods
  .reduce((acc, tp) => acc.add(exports.getMultipliedSlotDuration(tp, SECOND)), CompaniDuration())
  .toISO();

exports.getDuration = (startDate, endDate) =>
  CompaniDuration(CompaniDate(endDate).diff(startDate, 'minutes')).format(SHORT_DURATION_H_MM);

exports.getDurationForExport = (slot) => {
  const hours = CompaniDuration(CompaniDate(slot.endDate).diff(slot.startDate, 'minutes')).asHours()
    * exports.getSlotDurationMultiplier(slot);

  return exports.formatFloatForExport(hours);
};

exports.getKeysOf2DepthObject = object => Object.entries(object).reduce((acc, [key, value]) => {
  const isPlainNestedObject = typeof value === 'object' && !isObjectIdOrHexString(value) && Object.keys(value).length &&
    !Array.isArray(value);
  if (isPlainNestedObject) return [...acc, ...Object.keys(value).map(k => `${key}.${k}`)];

  return [...acc, key];
}, []);

exports.formatIntervalHourly = slot => `${CompaniDate(slot.startDate).format(HHhMM)} - `
  + `${CompaniDate(slot.endDate).format(HHhMM)}`;

exports.sortStrings = (a, b) => a.toLowerCase().localeCompare(b.toLowerCase());

exports.formatSiret = siret => (
  siret
    ? `${siret.slice(0, 3)} ${siret.slice(3, 6)} ${siret.slice(6, 9)} ${siret.slice(9, 14)}`
    : ''
);

exports.formatQuantity = (label, quantity, pluralMark = 's', displayQuantity = true) => {
  let itemLabel = label;
  if (quantity > 1) itemLabel = label.split(' ').map(word => `${word}${pluralMark}`).join(' ');

  return displayQuantity ? `${quantity} ${itemLabel}` : itemLabel;
};

exports.hasUserAccessToCompany = (credentials, company) => {
  const credentialsCompany = get(credentials, 'company._id');
  if (credentialsCompany && exports.areObjectIdsEquals(credentialsCompany, company)) return true;

  const holdingCompanies = get(credentials, 'holding.companies') || [];

  return exports.doesArrayIncludeId(holdingCompanies, company);
};

exports.formatName = list => list.map(item => item.name).join(', ');

exports.generateVerificationCode = () => String(crypto.randomInt(1000, 10000));

exports.formatRumNumber = (companyPrefixNumber, prefix, seq) => {
  const len = 20;
  const random = crypto.randomBytes(Math.ceil(len / 2)).toString('hex').slice(0, len).toUpperCase();

  return `R-${companyPrefixNumber}${prefix}${seq.toString().padStart(5, '0')}${random}`;
};

exports.removeDiacritics = str => str.replace(/[^\u0020-\u007E]/g, a => diacriticsMap[a] || a);

const splitCsvLine = (line, delimiter) => {
  const values = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else inQuotes = !inQuotes;
    } else if (char === delimiter && !inQuotes) {
      values.push(current.trim());
      current = '';
    } else current += char;
  }
  values.push(current.trim());

  return values;
};

exports.parseCsv = file => new Promise((resolve, reject) => {
  let leftover = '';
  let headers = [];
  let delimiter = ',';
  const csvData = [];

  const parseLine = (l) => {
    const line = l.replace(/\r$/, '').trim();
    if (!line) return;

    if (!headers.length) {
      delimiter = line.includes(';') ? ';' : ',';
      headers = splitCsvLine(line, delimiter).map(v => exports.uncapitalize(v));
    } else {
      const values = splitCsvLine(line, delimiter).map(v => (/^-?\d+,\d+$/.test(v) ? v.replace(',', '.') : v));
      const obj = {};
      headers.forEach((header, i) => {
        obj[header] = values[i] || '';
      });
      csvData.push(obj);
    }
  };

  file.on('data', (chunk) => {
    const lines = (leftover + chunk.toString('utf8')).split('\n');
    leftover = lines.pop();

    lines.forEach(parseLine);
  });

  file.on('end', () => {
    if (leftover) parseLine(leftover);
    resolve(csvData);
  });

  file.on('error', err => reject(err));
});

exports.escapeRegex = string => string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

exports.formatDownloadName = name => name.replaceAll(/ - | |'/g, '_');

const ILLEGAL_REGEX = /[/?<>\\:*|"]/g;
// eslint-disable-next-line no-control-regex
const CONTROL_REGEX = /[\x00-\x1f\x80-\x9f]/g;
const WINDOWS_RESERVED_REGEX = /^(con|prn|aux|nul|com[0-9]|lpt[0-9])(\..*)?$/i;
const RESERVED_REGEX = /[. ]+$/;

exports.sanitizeFileName = (name) => {
  if (typeof name !== 'string') {
    throw new Error('Input must be string');
  }
  const replacement = '_';
  const sanitized = name
    .replace(ILLEGAL_REGEX, replacement)
    .replace(CONTROL_REGEX, replacement)
    .replace(RESERVED_REGEX, replacement)
    .replace(WINDOWS_RESERVED_REGEX, replacement);
  return sanitized;
};

exports.isCourseInterrupted = (interruptions = []) => {
  const now = CompaniDate();

  return interruptions
    .some(d => CompaniDate(d.startDate).isBefore(now) && (!d.endDate || CompaniDate(d.endDate).isAfter(now)));
};

exports.getEnvObjectIds = key => (process.env[key] || '').split(',').filter(Boolean).map(id => new ObjectId(id));

exports.getVAESupportConfigs = subProgramId => (process.env.VAE_SUPPORT_CONFIGS || '')
  .split(',')
  .filter(Boolean)
  .map((entry) => {
    const [subProgram, offsetMonths, vaeDurationHours] = entry.split(':');
    return {
      subProgramId: new ObjectId(subProgram),
      offsetMonths: Number(offsetMonths),
      vaeDurationMinutes: Number(vaeDurationHours) * 60,
    };
  })
  .find(config => exports.areObjectIdsEquals(subProgramId, config.subProgramId));
