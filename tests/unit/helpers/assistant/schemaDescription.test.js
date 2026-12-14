const { expect } = require('expect');
const SchemaDescription = require('../../../../src/helpers/assistant/schemaDescription');
const { ToolInputError } = require('../../../../src/helpers/assistant/tools');

describe('schemaDescription', () => {
  it('should list the collections with their references, arrays and inverse relations, and no secret', () => {
    const text = SchemaDescription.listCollections();

    expect(text).toMatch(/^courses : /m);
    expect(text).toMatch(/refs : subProgram→subprograms, .*companies→companies\[\]/);
    expect(text).toMatch(/tableaux : rolesPerTrainer\[\]\{trainer→users\}/);
    expect(text).toMatch(/inverses : slots⇐courseslots/);
    expect(text).not.toMatch(/refreshSessions/);
  });

  it('should describe one collection without its secret fields, with values and encryption', () => {
    const courses = SchemaDescription.describeCollection('courses');
    expect(courses).toMatch(/- type \(string\) \[valeurs : intra, inter_b2b, inter_b2c, intra_holding, single\]/);
    expect(courses).toMatch(/- subProgram \(→ subprograms\)/);
    expect(courses).toMatch(/\$lookup \{from: "courseslots", localField: "_id", foreignField: "course"\}/);

    const users = SchemaDescription.describeCollection('users');
    expect(users).toMatch(/iban \(string\) \[chiffré\]/);
    expect(users).not.toMatch(/local\.password|refreshSessions/);
  });

  it('should refuse to describe an unknown collection', () => {
    expect(() => SchemaDescription.describeCollection('inconnue')).toThrow(ToolInputError);
  });
});
