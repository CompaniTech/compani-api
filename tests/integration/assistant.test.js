const sinon = require('sinon');
const Boom = require('@hapi/boom');
const { expect } = require('expect');
const app = require('../../server');
const AssistantHelper = require('../../src/helpers/assistant');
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
