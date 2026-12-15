const mongoose = require('mongoose');
const { PRODUCTION } = require('../constants');

let assistantConnection;
let hasWarned = false;

exports.getAssistantDb = async () => {
  if (process.env.ASSISTANT_MONGODB_URI) {
    if (!assistantConnection) {
      assistantConnection = mongoose.createConnection(process.env.ASSISTANT_MONGODB_URI).asPromise();
      assistantConnection.catch(() => { assistantConnection = null; });
    }

    return (await assistantConnection).db;
  }

  if (process.env.NODE_ENV === PRODUCTION) {
    throw new Error('ASSISTANT_MONGODB_URI manquante : connexion en lecture seule requise en production.');
  }

  if (!hasWarned) {
    hasWarned = true;
    console.error('[assistant] ASSISTANT_MONGODB_URI absente : connexion principale (lecture seule non garantie).');
  }

  return mongoose.connection.db;
};
