const mongoose = require('mongoose');
const { formatQuery, queryMiddlewareList } = require('./preHooks/validate');

const AssistantQuerySchema = mongoose.Schema({
  title: { type: String, required: true },
  question: { type: String, required: true },
  startCollection: { type: String, required: true },
  pipeline: { type: String, required: true },
  scope: { type: String },
  params: {
    type: [{
      label: { type: String, required: true },
      kind: { type: String, enum: ['month', 'date', 'text'], required: true },
      paths: { type: [[String]], required: true },
    }],
    default: [],
    _id: false,
  },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
  runsCount: { type: Number, default: 0 },
  lastRunAt: { type: Date },
}, { timestamps: true });

queryMiddlewareList.map(middleware => AssistantQuerySchema.pre(middleware, formatQuery));

module.exports = mongoose.model('AssistantQuery', AssistantQuerySchema);
