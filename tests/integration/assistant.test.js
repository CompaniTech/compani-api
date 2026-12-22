/* eslint-disable max-len */
const sinon = require('sinon');
const { ObjectId } = require('mongodb');
const Boom = require('@hapi/boom');
const { expect } = require('expect');
const app = require('../../server');
const AssistantHelper = require('../../src/helpers/assistant');
const AssistantQuery = require('../../src/models/AssistantQuery');
const { populateDB, queryWithParams, queryWithoutParams } = require('./seed/assistantSeed');
const { getToken } = require('./helpers/authentication');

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
  const payload = {
    title: 'Export des formations individuelles',
    question: 'combien de formations individuelles en mars 2026 ?',
    collection: 'courses',
    pipeline: [{ $match: { type: 'single', createdAt: { $gte: { $month: '2026-03' } } } }, { $count: 'n' }],
    scope: 'Toutes les formations.',
    params: [{ kind: 'month', value: '2026-03', label: 'Mois' }],
  };

  describe('VENDOR_ADMIN', () => {
    let authToken;
    beforeEach(async () => {
      await populateDB();
      authToken = await getToken('vendor_admin');
    });

    it('should save the query with its params for the logged user', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/assistant/queries',
        payload,
        headers: { Cookie: `${process.env.ALENVI_TOKEN}=${authToken}` },
      });

      expect(response.statusCode).toBe(200);

      const savedQuery = await AssistantQuery.countDocuments({ title: payload.title });
      expect(savedQuery).toEqual(1);
    });

    it('should return a 409 if a saved query has the same title', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/assistant/queries',
        payload: { ...payload, title: 'FORMATIONS INDIVIDUELLES' },
        headers: { Cookie: `${process.env.ALENVI_TOKEN}=${authToken}` },
      });

      expect(response.statusCode).toBe(409);
    });

    const badPayloads = [
      { case: 'the title is missing', payload: { ...payload, title: undefined } },
      { case: 'the title is too short', payload: { ...payload, title: 'ab' } },
      { case: 'the question is missing', payload: { ...payload, question: undefined } },
      { case: 'the collection is missing', payload: { ...payload, collection: undefined } },
      { case: 'the pipeline is empty', payload: { ...payload, pipeline: [] } },
      { case: 'the pipeline is not a list of objects', payload: { ...payload, pipeline: ['$match'] } },
      { case: 'a param has an unknown kind', payload: { ...payload, params: [{ kind: 'number', value: '1', label: 'Seuil' }] } },
      { case: 'a param has no label', payload: { ...payload, params: [{ kind: 'month', value: '2026-03' }] } },
      { case: 'there are too many params', payload: { ...payload, params: Array.from({ length: 11 }, (v, i) => ({ kind: 'text', value: `${i}`, label: `P${i}` })) } },
      { case: 'there is an unknown field', payload: { ...payload, createdBy: 'x' } },
    ];
    badPayloads.forEach((test) => {
      it(`should return a 400 if ${test.case}`, async () => {
        const response = await app.inject({
          method: 'POST',
          url: '/assistant/queries',
          payload: test.payload,
          headers: { Cookie: `${process.env.ALENVI_TOKEN}=${authToken}` },
        });

        expect(response.statusCode).toBe(400);
      });
    });

    const refusedQueries = [
      { case: 'it contains an email', payload: { ...payload, question: 'le compte de a@b.fr' }, message: /donnée personnelle/ },
      { case: 'the pipeline contains an iban', payload: { ...payload, pipeline: [{ $match: { iban: 'FR76 3000 6000 0112 3456 7890 189' } }] }, message: /donnée personnelle/ },
      { case: 'the collection is unknown', payload: { ...payload, collection: 'inconnue' }, message: /Collection hors liste/ },
      { case: 'the pipeline is refused by the guard', payload: { ...payload, pipeline: [{ $match: { name: { $regex: '.*' } } }] }, message: /\$regex est interdit/ },
      { case: 'an identifier is not in the question', payload: { ...payload, pipeline: [{ $match: { _id: { $oid: '5f8d0d55b54764421b7156c3' } } }] }, message: /Identifiant absent de la demande : n'invente jamais d'identifiant\. Cherche par nom\./ },
      { case: 'a param is not in the pipeline', payload: { ...payload, params: [{ kind: 'text', value: 'POEI', label: 'Programme' }] }, message: /Paramètre introuvable/ },
      { case: 'two params have the same name', payload: { ...payload, params: [{ kind: 'month', value: '2026-03', label: 'Mois' }, { kind: 'text', value: 'single', label: 'mois' }] }, message: /même nom/ },
    ];
    refusedQueries.forEach((test) => {
      it(`should return a 400 with the reason if ${test.case}`, async () => {
        const response = await app.inject({
          method: 'POST',
          url: '/assistant/queries',
          payload: test.payload,
          headers: { Cookie: `${process.env.ALENVI_TOKEN}=${authToken}` },
        });

        expect(response.statusCode).toBe(400);
        expect(response.result.message).toMatch(test.message);
      });
    });
  });

  describe('Other roles', () => {
    let authToken;
    const roles = [
      { name: 'training_organisation_manager', expectedCode: 403 },
      { name: 'helper', expectedCode: 403 },
      { name: 'planning_referent', expectedCode: 403 },
      { name: 'client_admin', expectedCode: 403 },
      { name: 'trainer', expectedCode: 403 },
    ];
    roles.forEach((role) => {
      it(`should return ${role.expectedCode} as user is ${role.name}`, async () => {
        authToken = await getToken(role.name);

        const response = await app.inject({
          method: 'POST',
          url: '/assistant/queries',
          payload,
          headers: { Cookie: `${process.env.ALENVI_TOKEN}=${authToken}` },
        });

        expect(response.statusCode).toBe(role.expectedCode);
      });
    });
  });
});

describe('ASSISTANT ROUTES - GET /assistant/queries', () => {
  let authToken;
  beforeEach(populateDB);
  describe('TRAINING_ORGANISATION_MANAGER', () => {
    beforeEach(async () => {
      authToken = await getToken('training_organisation_manager');
    });

    it('should return the saved queries with their params and no pipeline', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/assistant/queries',
        headers: { Cookie: `${process.env.ALENVI_TOKEN}=${authToken}` },
      });

      expect(response.statusCode).toBe(200);
      const { queries } = response.result.data;
      expect(queries.length).toEqual(2);
    });
  });

  const roles = [
    { name: 'helper', expectedCode: 403 },
    { name: 'planning_referent', expectedCode: 403 },
    { name: 'client_admin', expectedCode: 403 },
    { name: 'trainer', expectedCode: 403 },
  ];
  roles.forEach((role) => {
    it(`should return ${role.expectedCode} as user is ${role.name}`, async () => {
      authToken = await getToken(role.name);

      const response = await app.inject({
        method: 'GET',
        url: '/assistant/queries',
        headers: { Cookie: `${process.env.ALENVI_TOKEN}=${authToken}` },
      });

      expect(response.statusCode).toBe(role.expectedCode);
    });
  });
});

describe('ASSISTANT ROUTES - POST /assistant/queries/{_id}/run', () => {
  let authToken;
  beforeEach(populateDB);

  describe('TRAINING_ORGANISATION_MANAGER', () => {
    beforeEach(async () => {
      authToken = await getToken('training_organisation_manager');
    });

    it('should run the query with the given values set in the pipeline', async () => {
      const response = await app.inject({
        method: 'POST',
        url: `/assistant/queries/${queryWithParams._id}/run`,
        payload: { values: { Mois: '2026-05' } },
        headers: { Cookie: `${process.env.ALENVI_TOKEN}=${authToken}` },
      });

      expect(response.statusCode).toBe(200);
      const { result } = response.result.data;
      expect(result.scope).toBe('Mois : 2026-05');
    });

    it('should run the query with its saved values if there is no payload', async () => {
      const response = await app.inject({
        method: 'POST',
        url: `/assistant/queries/${queryWithoutParams._id}/run`,
        headers: { Cookie: `${process.env.ALENVI_TOKEN}=${authToken}` },
      });

      expect(response.statusCode).toBe(200);
    });

    it('should return a 404 if the query does not exist', async () => {
      const response = await app.inject({
        method: 'POST',
        url: `/assistant/queries/${new ObjectId()}/run`,
        headers: { Cookie: `${process.env.ALENVI_TOKEN}=${authToken}` },
      });

      expect(response.statusCode).toBe(404);
    });

    const refusedValues = [
      { case: 'a param is unknown', values: { Autre: 'x' } },
      { case: 'a month is invalid', values: { Mois: '2026-13' } },
      { case: 'a value is empty', values: { Mois: '' } },
    ];
    refusedValues.forEach((test) => {
      it(`should return a 400 if ${test.case}`, async () => {
        const response = await app.inject({
          method: 'POST',
          url: `/assistant/queries/${queryWithParams._id}/run`,
          payload: { values: test.values },
          headers: { Cookie: `${process.env.ALENVI_TOKEN}=${authToken}` },
        });

        expect(response.statusCode).toBe(400);
      });
    });

    it('should return a 400 if values is not an object of strings', async () => {
      const response = await app.inject({
        method: 'POST',
        url: `/assistant/queries/${queryWithParams._id}/run`,
        payload: { values: { Mois: 3 } },
        headers: { Cookie: `${process.env.ALENVI_TOKEN}=${authToken}` },
      });

      expect(response.statusCode).toBe(400);
    });
  });

  const roles = [
    { name: 'helper', expectedCode: 403 },
    { name: 'planning_referent', expectedCode: 403 },
    { name: 'client_admin', expectedCode: 403 },
    { name: 'trainer', expectedCode: 403 },
  ];
  roles.forEach((role) => {
    it(`should return ${role.expectedCode} as user is ${role.name}`, async () => {
      authToken = await getToken(role.name);

      const response = await app.inject({
        method: 'POST',
        url: `/assistant/queries/${queryWithParams._id}/run`,
        headers: { Cookie: `${process.env.ALENVI_TOKEN}=${authToken}` },
      });

      expect(response.statusCode).toBe(role.expectedCode);
    });
  });
});

describe('ASSISTANT ROUTES - DELETE /assistant/queries/{_id}', () => {
  beforeEach(populateDB);

  const inject = async (token, id) => app.inject({
    method: 'DELETE',
    url: `/assistant/queries/${id}`,
    headers: { Cookie: `${process.env.ALENVI_TOKEN}=${token}` },
  });

  describe('VENDOR_ADMIN', () => {
    it('should delete the query', async () => {
      const response = await inject(await getToken('vendor_admin'), queryWithParams._id);

      expect(response.statusCode).toBe(200);
      const remaining = await AssistantQuery.countDocuments({ _id: queryWithParams._id });
      expect(remaining).toBe(0);
    });

    it('should return a 400 if the id is not valid', async () => {
      const response = await inject(await getToken('vendor_admin'), 'abc');

      expect(response.statusCode).toBe(400);
    });
  });

  describe('Other roles', () => {
    ['training_organisation_manager', 'helper', 'planning_referent', 'client_admin', 'coach', 'trainer'].forEach((role) => {
      it(`should return 403 as user is ${role}`, async () => {
        const response = await inject(await getToken(role), queryWithParams._id);

        expect(response.statusCode).toBe(403);
        expect(await AssistantQuery.countDocuments({ _id: queryWithParams._id })).toBe(1);
      });
    });
  });
});
