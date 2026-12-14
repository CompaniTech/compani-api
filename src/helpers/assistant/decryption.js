// Déchiffrement des champs chiffrés par l'API (téléphone, adresse...), avec le helper de chiffrement existant.
//
// Le déchiffrement se fait APRÈS la requête, sur les résultats, côté serveur : le modèle ne voit jamais
// ces valeurs. ENCRYPTION_KEY vient de l'environnement du processus.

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
