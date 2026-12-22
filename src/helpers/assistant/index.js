const Boom = require('@hapi/boom');
const get = require('lodash/get');
const { CompaniDate } = require('../dates/companiDates');
const { DD_MM_YYYY } = require('../constants');
const AssistantQuery = require('../../models/AssistantQuery');
const llm = require('./llm');
const { askWithAgent } = require('./agent');
const Connection = require('./connection');
const { EncryptionKeyError } = require('./decryption');
const Parameters = require('./parameters');
const Pipeline = require('./pipeline');
const RunningTasks = require('./runningTasks');

const { MAX_ROWS } = Pipeline;

const answer = async (question) => {
  const response = await askWithAgent({ question, deps: { llm, db: await Connection.getAssistantDb() } });

  if (!response.ok) throw Boom.badRequest(response.error);

  const { spec, result } = response;
  const parameterCandidates = Parameters.detect(spec.pipeline);

  return { spec, result, parameterCandidates };
};

exports.ask = (question, credentials) => RunningTasks.start(credentials, () => answer(question));

exports.getAnswer = (taskId, credentials) => RunningTasks.get(taskId, credentials);

exports.saveQuery = async (payload, params, credentials) => {
  const { title, question, collection, pipeline, scope } = payload;

  await AssistantQuery.create({
    title,
    question,
    startCollection: collection,
    pipeline: JSON.stringify(pipeline),
    scope,
    params,
    createdBy: credentials._id,
  });
};

const scopeOf = ({ query, pipeline }) => {
  if (!query.params.length) return query.scope || '';

  return query.params
    .map(({ label, kind, paths }) => {
      const value = get(pipeline, paths[0]);

      return `${label} : ${kind === 'date' ? CompaniDate(value).format(DD_MM_YYYY) : value}`;
    })
    .join(' · ');
};

exports.listQueries = async () => {
  const queries = await AssistantQuery
    .find({}, {
      title: 1,
      question: 1,
      startCollection: 1,
      pipeline: 1,
      scope: 1,
      params: 1,
      createdBy: 1,
      runsCount: 1,
      lastRunAt: 1,
      createdAt: 1,
    })
    .populate({ path: 'createdBy', select: 'identity.firstname identity.lastname' })
    .sort({ createdAt: -1 })
    .lean();

  return queries.map(({ pipeline, params = [], ...query }) => ({
    ...query,
    params: Parameters.withDefaults(params, JSON.parse(pipeline)),
  }));
};

exports.runQuery = async ({ query, pipeline }) => {
  let execution;
  try {
    const db = await Connection.getAssistantDb();
    execution = await Pipeline.runPipeline(db, query.startCollection, pipeline, Pipeline.idsIn(query.question));
  } catch (e) {
    if (Pipeline.isPipelineError(e) || e instanceof EncryptionKeyError) throw Boom.badRequest(e.message);

    throw e;
  }

  await AssistantQuery.updateOne(
    { _id: query._id },
    { $inc: { runsCount: 1 }, $set: { lastRunAt: CompaniDate().toISO() } }
  );

  return {
    spec: {
      operation: 'pipeline',
      collection: query.startCollection,
      pipeline,
      ...execution.truncated && { limit: MAX_ROWS },
    },
    result: { documents: execution.documents, scope: scopeOf({ query, pipeline }) },
  };
};

exports.removeQuery = async queryId => AssistantQuery.deleteOne({ _id: queryId });
