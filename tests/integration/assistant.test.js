/* eslint-disable max-len */
const sinon = require('sinon');
const { ObjectId } = require('mongodb');
const Boom = require('@hapi/boom');
const { expect } = require('expect');
const app = require('../../server');
const AssistantHelper = require('../../src/helpers/assistant');
const { populateDB, queryWithParams, queryWithoutParams } = require('./seed/assistantSeed');
const { getToken, getTokenByCredentials } = require('./helpers/authentication');
const { holdingAdminFromAuthCompany } = require('../seed/authUsersSeed');

describe('NODE ENV', () => {
  it('should be \'test\'', () => {
    expect(process.env.NODE_ENV).toBe('test');
  });
});

describe('ASSISTANT ROUTES - POST /assistant/ask', () => {
  let authToken;
  let query;
  const payload = { question: 'Quels sont les programmes POEI ?' };
  const taskId = '0b6c6c5e-9a0e-4a43-8f55-5f1f5b2f3c11';

  beforeEach(() => {
    query = sinon.stub(AssistantHelper, 'ask');
  });
  afterEach(() => {
    query.restore();
  });

  describe('VENDOR_ADMIN', () => {
    beforeEach(async () => {
      authToken = await getToken('vendor_admin');
    });

    it('should start the question and return the id of the task', async () => {
      query.returns(taskId);

      const response = await app.inject({
        method: 'POST',
        url: '/assistant/ask',
        payload,
        headers: { Cookie: `${process.env.ALENVI_TOKEN}=${authToken}` },
      });

      expect(response.statusCode).toBe(202);
      expect(response.result.data).toEqual({ taskId });
      sinon.assert.calledOnceWithExactly(query, payload.question, sinon.match.has('_id'));
    });

    it('should return a 429 if too many questions are running', async () => {
      query.throws(Boom.tooManyRequests('Trop de questions en cours'));

      const response = await app.inject({
        method: 'POST',
        url: '/assistant/ask',
        payload,
        headers: { Cookie: `${process.env.ALENVI_TOKEN}=${authToken}` },
      });

      expect(response.statusCode).toBe(429);
      expect(response.result.message).toBe('Trop de questions en cours');
    });

    const wrongPayload = [
      { case: 'question is missing', payload: {} },
      { case: 'question is too short', payload: { question: 'ab' } },
      { case: 'question is too long', payload: { question: 'a'.repeat(501) } },
      { case: 'there is an unknown field', payload: { ...payload, collection: 'users' } },
    ];
    wrongPayload.forEach((test) => {
      it(`should return a 400 if ${test.case}`, async () => {
        const response = await app.inject({
          method: 'POST',
          url: '/assistant/ask',
          payload: test.payload,
          headers: { Cookie: `${process.env.ALENVI_TOKEN}=${authToken}` },
        });

        expect(response.statusCode).toBe(400);
        sinon.assert.notCalled(query);
      });
    });
  });

  describe('Other roles', () => {
    const roles = [
      { name: 'training_organisation_manager', expectedCode: 403 },
      { name: 'helper', expectedCode: 403 },
      { name: 'planning_referent', expectedCode: 403 },
      { name: 'client_admin', expectedCode: 403 },
      { name: 'coach', expectedCode: 403 },
      { name: 'trainer', expectedCode: 403 },
    ];
    roles.forEach((role) => {
      it(`should return ${role.expectedCode} as user is ${role.name}`, async () => {
        authToken = await getToken(role.name);

        const response = await app.inject({
          method: 'POST',
          url: '/assistant/ask',
          payload,
          headers: { Cookie: `${process.env.ALENVI_TOKEN}=${authToken}` },
        });

        expect(response.statusCode).toBe(role.expectedCode);
        sinon.assert.notCalled(query);
      });
    });
  });
});

describe('ASSISTANT ROUTES - GET /assistant/ask/{taskId}', () => {
  let authToken;
  let getAnswer;
  const taskId = '0b6c6c5e-9a0e-4a43-8f55-5f1f5b2f3c11';
  const answer = {
    status: 'done',
    response: {
      spec: { operation: 'pipeline', collection: 'programs', pipeline: [{ $match: { name: { $contains: 'POEI' } } }] },
      result: { documents: [{ name: 'Coeur de métier - POEI Etab' }] },
    },
  };

  beforeEach(() => {
    getAnswer = sinon.stub(AssistantHelper, 'getAnswer');
  });
  afterEach(() => {
    getAnswer.restore();
  });

  describe('VENDOR_ADMIN', () => {
    beforeEach(async () => {
      authToken = await getToken('vendor_admin');
    });

    it('should return the status and the answer of the task', async () => {
      getAnswer.returns(answer);

      const response = await app.inject({
        method: 'GET',
        url: `/assistant/ask/${taskId}`,
        headers: { Cookie: `${process.env.ALENVI_TOKEN}=${authToken}` },
      });

      expect(response.statusCode).toBe(200);
      expect(response.result.data).toEqual(answer);
      sinon.assert.calledOnceWithExactly(getAnswer, taskId, sinon.match.has('_id'));
    });

    it('should return a 404 if the task does not exist or is not the user\'s', async () => {
      getAnswer.throws(Boom.notFound());

      const response = await app.inject({
        method: 'GET',
        url: `/assistant/ask/${taskId}`,
        headers: { Cookie: `${process.env.ALENVI_TOKEN}=${authToken}` },
      });

      expect(response.statusCode).toBe(404);
    });

    it('should return a 400 if the id of the task is not valid', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/assistant/ask/inconnu',
        headers: { Cookie: `${process.env.ALENVI_TOKEN}=${authToken}` },
      });

      expect(response.statusCode).toBe(400);
      sinon.assert.notCalled(getAnswer);
    });
  });

  describe('Other roles', () => {
    const roles = [
      { name: 'training_organisation_manager', expectedCode: 403 },
      { name: 'helper', expectedCode: 403 },
      { name: 'planning_referent', expectedCode: 403 },
      { name: 'client_admin', expectedCode: 403 },
      { name: 'coach', expectedCode: 403 },
      { name: 'trainer', expectedCode: 403 },
    ];
    roles.forEach((role) => {
      it(`should return ${role.expectedCode} as user is ${role.name}`, async () => {
        authToken = await getToken(role.name);

        const response = await app.inject({
          method: 'GET',
          url: `/assistant/ask/${taskId}`,
          headers: { Cookie: `${process.env.ALENVI_TOKEN}=${authToken}` },
        });

        expect(response.statusCode).toBe(role.expectedCode);
        sinon.assert.notCalled(getAnswer);
      });
    });
  });
});

describe('ASSISTANT ROUTES - POST /assistant/queries', () => {
  let saveQuery;
  const savePayload = {
    title: 'Formations individuelles',
    question: 'combien de formations individuelles en mars 2026 ?',
    collection: 'courses',
    pipeline: [{ $match: { type: 'single', createdAt: { $gte: { $month: '2026-03' } } } }, { $count: 'n' }],
    scope: 'Toutes les formations.',
    params: [{ kind: 'month', value: '2026-03', label: 'Mois' }],
  };
  const inject = async (token, payload) => app.inject({
    method: 'POST',
    url: '/assistant/queries',
    payload,
    headers: { Cookie: `${process.env.ALENVI_TOKEN}=${token}` },
  });

  beforeEach(() => {
    saveQuery = sinon.stub(AssistantHelper, 'saveQuery').resolves();
  });
  afterEach(() => {
    saveQuery.restore();
  });

  describe('VENDOR_ADMIN', () => {
    let authToken;
    beforeEach(async () => {
      authToken = await getToken('vendor_admin');
    });

    it('should save the query with its params for the logged user', async () => {
      const response = await inject(authToken, savePayload);

      expect(response.statusCode).toBe(200);
      sinon.assert.calledOnce(saveQuery);
      expect(saveQuery.getCall(0).args[0]).toEqual(savePayload);
      expect(saveQuery.getCall(0).args[1]).toEqual([
        { label: 'Mois', kind: 'month', paths: [['0', '$match', 'createdAt', '$gte', '$month']] },
      ]);
      expect(saveQuery.getCall(0).args[2]._id).toBeDefined();
    });

    it('should return the reason if the query can not be saved', async () => {
      saveQuery.rejects(Boom.badRequest('Requête refusée'));

      const response = await inject(authToken, savePayload);

      expect(response.statusCode).toBe(400);
      expect(response.result.message).toBe('Requête refusée');
    });

    const badPayloads = [
      { case: 'the title is missing', payload: { ...savePayload, title: undefined } },
      { case: 'the title is too short', payload: { ...savePayload, title: 'ab' } },
      { case: 'the question is missing', payload: { ...savePayload, question: undefined } },
      { case: 'the collection is missing', payload: { ...savePayload, collection: undefined } },
      { case: 'the pipeline is empty', payload: { ...savePayload, pipeline: [] } },
      { case: 'the pipeline is not a list of objects', payload: { ...savePayload, pipeline: ['$match'] } },
      { case: 'a param has an unknown kind', payload: { ...savePayload, params: [{ kind: 'number', value: '1', label: 'Seuil' }] } },
      { case: 'a param has no label', payload: { ...savePayload, params: [{ kind: 'month', value: '2026-03' }] } },
      { case: 'there are too many params', payload: { ...savePayload, params: Array.from({ length: 11 }, (v, i) => ({ kind: 'text', value: `${i}`, label: `P${i}` })) } },
      { case: 'there is an unknown field', payload: { ...savePayload, createdBy: 'x' } },
    ];
    badPayloads.forEach((test) => {
      it(`should return a 400 if ${test.case}`, async () => {
        const response = await inject(authToken, test.payload);

        expect(response.statusCode).toBe(400);
        sinon.assert.notCalled(saveQuery);
      });
    });

    const refusedQueries = [
      { case: 'it contains an email', payload: { ...savePayload, question: 'le compte de a@b.fr' }, message: /donnée personnelle/ },
      { case: 'the pipeline contains an iban', payload: { ...savePayload, pipeline: [{ $match: { iban: 'FR76 3000 6000 0112 3456 7890 189' } }] }, message: /donnée personnelle/ },
      { case: 'the collection is unknown', payload: { ...savePayload, collection: 'inconnue' }, message: /Collection hors liste/ },
      { case: 'the pipeline is refused by the guard', payload: { ...savePayload, pipeline: [{ $match: { name: { $regex: '.*' } } }] }, message: /\$regex est interdit/ },
      { case: 'an identifier is not in the question', payload: { ...savePayload, pipeline: [{ $match: { _id: { $oid: '5f8d0d55b54764421b7156c3' } } }] }, message: /Identifiant absent de la question/ },
      { case: 'a param is not in the pipeline', payload: { ...savePayload, params: [{ kind: 'text', value: 'POEI', label: 'Programme' }] }, message: /Paramètre introuvable/ },
      { case: 'two params have the same name', payload: { ...savePayload, params: [{ kind: 'month', value: '2026-03', label: 'Mois' }, { kind: 'text', value: 'single', label: 'mois' }] }, message: /même nom/ },
    ];
    refusedQueries.forEach((test) => {
      it(`should return a 400 with the reason if ${test.case}`, async () => {
        const response = await inject(authToken, test.payload);

        expect(response.statusCode).toBe(400);
        expect(response.result.message).toMatch(test.message);
        sinon.assert.notCalled(saveQuery);
      });
    });
  });

  describe('Other roles', () => {
    const roles = [
      { name: 'training_organisation_manager', expectedCode: 403 },
      { name: 'helper', expectedCode: 403 },
      { name: 'planning_referent', expectedCode: 403 },
      { name: 'client_admin', expectedCode: 403 },
      { name: 'coach', expectedCode: 403 },
      { name: 'trainer', expectedCode: 403 },
    ];
    roles.forEach((role) => {
      it(`should return ${role.expectedCode} as user is ${role.name}`, async () => {
        const response = await inject(await getToken(role.name), savePayload);

        expect(response.statusCode).toBe(role.expectedCode);
        sinon.assert.notCalled(saveQuery);
      });
    });

    it('should return 403 as user is holding_admin', async () => {
      const response = await inject(await getTokenByCredentials(holdingAdminFromAuthCompany.local), savePayload);

      expect(response.statusCode).toBe(403);
      sinon.assert.notCalled(saveQuery);
    });
  });
});

describe('ASSISTANT ROUTES - GET /assistant/queries', () => {
  beforeEach(populateDB);

  const inject = async token => app.inject({
    method: 'GET',
    url: '/assistant/queries',
    headers: { Cookie: `${process.env.ALENVI_TOKEN}=${token}` },
  });

  ['vendor_admin', 'training_organisation_manager'].forEach((role) => {
    it(`should return the saved queries with their params and no pipeline as user is ${role}`, async () => {
      const response = await inject(await getToken(role));

      expect(response.statusCode).toBe(200);
      const { queries } = response.result.data;
      expect(queries).toHaveLength(2);
      const withParams = queries.find(q => q._id.toHexString() === queryWithParams._id.toHexString());
      expect(withParams.params).toEqual([{ label: 'Mois', kind: 'month', defaultValue: '2026-03' }]);
      expect(withParams.pipeline).toBeUndefined();
    });
  });

  ['helper', 'planning_referent', 'client_admin', 'coach', 'trainer'].forEach((role) => {
    it(`should return 403 as user is ${role}`, async () => {
      const response = await inject(await getToken(role));

      expect(response.statusCode).toBe(403);
    });
  });
});

describe('ASSISTANT ROUTES - POST /assistant/queries/{_id}/run', () => {
  let runQuery;
  beforeEach(async () => {
    await populateDB();
    runQuery = sinon.stub(AssistantHelper, 'runQuery').resolves({ spec: {}, result: { documents: [], scope: '' } });
  });
  afterEach(() => {
    runQuery.restore();
  });

  const inject = async (token, id, payload) => app.inject({
    method: 'POST',
    url: `/assistant/queries/${id}/run`,
    payload,
    headers: { Cookie: `${process.env.ALENVI_TOKEN}=${token}` },
  });

  ['vendor_admin', 'training_organisation_manager'].forEach((role) => {
    describe(role.toUpperCase(), () => {
      let authToken;
      beforeEach(async () => {
        authToken = await getToken(role);
      });

      it('should run the query with the given values set in the pipeline', async () => {
        const response = await inject(authToken, queryWithParams._id, { values: { Mois: '2026-05' } });

        expect(response.statusCode).toBe(200);
        sinon.assert.calledOnce(runQuery);
        expect(runQuery.getCall(0).args[0].pipeline[0].$match.createdAt.$gte).toEqual({ $month: '2026-05' });
        expect(runQuery.getCall(0).args[0].query._id).toEqual(queryWithParams._id);
      });

      it('should run the query with its saved values if there is no payload', async () => {
        const response = await inject(authToken, queryWithoutParams._id);

        expect(response.statusCode).toBe(200);
        expect(runQuery.getCall(0).args[0].pipeline).toEqual([{ $count: 'n' }]);
      });

      it('should return a 404 if the query does not exist', async () => {
        const response = await inject(authToken, new ObjectId());

        expect(response.statusCode).toBe(404);
        sinon.assert.notCalled(runQuery);
      });

      const refusedValues = [
        { case: 'a param is unknown', values: { Autre: 'x' } },
        { case: 'a month is invalid', values: { Mois: '2026-13' } },
        { case: 'a value is empty', values: { Mois: '' } },
      ];
      refusedValues.forEach((test) => {
        it(`should return a 400 if ${test.case}`, async () => {
          const response = await inject(authToken, queryWithParams._id, { values: test.values });

          expect(response.statusCode).toBe(400);
          sinon.assert.notCalled(runQuery);
        });
      });

      it('should return a 400 if values is not an object of strings', async () => {
        const response = await inject(authToken, queryWithParams._id, { values: { Mois: 3 } });

        expect(response.statusCode).toBe(400);
      });
    });
  });

  ['helper', 'planning_referent', 'client_admin', 'coach', 'trainer'].forEach((role) => {
    it(`should return 403 as user is ${role}`, async () => {
      const response = await inject(await getToken(role), queryWithParams._id);

      expect(response.statusCode).toBe(403);
      sinon.assert.notCalled(runQuery);
    });
  });
});
