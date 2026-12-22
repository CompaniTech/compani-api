const sinon = require('sinon');
const { expect } = require('expect');
const { ObjectId } = require('mongodb');
const Boom = require('@hapi/boom');
const SinonMongoose = require('../../sinonMongoose');
const AssistantQuery = require('../../../../src/models/AssistantQuery');
const Connection = require('../../../../src/helpers/assistant/connection');
const Pipeline = require('../../../../src/helpers/assistant/pipeline');
const { ToolInputError } = require('../../../../src/helpers/assistant/tools');
const AssistantHelper = require('../../../../src/helpers/assistant');

describe('saveQuery', () => {
  let create;
  const credentials = { _id: new ObjectId() };

  beforeEach(() => {
    create = sinon.stub(AssistantQuery, 'create');
  });
  afterEach(() => {
    create.restore();
  });

  it('should save the query with the pipeline as a json text and the chosen params, for the logged user', async () => {
    const pipeline = [
      { $match: { type: 'single', createdAt: { $gte: { $date: '2026-01-01T00:00:00Z' } } } },
      { $count: 'n' },
    ];
    const payload = {
      title: 'Formations individuelles',
      question: 'combien de formations individuelles ?',
      collection: 'courses',
      pipeline,
      scope: 'Toutes les formations.',
    };
    const chosenParams = [{ label: 'Début', kind: 'date', paths: [['0', '$match', 'createdAt', '$gte', '$date']] }];

    await AssistantHelper.saveQuery(payload, chosenParams, credentials);

    sinon.assert.calledOnceWithExactly(
      create,
      {
        title: 'Formations individuelles',
        question: 'combien de formations individuelles ?',
        startCollection: 'courses',
        pipeline: JSON.stringify(pipeline),
        scope: 'Toutes les formations.',
        params: chosenParams,
        createdBy: credentials._id,
      });
  });
});

describe('list', () => {
  let find;

  beforeEach(() => {
    find = sinon.stub(AssistantQuery, 'find');
  });
  afterEach(() => {
    find.restore();
  });
  it('should return all the queries, with the parameters and their saved value but without the pipeline', async () => {
    const chosenParams = [{ label: 'Début', kind: 'date', paths: [['0', '$match', 'createdAt', '$gte', '$date']] }];
    const queryId = new ObjectId();
    const pipeline = [
      { $match: { type: 'single', createdAt: { $gte: { $date: '2026-01-01T00:00:00Z' } } } },
      { $count: 'n' },
    ];

    find.returns(SinonMongoose.stubChainedQueries(
      [{ _id: queryId, title: 'Titre', pipeline: JSON.stringify(pipeline), params: chosenParams }],
      ['populate', 'sort', 'lean']
    ));

    const result = await AssistantHelper.listQueries();

    expect(result).toEqual([{
      _id: queryId,
      title: 'Titre',
      params: [{ label: 'Début', kind: 'date', defaultValue: '2026-01-01T00:00:00Z' }],
    }]);

    SinonMongoose.calledOnceWithExactly(
      find,
      [
        {
          query: 'find',
          args: [
            {},
            {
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
            },
          ],
        },
        { query: 'populate', args: [{ path: 'createdBy', select: 'identity.firstname identity.lastname' }] },
        { query: 'sort', args: [{ createdAt: -1 }] },
        { query: 'lean' },
      ]
    );
  });
});

describe('run', () => {
  let updateOne;
  let getAssistantDb;
  let runPipeline;
  beforeEach(() => {
    updateOne = sinon.stub(AssistantQuery, 'updateOne');
    getAssistantDb = sinon.stub(Connection, 'getAssistantDb').resolves('db');
    runPipeline = sinon.stub(Pipeline, 'runPipeline');
  });
  afterEach(() => {
    updateOne.restore();
    getAssistantDb.restore();
    runPipeline.restore();
  });

  it('should run the pipeline without the model, count the run and return the saved scope if there is no parameter',
    async () => {
      const query = {
        _id: new ObjectId(),
        question: 'combien ?',
        startCollection: 'courses',
        scope: 'Toutes les formations.',
        params: [],
      };
      const pipeline = [
        { $match: { type: 'single', createdAt: { $gte: { $date: '2026-01-01T00:00:00Z' } } } },
        { $count: 'n' },
      ];
      runPipeline.resolves({ documents: [{ n: 4 }], truncated: false });

      const result = await AssistantHelper.runQuery({ query, pipeline });

      expect(result).toEqual({
        spec: { operation: 'pipeline', collection: 'courses', pipeline },
        result: { documents: [{ n: 4 }], scope: 'Toutes les formations.' },
      });
      sinon.assert.calledOnceWithExactly(runPipeline, 'db', 'courses', pipeline, new Set());
      sinon.assert.calledOnceWithExactly(
        updateOne,
        { _id: query._id },
        { $inc: { runsCount: 1 }, $set: { lastRunAt: sinon.match.string } }
      );
    });

  it('should describe the scope with the values of the parameters and say when the result is truncated', async () => {
    const query = {
      _id: new ObjectId(),
      question: 'combien ?',
      startCollection: 'courses',
      scope: 'Toutes les formations.',
      params: [],
    };
    const chosenParams = [{ label: 'Début', kind: 'date', paths: [['0', '$match', 'createdAt', '$gte', '$date']] }];

    runPipeline.resolves({ documents: [], truncated: true });

    const result = await AssistantHelper.runQuery({
      query: { ...query, params: chosenParams },
      pipeline: [
        { $match: { type: 'single', createdAt: { $gte: { $date: '2026-03-15T00:00:00Z' } } } },
        { $count: 'n' },
      ],
    });

    expect(result.result.scope).toBe('Début : 15/03/2026');
    expect(result.spec.limit).toBe(Pipeline.MAX_ROWS);
  });

  it('should return a 400 with the reason if the pipeline can not be run any more, and not count the run', async () => {
    const query = {
      _id: new ObjectId(),
      question: 'combien ?',
      startCollection: 'courses',
      scope: 'Toutes les formations.',
      params: [],
    };
    const pipeline = [
      { $match: { type: 'single', createdAt: { $gte: { $date: '2026-01-01T00:00:00Z' } } } },
      { $count: 'n' },
    ];

    runPipeline.rejects(new ToolInputError('Collection hors liste : inconnue'));

    try {
      await AssistantHelper.runQuery({ query, pipeline });
      expect(true).toBe(false);
    } catch (e) {
      expect(e.output.statusCode).toBe(400);
      expect(e.message).toBe('Collection hors liste : inconnue');
      sinon.assert.notCalled(updateOne);
    }
  });

  it('should not hide an unexpected error', async () => {
    const query = {
      _id: new ObjectId(),
      question: 'combien ?',
      startCollection: 'courses',
      scope: 'Toutes les formations.',
      params: [],
    };
    const pipeline = [
      { $match: { type: 'single', createdAt: { $gte: { $date: '2026-01-01T00:00:00Z' } } } },
      { $count: 'n' },
    ];

    runPipeline.rejects(new TypeError('bug'));

    try {
      await AssistantHelper.runQuery({ query, pipeline });
      expect(true).toBe(false);
    } catch (e) {
      expect(e).toBeInstanceOf(TypeError);
      expect(Boom.isBoom(e)).toBe(false);
    }
  });

  describe('remove', () => {
    it('should delete the query', async () => {
      const deleteOne = sinon.stub(AssistantQuery, 'deleteOne');
      const queryId = new ObjectId();

      await AssistantHelper.removeQuery(queryId);

      sinon.assert.calledOnceWithExactly(deleteOne, { _id: queryId });
      deleteOne.restore();
    });
  });
});
