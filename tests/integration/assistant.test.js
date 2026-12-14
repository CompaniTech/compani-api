const sinon = require('sinon');
const Boom = require('@hapi/boom');
const { expect } = require('expect');
const app = require('../../server');
const AssistantHelper = require('../../src/helpers/assistant');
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
  const queryResult = {
    spec: { operation: 'pipeline', collection: 'programs', pipeline: [{ $match: { name: { $contains: 'POEI' } } }] },
    result: { documents: [{ name: 'Coeur de métier - POEI Etab' }] },
  };

  beforeEach(() => {
    query = sinon.stub(AssistantHelper, 'ask');
  });
  afterEach(() => {
    query.restore();
  });

  describe('TRAINING_ORGANISATION_MANAGER', () => {
    beforeEach(async () => {
      authToken = await getToken('training_organisation_manager');
    });

    it('should return the result of the question', async () => {
      query.resolves(queryResult);

      const response = await app.inject({
        method: 'POST',
        url: '/assistant/ask',
        payload,
        headers: { Cookie: `${process.env.ALENVI_TOKEN}=${authToken}` },
      });

      expect(response.statusCode).toBe(200);
      expect(response.result.data).toEqual(queryResult);
      sinon.assert.calledOnceWithExactly(query, payload.question);
    });

    it('should return a 400 with the reason if the question can not be answered', async () => {
      query.rejects(Boom.badRequest('Champ non exposé'));

      const response = await app.inject({
        method: 'POST',
        url: '/assistant/ask',
        payload,
        headers: { Cookie: `${process.env.ALENVI_TOKEN}=${authToken}` },
      });

      expect(response.statusCode).toBe(400);
      expect(response.result.message).toBe('Champ non exposé');
    });

    const badPayloads = [
      { case: 'question is missing', payload: {} },
      { case: 'question is too short', payload: { question: 'ab' } },
      { case: 'question is too long', payload: { question: 'a'.repeat(501) } },
      { case: 'there is an unknown field', payload: { ...payload, collection: 'users' } },
    ];
    badPayloads.forEach((test) => {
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

  describe('VENDOR_ADMIN', () => {
    it('should return the result of the question', async () => {
      query.resolves(queryResult);
      authToken = await getToken('vendor_admin');

      const response = await app.inject({
        method: 'POST',
        url: '/assistant/ask',
        payload,
        headers: { Cookie: `${process.env.ALENVI_TOKEN}=${authToken}` },
      });

      expect(response.statusCode).toBe(200);
    });
  });

  describe('Other roles', () => {
    const roles = [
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

    it('should return 403 as user is holding_admin', async () => {
      authToken = await getTokenByCredentials(holdingAdminFromAuthCompany.local);

      const response = await app.inject({
        method: 'POST',
        url: '/assistant/ask',
        payload,
        headers: { Cookie: `${process.env.ALENVI_TOKEN}=${authToken}` },
      });

      expect(response.statusCode).toBe(403);
      sinon.assert.notCalled(query);
    });
  });
});
