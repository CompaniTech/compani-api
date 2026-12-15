const { expect } = require('expect');
const Secrets = require('../../../../src/helpers/assistant/secrets');

describe('secrets', () => {
  describe('secretPaths', () => {
    it('should list the secret fields of the config', () => {
      const paths = Secrets.secretPaths();

      expect(paths).toContain('local.password');
      expect(paths).toContain('refreshSessions');
      expect(paths).not.toContain('identity.firstname');
    });
  });

  describe('assertNoSecretReference', () => {
    const paths = ['local.password', 'refreshSessions'];

    it('should accept the other fields, the existence test of a secret and the sub-fields of a parent', () => {
      const pipeline = [
        { $match: { 'local.password': { $exists: true } } },
        { $project: { email: '$local.email', first: '$identity.firstname', 'trainee.local.email': 1 } },
      ];

      expect(() => Secrets.assertNoSecretReference(pipeline, paths)).not.toThrow();
    });

    it('should refuse a secret, the whole parent of a secret and the whole document', () => {
      const refused = [
        [{ $project: { x: '$local.password' } }],
        [{ $project: { x: '$refreshSessions.tokenHash' } }],
        [{ $project: { x: '$local' } }],
        [{ $project: { x: '$trainee.local' } }],
        [{ $replaceRoot: { newRoot: '$local' } }],
        [{ $project: { local: 1 } }],
        [{ $project: { x: '$$ROOT' } }],
        [{ $project: { x: { $objectToArray: '$$CURRENT' } } }],
      ];

      for (const pipeline of refused) {
        expect(() => Secrets.assertNoSecretReference(pipeline, paths)).toThrow(/secret/);
      }
    });
  });

  describe('removeSecrets', () => {
    const paths = ['local.password', 'refreshSessions'];

    it('should remove the secret fields at any depth, under an alias or in a list, and keep the rest', () => {
      const document = {
        name: 'Cours',
        trainer: {
          local: { password: 'hash', email: 'a@b.fr' },
          refreshSessions: [{ token: 'jeton' }],
          identity: { firstname: 'Ana' },
        },
        trainees: [{ local: { password: 'hash2' }, identity: { firstname: 'Bob' } }, { refreshSessions: [] }],
      };

      const result = Secrets.removeSecrets(document, paths);

      expect(result).toEqual({
        name: 'Cours',
        trainer: { local: { email: 'a@b.fr' }, identity: { firstname: 'Ana' } },
        trainees: [{ local: {}, identity: { firstname: 'Bob' } }, {}],
      });
    });

    it('should remove a secret that has been moved under another name', () => {
      const document = { x: { password: 'hash', email: 'a@b.fr' }, y: [{ refreshSessions: [] }] };

      expect(Secrets.removeSecrets(document, paths)).toEqual({ x: { email: 'a@b.fr' }, y: [{}] });
    });

    it('should leave the values that are not objects untouched', () => {
      expect(Secrets.removeSecrets('texte', paths)).toBe('texte');
      expect(Secrets.removeSecrets(null, paths)).toBeNull();
      expect(Secrets.removeSecrets([1, 'a'], paths)).toEqual([1, 'a']);
    });
  });
});
