/* eslint-disable max-len */
const { expect } = require('expect');
const { containsPattern } = require('../../../../src/helpers/assistant/contains');

describe('containsPattern', () => {
  const matches = (search, text) => new RegExp(containsPattern(search), 'i').test(text);
  const etab = 'Coeur de métier - POEI Etab';
  const domicile = 'Coeur de métier - POEI Domicile';

  it('should ignore case, accents, ligatures and abbreviations', () => {
    const searches = ['Coeur de métier POEI Etab', 'Cœur de metier POEI Établissement', 'poei etablissement', 'COEUR DE MÉTIER'];

    for (const search of searches) expect(matches(search, etab)).toBe(true);
  });

  it('should not match another program', () => {
    expect(matches('Cœur de metier POEI Établissement', domicile)).toBe(false);
    expect(matches('etab', 'Domicile')).toBe(false);
  });

  it('should match all programs sharing the words, in any order', () => {
    expect(matches('POEI', etab) && matches('POEI', domicile)).toBe(true);
    expect(matches('metier coeur', etab)).toBe(true);
  });

  it('should match a stored text containing the oe ligature', () => {
    expect(matches('Coeur de metier', 'Cœur de métier - POEI Domicile')).toBe(true);
  });

  it('should find a word after any character that is not a letter or a digit', () => {
    const texts = ['Le parcours "Numérique en santé"', 'Numérique & santé', 'Numérique_santé', 'Numérique – santé', '« Santé » au travail', 'Numérique+santé'];

    for (const text of texts) expect(matches('santé', text)).toBe(true);
  });

  it('should only find the beginning of a word, and be wide for a single long word', () => {
    expect(matches('ante', 'Numérique en santé')).toBe(false);
    expect(matches('accord', 'Alimentation des personnes accompagnées')).toBe(true);
    expect(matches('accord conseil', 'Alimentation des personnes accompagnées')).toBe(false);
  });

  it('should not let special regex characters through', () => {
    const pattern = containsPattern('.* (a+)+ $ {1000} [a-z]');

    expect(pattern).not.toMatch(/\.\*|\{1000\}|\[a-z\]/);
  });
});
