const { ObjectId } = require('mongodb');
const AssistantQuery = require('../../../src/models/AssistantQuery');
const { vendorAdmin } = require('../../seed/authUsersSeed');
const { deleteNonAuthenticationSeeds } = require('../helpers/db');

const queryWithParams = {
  _id: new ObjectId(),
  title: 'Formations individuelles',
  question: 'combien de formations individuelles en mars 2026 ?',
  startCollection: 'courses',
  pipeline: JSON.stringify([
    { $match: { type: 'single', createdAt: { $gte: { $month: '2026-03' } } } },
    { $count: 'n' },
  ]),
  scope: 'Toutes les formations.',
  params: [{ label: 'Mois', kind: 'month', paths: [['0', '$match', 'createdAt', '$gte', '$month']] }],
  createdBy: vendorAdmin._id,
};

const queryWithoutParams = {
  _id: new ObjectId(),
  title: 'Toutes les formations',
  question: 'combien de formations ?',
  startCollection: 'courses',
  pipeline: JSON.stringify([{ $count: 'n' }]),
  scope: 'Toutes les formations.',
  createdBy: vendorAdmin._id,
};

const populateDB = async () => {
  await deleteNonAuthenticationSeeds();

  await AssistantQuery.create([queryWithParams, queryWithoutParams]);
};

module.exports = { populateDB, queryWithParams, queryWithoutParams };
