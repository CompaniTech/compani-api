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

    it('should leave the values that are not objects untouched', () => {
      expect(Secrets.removeSecrets('texte', paths)).toBe('texte');
      expect(Secrets.removeSecrets(null, paths)).toBeNull();
      expect(Secrets.removeSecrets([1, 'a'], paths)).toEqual([1, 'a']);
    });
  });
});
