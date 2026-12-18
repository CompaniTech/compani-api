const EncryptionHelper = require('../encryption');

class EncryptionKeyError extends Error {}

const ENCRYPTED_FORMAT = /^[0-9a-f]{32}:[0-9a-f]+$/;

const decryptValue = (value, mode = 'text') => {
  if (typeof value !== 'string' || !ENCRYPTED_FORMAT.test(value)) return value;

  if (!process.env.ENCRYPTION_KEY) {
    throw new EncryptionKeyError('ENCRYPTION_KEY manquante : impossible de déchiffrer les champs chiffrés.');
  }

  try {
    const plain = EncryptionHelper.decrypt(value);

    return mode === 'json' ? JSON.parse(plain) : plain;
  } catch {
    return '[illisible]';
  }
};

module.exports = { EncryptionKeyError, decryptValue };
