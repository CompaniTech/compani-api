/* eslint-disable max-len */
const sinon = require('sinon');
const { ObjectId } = require('mongodb');
const AssistantQuery = require('../../../../src/models/AssistantQuery');
const AssistantHelper = require('../../../../src/helpers/assistant');

describe('assistant saved queries', () => {
  const credentials = { _id: new ObjectId() };
  const pipeline = [{ $match: { type: 'single', createdAt: { $gte: { $date: '2026-01-01T00:00:00Z' } } } }, { $count: 'n' }];
  const payload = { title: 'Formations individuelles', question: 'combien de formations individuelles ?', collection: 'courses', pipeline, scope: 'Toutes les formations.' };
  const chosenParams = [{ label: 'Début', kind: 'date', paths: [['0', '$match', 'createdAt', '$gte', '$date']] }];

  describe('save', () => {
    let create;
    beforeEach(() => { create = sinon.stub(AssistantQuery, 'create'); });
    afterEach(() => { create.restore(); });

    it('should save the query with the pipeline as a json text and the chosen params, for the logged user', async () => {
      await AssistantHelper.saveQuery(payload, chosenParams, credentials);

      sinon.assert.calledOnceWithExactly(create, {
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
});
