const { expect } = require('expect');
const { buildAgentPrompt } = require('../../../../src/helpers/assistant/prompt');

describe('buildAgentPrompt', () => {
  it('should give the date, the vocabulary of the glossary and the limits of the stages to the model', () => {
    const prompt = buildAgentPrompt('- **terme** : définition', '2026-12-10');

    expect(prompt).toMatch(/Date du jour : 2026-12-10/);
    expect(prompt).toMatch(/Vocabulaire métier :\n- \*\*terme\*\* : définition\n/);
    expect(prompt).toMatch(/\$lookup \(simple, ou avec "let" et "pipeline"\).*\(40 étapes maximum\)/);
    expect(prompt).toMatch(/Pas de JavaScript \(\$function, \$where, \$accumulator\)/);
    expect(prompt).toMatch(/AVANT submit_pipeline, relis la question/);
    expect(prompt).toMatch(/Écris les dates SANS « Z »/);
    expect(prompt).toMatch(/réduits à leurs 4 premières lettres/);
    expect(prompt).not.toMatch(/Requête de départ/);
  });
});
