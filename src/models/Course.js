const mongoose = require('mongoose');
const mongooseLeanVirtuals = require('mongoose-lean-virtuals');
const has = require('lodash/has');
const uniqBy = require('lodash/uniqBy');
const {
  INTRA,
  INTER_B2B,
  INTER_B2C,
  INTRA_HOLDING,
  STRICTLY_E_LEARNING,
  BLENDED,
  GLOBAL,
  MONTHLY,
  SINGLE,
  TRAINER_ROLES,
} = require('../helpers/constants');
const { formatQuery, queryMiddlewareList } = require('./preHooks/validate');

const COURSE_TYPES = [INTRA, INTER_B2B, INTER_B2C, INTRA_HOLDING, SINGLE];
const COURSE_FORMATS = [STRICTLY_E_LEARNING, BLENDED];
const CERTIFICATE_GENERATION_MODE = [GLOBAL, MONTHLY];

const CourseSchema = mongoose.Schema({
  misc: { type: String },
  subProgram: { type: mongoose.Schema.Types.ObjectId, ref: 'SubProgram', required: true },
  studyTrack: { type: mongoose.Schema.Types.ObjectId, ref: 'StudyTrack' },
  companies: {
    type: [mongoose.Schema.Types.ObjectId],
    default() { return (this.type === INTER_B2C ? undefined : []); },
    ref: 'Company',
    validate(v) { return ([INTRA, SINGLE].includes(this.type) ? Array.isArray(v) && !!v.length : true); },
  },
  holding: {
    type: mongoose.Schema.Types.ObjectId,
    required() { return this.type === INTRA_HOLDING; },
    ref: 'Holding',
  },
  type: { type: String, required: true, enum: COURSE_TYPES },
  format: { type: String, enum: COURSE_FORMATS, default: BLENDED },
  trainers: { type: [mongoose.Schema.Types.ObjectId], ref: 'User' },
  rolesPerTrainer: {
    type: [{
      trainer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
      roles: { type: [{ type: String, enum: TRAINER_ROLES }], required: true },
    }],
    _id: false,
    default: undefined,
  },
  trainees: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  contact: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  accessRules: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Company' }],
  operationsRepresentative: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required() { return this.format === BLENDED; },
  },
  companyRepresentative: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  estimatedStartDate: { type: Date },
  archivedAt: { type: Date },
  isAbandoned: { type: Boolean },
  maxTrainees: {
    type: Number,
    required() { return [INTRA, INTRA_HOLDING, SINGLE].includes(this.type); },
    default() { return this.type === SINGLE ? 1 : undefined; },
  },
  expectedBillsCount: { type: Number, default() { return [INTRA, SINGLE].includes(this.type) ? 0 : undefined; } },
  hasCertifyingTest: { type: Boolean, default() { return this.format === BLENDED ? false : undefined; } },
  certifiedTrainees: {
    type: [mongoose.Schema.Types.ObjectId],
    ref: 'User',
    default: undefined,
  },
  salesRepresentative: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  tutors: { type: [mongoose.Schema.Types.ObjectId], ref: 'User', default: undefined },
  certificateGenerationMode: {
    type: String,
    required() { return this.format === BLENDED ? true : undefined; },
    enum: CERTIFICATE_GENERATION_MODE,
  },
  prices: {
    type: [mongoose.Schema({
      trainerFees: { type: Number },
      global: { type: Number, required() { return !!this.trainerFees; } },
      company: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Company',
        required() { return !!this.trainerFees || !!this.global; },
      },
    }
    )],
    default: undefined,
    _id: false,
    id: false,
  },
  interruptions: {
    type: [{ startDate: { type: Date }, endDate: { type: Date }, updatedAt: { type: Date } }],
    id: false,
    default: undefined,
  },
  folderId: {
    type: String,
    validate: {
      validator(value) {
        if (value != null) return this.type === SINGLE;
        return true;
      },
      message: 'folderId is only allowed when type is SINGLE',
    },
  },
  gSheetId: {
    type: String,
    validate: {
      validator(value) {
        if (value != null) return this.type === SINGLE;
        return true;
      },
      message: 'gSheetId is only allowed when type is SINGLE',
    },
  },
  tradeName: { type: String, required: true },
  billingPurchaseList: {
    type: [mongoose.Schema({
      billingItem: { type: mongoose.Schema.Types.ObjectId, ref: 'CourseBillingItem', required: true },
      price: { type: Number, required: true },
      count: { type: Number, required: true },
      description: { type: String },
      // only set for entries created from a TrainerMission, to identify which one to remove on cancellation
      trainer: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    })],
    default: undefined,
  },
}, { timestamps: true });

CourseSchema.virtual('slots', {
  ref: 'CourseSlot',
  localField: '_id',
  foreignField: 'course',
  options: { match: { startDate: { $exists: true } }, sort: { startDate: 1 } },
});

CourseSchema.virtual('slotsToPlan', {
  ref: 'CourseSlot',
  localField: '_id',
  foreignField: 'course',
  options: { match: { startDate: { $exists: false } } },
});

CourseSchema.virtual('bills', {
  ref: 'CourseBill',
  localField: '_id',
  foreignField: 'course',
  options: { sort: { createdAt: -1 } },
});

CourseSchema.virtual('trainerMissions', {
  ref: 'TrainerMission',
  localField: '_id',
  foreignField: 'courses',
  options: { match: { cancelledAt: { $exists: false } } },
});

CourseSchema.virtual('attendanceSheets', {
  ref: 'AttendanceSheet',
  localField: '_id',
  foreignField: 'course',
  options: { sort: { createdAt: 1 } },
});

CourseSchema.virtual('questionnaires', {
  ref: 'QuestionnaireHistory',
  localField: '_id',
  foreignField: 'course',
  options: { bypassValidateQuery: true },
});

function populateQuestionnaires(doc) {
  if (!doc || !doc.questionnaires) return;

  // eslint-disable-next-line no-param-reassign
  doc.questionnaires = uniqBy(
    doc.questionnaires, q => (
      has(q.questionnaire, '_id') ? q.questionnaire._id.toHexString() : q.questionnaire.toHexString()
    )
  )
    .map(q => q.questionnaire);
}

queryMiddlewareList.map(middleware => CourseSchema.pre(middleware, formatQuery));

CourseSchema.post('findOne', populateQuestionnaires);

CourseSchema.plugin(mongooseLeanVirtuals);

module.exports = mongoose.model('Course', CourseSchema);
module.exports.COURSE_TYPES = COURSE_TYPES;
module.exports.COURSE_FORMATS = COURSE_FORMATS;
module.exports.CERTIFICATE_GENERATION_MODE = CERTIFICATE_GENERATION_MODE;
