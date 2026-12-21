const fs = require('fs');
const { expect } = require('expect');
const { createMasker } = require('../../../../src/helpers/assistant/masking');
const Glossary = require('../../../../src/helpers/assistant/glossary');

describe('glossary', () => {
  const MAX_LENGTH = 10000;

  it('should return the content of glossary.md', async () => {
    const glossary = await Glossary.getGlossary();

    expect(glossary).toBe(fs.readFileSync(Glossary.GLOSSARY_PATH, 'utf8').trim());
  });

  it('should be well formed, short enough for the prompt and free of personal data', () => {
    const lines = fs.readFileSync(Glossary.GLOSSARY_PATH, 'utf8').split('\n').filter(line => line.trim());

    expect(lines.length).toBeGreaterThan(0);
    for (const line of lines) expect(line).toMatch(/^- \*\*[^*]+\*\* : .+/);
    expect(lines.join('\n').length).toBeLessThan(MAX_LENGTH);
    expect(createMasker().mask(lines.join('\n'))).toBe(lines.join('\n'));
  });
});
