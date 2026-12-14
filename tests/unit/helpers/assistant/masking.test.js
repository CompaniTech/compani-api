const { expect } = require('expect');
const { createMasker } = require('../../../../src/helpers/assistant/masking');

describe('createMasker', () => {
  it('should mask emails, phones and ibans and reuse the same token for the same value', () => {
    const masker = createMasker();
    const text = 'Compte a@b.fr, rappeler au 06 12 34 56 78, IBAN FR76 3000 6000 0112 3456 7890 189, encore a@b.fr';

    expect(masker.mask(text)).toBe('Compte <EMAIL_1>, rappeler au <PHONE_1>, IBAN <IBAN_1>, encore <EMAIL_1>');
  });

  it('should unmask deeply, and leave an unknown token as it is', () => {
    const masker = createMasker();
    masker.mask('a@b.fr');

    const real = masker.unmaskDeep({ filter: { name: { $in: ['<EMAIL_1>', '<EMAIL_9>'] } } });

    expect(real).toEqual({ filter: { name: { $in: ['a@b.fr', '<EMAIL_9>'] } } });
  });
});
