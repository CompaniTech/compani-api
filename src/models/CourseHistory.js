const mongoose = require('mongoose');
const {
  SLOT_CREATION,
  SLOT_DELETION,
  SLOT_EDITION,
  TRAINEE_ADDITION,
  TRAINEE_DELETION,
  ESTIMATED_START_DATE_EDITION,
  COMPANY_ADDITION,
  COMPANY_DELETION,
  TRAINER_ADDITION,
  TRAINER_DELETION,
  TRAINER_ROLE_UPDATE,
  COURSE_INTERRUPTION,
  COURSE_RESTART,
  COURSE_INTERRUPTION_ADDITION,
  COURSE_INTERRUPTION_EDITION,
  COURSE_INTERRUPTION_DELETION,
  SLOT_RESTRICTION,
  STUDY_TRACK_EDITION,
  TRAINER_ROLES,
} = require('../helpers/constants');
const { formatQuery, queryMiddlewareList } = require('./preHooks/validate');
const addressSchemaDefinition = require('./schemaDefinitions/address');

const ACTION_TYPES = [
  SLOT_CREATION,
  SLOT_DELETION,
  SLOT_EDITION,
  TRAINEE_ADDITION,
  TRAINEE_DELETION,
  ESTIMATED_START_DATE_EDITION,
  COMPANY_ADDITION,
  COMPANY_DELETION,
  TRAINER_ADDITION,
  TRAINER_DELETION,
  TRAINER_ROLE_UPDATE,
  COURSE_INTERRUPTION,
  COURSE_RESTART,
  COURSE_INTERRUPTION_ADDITION,
  COURSE_INTERRUPTION_EDITION,
  COURSE_INTERRUPTION_DELETION,
  SLOT_RESTRICTION,
  STUDY_TRACK_EDITION,
];

const CourseHistorySchema = mongoose.Schema({
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
  action: { type: String, required: true, enum: ACTION_TYPES, immutable: true },
  course: { type: mongoose.Schema.Types.ObjectId, ref: 'Course', required: true, immutable: true },
  slot: {
    startDate: {
      type: Date,
      required() { return [SLOT_CREATION, SLOT_DELETION, SLOT_RESTRICTION].includes(this.action); },
    },
    endDate: {
      type: Date,
      required() { return [SLOT_CREATION, SLOT_DELETION, SLOT_RESTRICTION].includes(this.action); },
    },
    address: { type: mongoose.Schema(addressSchemaDefinition, { _id: false }) },
    meetingLink: { type: String },
  },
  update: {
    startDate: {
      type: mongoose.Schema({ from: { type: Date }, to: { type: Date } }),
      required() { return this.action === SLOT_EDITION && !this.update.startHour; },
    },
    startHour: {
      type: mongoose.Schema({ from: { type: Date }, to: { type: Date } }),
      required() { return this.action === SLOT_EDITION && !this.update.startDate; },
    },
    endHour: {
      type: mongoose.Schema({ from: { type: Date }, to: { type: Date } }),
      required() { return this.action === SLOT_EDITION && this.update.startHour; },
    },
    estimatedStartDate: {
      type: mongoose.Schema({ from: { type: Date }, to: { type: Date } }),
      required() { return this.action === ESTIMATED_START_DATE_EDITION; },
    },
    interruptionDates: {
      type: mongoose.Schema({
        from: { startDate: { type: Date }, endDate: { type: Date } },
        to: { startDate: { type: Date }, endDate: { type: Date } },
      }, { _id: false }),
      required() { return [COURSE_INTERRUPTION_ADDITION, COURSE_INTERRUPTION_EDITION].includes(this.action); },
    },
  },
  trainee: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required() { return [TRAINEE_ADDITION, TRAINEE_DELETION].includes(this.action); },
  },
  company: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Company',
    required() { return [COMPANY_ADDITION, COMPANY_DELETION, TRAINEE_ADDITION].includes(this.action); },
  },
  trainer: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required() { return [TRAINER_ADDITION, TRAINER_DELETION, TRAINER_ROLE_UPDATE].includes(this.action); },
  },
  roles: {
    type: mongoose.Schema({
      from: { type: [{ type: String, enum: TRAINER_ROLES }] },
      to: { type: [{ type: String, enum: TRAINER_ROLES }] },
    }, { _id: false }),
    required() { return this.action === TRAINER_ROLE_UPDATE; },
  },
  interruptionDate: {
    type: Date,
    required() { return [COURSE_INTERRUPTION, COURSE_RESTART].includes(this.action); },
    immutable: true,
  },
  interruption: {
    type: mongoose.Schema({ startDate: { type: Date }, endDate: { type: Date } }, { _id: false }),
    required() { return this.action === COURSE_INTERRUPTION_DELETION; },
  },
}, { timestamps: true });

queryMiddlewareList.map(middleware => CourseHistorySchema.pre(middleware, formatQuery));

module.exports = mongoose.model('CourseHistory', CourseHistorySchema);
