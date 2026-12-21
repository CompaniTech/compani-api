/* eslint-disable max-len */
const sinon = require('sinon');
const { expect } = require('expect');
const { MongoServerError, ObjectId } = require('mongodb');
const EncryptionHelper = require('../../../../src/helpers/encryption');
const { EncryptionKeyError } = require('../../../../src/helpers/assistant/decryption');
const Pipeline = require('../../../../src/helpers/assistant/pipeline');
const { ToolInputError } = require('../../../../src/helpers/assistant/tools');

const { MAX_ROWS } = Pipeline;

const fakeDb = (...results) => {
  const aggregate = sinon.stub();
  results.forEach((rows, index) => aggregate.onCall(index).returns({ toArray: sinon.stub().resolves(rows) }));

  return { aggregate, db: { collection: sinon.stub().returns({ aggregate }) } };
};

const isCount = stages => stages[stages.length - 1].$count === 'n';
const countedStage = stages => stages.length - 3;
const fakeDbByCall = (handler) => {
  const aggregate = sinon.stub().callsFake(stages => ({ toArray: async () => handler(stages) }));

  return { aggregate, db: { collection: sinon.stub().returns({ aggregate }) } };
};

describe('pipeline', () => {
  const allowedIds = new Set();

  describe('isPipelineError', () => {
    it('should accept the errors of the model input and of MongoDB, and nothing else', () => {
      expect(Pipeline.isPipelineError(new ToolInputError('refus'))).toBe(true);
      expect(Pipeline.isPipelineError(new MongoServerError({ message: 'délai dépassé' }))).toBe(true);
      expect(Pipeline.isPipelineError(new TypeError('bug'))).toBe(false);
      expect(Pipeline.isPipelineError({ name: 'MongoQuelqueChose' })).toBe(false);
    });
  });

  describe('idsIn', () => {
    it('should return the identifiers of a text in lower case, without duplicates', () => {
      const text = 'la formation 5F8D0D55B54764421B7156C3 et 5f8d0d55b54764421b7156c3, ou (5f8d0d55b54764421b7156c4).';

      expect(Pipeline.idsIn(text)).toEqual(new Set(['5f8d0d55b54764421b7156c3', '5f8d0d55b54764421b7156c4']));
      expect(Pipeline.idsIn('aucun identifiant ici')).toEqual(new Set());
    });

    it('should not build an identifier out of a longer word', () => {
      expect(Pipeline.idsIn('id5f8d0d55b54764421b7156c3')).toEqual(new Set());
      expect(Pipeline.idsIn('hash 5f8d0d55b54764421b7156c3aaaaaaaaaaaaaaaa')).toEqual(new Set());
      expect(Pipeline.idsIn('formation_5f8d0d55b54764421b7156c3')).toEqual(new Set());
    });
  });

  describe('testPipeline', () => {
    it('should convert the conventions, count after the stages that change the rows and only return field names', async () => {
      const course = new ObjectId();
      const id = new ObjectId();
      const { aggregate, db } = fakeDbByCall(stages => (isCount(stages)
        ? [{ n: countedStage(stages) === 1 ? 5 : 0 }]
        : [{ _id: course, name: 'Secret', slots: [{ startDate: new Date() }], company: { name: 'Nom' } }]));
      const pipeline = [
        { $match: { tradeName: { $contains: 'accompagnement conseil' }, createdAt: { $gte: { $date: '2026-01-01T00:00:00Z' } } } },
        { $lookup: { from: 'courseslots', localField: '_id', foreignField: 'course', as: 'slots' } },
        { $match: { _id: { $oid: id.toString() }, 'slots.startDate': { $month: '2026-03' } } },
      ];

      const result = await Pipeline.testPipeline(db, 'courses', pipeline, new Set([id.toString()]));

      expect(result).toEqual({
        rowCount: 0,
        stageCounts: [{ stage: 1, operator: '$match', rows: 5 }, { stage: 3, operator: '$match', rows: 0 }],
        outputFields: ['_id', 'company.name', 'name', 'slots[]', 'slots[].startDate'],
      });
      expect(db.collection.getCall(0).args).toEqual(['courses']);
      sinon.assert.calledThrice(aggregate);
      const calls = aggregate.getCalls().map(call => call.args);
      const [fieldsStage, firstStage] = calls[0][0];
      expect(fieldsStage.$project).toMatchObject({ _id: 1, tradeName: 1, 'interruptions.startDate': 1 });
      expect(fieldsStage.$project.secretField).toBeUndefined();
      calls.forEach(([stages]) => expect(Object.keys(stages[0])).toEqual(['$project']));
      expect(firstStage.$match.tradeName.$options).toBe('i');
      expect(new RegExp(firstStage.$match.tradeName.$regex, 'i').test('Accompagnement-Conseil')).toBe(true);
      expect(firstStage.$match.createdAt.$gte).toEqual(new Date('2026-01-01T00:00:00Z'));
      const countAfterThree = calls.map(([stages]) => stages).find(stages => isCount(stages) && countedStage(stages) === 3);
      expect(countAfterThree.slice(-2)).toEqual([{ $limit: 10000 }, { $count: 'n' }]);
      expect(countAfterThree[2].$lookup.pipeline).toEqual([{ $project: expect.objectContaining({ course: 1, startDate: 1 }) }]);
      expect(countAfterThree[3].$match._id).toEqual(id);
      expect(countAfterThree[3].$match['slots.startDate']).toEqual({ $gte: new Date('2026-02-28T23:00:00Z'), $lt: new Date('2026-03-31T22:00:00Z') });
      const sample = calls.map(([stages]) => stages).find(stages => !isCount(stages));
      expect(sample.slice(-1)).toEqual([{ $limit: 5 }]);
      expect(calls[0][1]).toEqual({ maxTimeMS: 15000 });
    });

    it('should only count after the stages that change the number of rows, and at the end', async () => {
      const { aggregate, db } = fakeDbByCall(stages => (isCount(stages) ? [{ n: 7 }] : []));
      const pipeline = [
        { $match: {} },
        { $lookup: { from: 'courseslots', localField: '_id', foreignField: 'course', as: 'slots' } },
        { $project: { slots: 1 } },
        { $unwind: '$slots' },
        { $group: { _id: '$_id' } },
        { $sort: { _id: 1 } },
        { $addFields: { a: 1 } },
      ];

      const result = await Pipeline.testPipeline(db, 'courses', pipeline, allowedIds);

      expect(result.stageCounts).toEqual([
        { stage: 1, operator: '$match', rows: 7 },
        { stage: 4, operator: '$unwind', rows: 7 },
        { stage: 5, operator: '$group', rows: 7 },
        { stage: 7, operator: '$addFields', rows: 7 },
      ]);
      expect(result.rowCount).toBe(7);
      sinon.assert.callCount(aggregate, 5);
    });

    it('should run at most 4 queries at the same time', async () => {
      let inFlight = 0;
      let maxInFlight = 0;
      const aggregate = sinon.stub().callsFake(() => ({
        toArray: async () => {
          inFlight += 1;
          maxInFlight = Math.max(maxInFlight, inFlight);
          await new Promise((resolve) => { setImmediate(resolve); });
          inFlight -= 1;

          return [{ n: 1 }];
        },
      }));
      const db = { collection: sinon.stub().returns({ aggregate }) };

      await Pipeline.testPipeline(db, 'courses', Array.from({ length: 10 }, () => ({ $match: {} })), allowedIds);

      sinon.assert.callCount(aggregate, 11);
      expect(maxInFlight).toBe(4);
    });

    it('should report the first failure in the order of the pipeline, and stop starting queries', async () => {
      const { aggregate, db } = fakeDbByCall((stages) => {
        if (isCount(stages) && countedStage(stages) === 4) throw new Error('echec à l\'étape 4');
        if (isCount(stages) && countedStage(stages) === 2) throw new Error('echec à l\'étape 2');

        return [{ n: 1 }];
      });

      try {
        await Pipeline.testPipeline(db, 'courses', Array.from({ length: 12 }, () => ({ $match: {} })), allowedIds);
        expect(true).toBe(false);
      } catch (e) {
        expect(e.message).toBe('echec à l\'étape 2');
        expect(aggregate.callCount).toBeLessThan(13);
      }
    });

    const refused = [
      { case: 'the collection is unknown', collection: 'inconnue', pipeline: [{ $match: {} }], message: /Collection hors liste/ },
      { case: 'the pipeline is empty', pipeline: [], message: /tableau JSON non vide/ },
      { case: 'the pipeline is missing', pipeline: undefined, message: /tableau JSON non vide.*Reçu : undefined/ },
      { case: 'the pipeline is not an array', pipeline: { $match: {} }, message: /tableau JSON non vide/ },
      { case: 'a stage is missing', pipeline: [undefined], message: /Étape 1 invalide.*Reçu : undefined/ },
      { case: 'a stage has several keys', pipeline: [{ $match: {}, $limit: 1 }], message: /Étape 1 invalide/ },
      { case: 'there are too many stages', pipeline: Array.from({ length: 41 }, () => ({ $limit: 1 })), message: /trop long \(40 étapes/ },
      { case: 'a stage is not allowed', pipeline: [{ $unionWith: 'users' }], message: /Étape de pipeline interdite/ },
      { case: 'a regex is used', pipeline: [{ $match: { name: { $regex: '.*' } } }], message: /\$regex est interdit/ },
      { case: 'an identifier is invented', pipeline: [{ $match: { _id: { $oid: '5f8d0d55b54764421b7156c3' } } }], message: /Identifiant absent de la demande/ },
      { case: 'an identifier is written as a string', pipeline: [{ $match: { _id: '5f8d0d55b54764421b7156c3' } }], message: /écris \{"\$oid"/ },
      { case: 'a month is invalid', pipeline: [{ $match: { date: { $month: '2026-13' } } }], message: /Mois invalide/ },
      { case: 'a date is invalid', pipeline: [{ $match: { date: { $date: 'demain' } } }], message: /Date invalide/ },
      { case: 'a secret field is read', pipeline: [{ $project: { password: '$local.password' } }], message: /secret/ },
      { case: 'a secret field is filtered on its value', pipeline: [{ $match: { refreshSessions: 'abc' } }], message: /secret/ },
    ];
    refused.forEach((test) => {
      it(`should refuse the pipeline if ${test.case}`, async () => {
        const { aggregate, db } = fakeDb();

        try {
          await Pipeline.testPipeline(db, test.collection || 'courses', test.pipeline, allowedIds);
          expect(true).toBe(false);
        } catch (e) {
          expect(e).toBeInstanceOf(ToolInputError);
          expect(e.message).toMatch(test.message);
          sinon.assert.notCalled(aggregate);
        }
      });
    });

    it('should accept the advanced stages, the sub-pipelines of a lookup and the native $month operator', async () => {
      const { aggregate, db } = fakeDb([{ n: 3 }], [{ n: 3 }], [{ n: 3 }], []);
      const course = new ObjectId();
      const pipeline = [
        { $lookup: { from: 'courseslots', let: { c: '$_id' }, pipeline: [{ $match: { $expr: { $eq: ['$course', '$$c'] } } }], as: 'slots' } },
        { $match: { slots: { $size: 0 }, _id: { $ne: { $oid: course.toString() } } } },
        { $addFields: { monthOfCreation: { $month: '$createdAt' }, inMarch: { $month: '2026-03' } } },
      ];

      await Pipeline.testPipeline(db, 'courses', pipeline, new Set([course.toString()]));

      const sent = aggregate.getCall(2).args[0];
      expect(sent[1].$lookup.pipeline[0].$project).toMatchObject({ course: 1 });
      expect(sent[1].$lookup.pipeline[1].$match.$expr).toEqual({ $eq: ['$course', '$$c'] });
      expect(sent[3].$addFields.monthOfCreation).toEqual({ $month: '$createdAt' });
      expect(sent[3].$addFields.inMarch).toEqual({ $gte: new Date('2026-02-28T23:00:00Z'), $lt: new Date('2026-03-31T22:00:00Z') });
    });

    it('should accept a test of existence on a secret field', async () => {
      const { aggregate, db } = fakeDb([{ n: 3 }], []);

      await Pipeline.testPipeline(db, 'users', [{ $match: { refreshSessions: { $exists: true } } }], allowedIds);

      sinon.assert.calledTwice(aggregate);
    });
  });

  describe('runPipeline', () => {
    let decrypt;
    let previousKey;
    beforeEach(() => {
      previousKey = process.env.ENCRYPTION_KEY;
      process.env.ENCRYPTION_KEY = 'cle-de-test';
      decrypt = sinon.stub(EncryptionHelper, 'decrypt');
    });
    afterEach(() => {
      decrypt.restore();
      if (previousKey === undefined) delete process.env.ENCRYPTION_KEY;
      else process.env.ENCRYPTION_KEY = previousKey;
    });

    it('should strip the secret fields, decrypt the encrypted ones and ask for one more row than the limit', async () => {
      decrypt.onCall(0).returns('0612345678');
      decrypt.onCall(1).returns(JSON.stringify('Paris'));
      const trainer = {
        _id: new ObjectId(),
        local: { password: 'hash', email: 'a@b.fr' },
        refreshSessions: [{ token: 'jeton' }],
        contact: { phone: '00000000000000000000000000000000:abcd', city: '11111111111111111111111111111111:ef01' },
        createdAt: new Date('2026-01-01'),
      };
      const { aggregate, db } = fakeDb([{ name: 'Cours', trainer }]);

      const result = await Pipeline.runPipeline(db, 'courses', [{ $match: {} }], allowedIds);

      expect(result.truncated).toBe(false);
      expect(result.documents).toEqual([{
        name: 'Cours',
        trainer: {
          _id: trainer._id,
          local: { email: 'a@b.fr' },
          contact: { phone: '0612345678', city: 'Paris' },
          createdAt: new Date('2026-01-01'),
        },
      }]);
      expect(Object.keys(aggregate.getCall(0).args[0][0])).toEqual(['$project']);
      expect(aggregate.getCall(0).args[0].slice(-1)).toEqual([{ $limit: MAX_ROWS + 1 }]);
      expect(aggregate.getCall(0).args[1]).toEqual({ maxTimeMS: 15000 });
    });

    it('should truncate to the limit and say so', async () => {
      const { db } = fakeDb(Array.from({ length: MAX_ROWS + 1 }, (_, index) => ({ index })));

      const result = await Pipeline.runPipeline(db, 'courses', [{ $match: {} }], allowedIds);

      expect(result.truncated).toBe(true);
      expect(result.documents).toHaveLength(MAX_ROWS);
    });

    it('should refuse to return encrypted values when the key is missing', async () => {
      delete process.env.ENCRYPTION_KEY;
      const { db } = fakeDb([{ phone: '00000000000000000000000000000000:abcd' }]);

      try {
        await Pipeline.runPipeline(db, 'users', [{ $match: {} }], allowedIds);
        expect(true).toBe(false);
      } catch (e) {
        expect(e).toBeInstanceOf(EncryptionKeyError);
      }
    });
  });
});
