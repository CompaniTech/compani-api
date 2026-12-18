const { expect } = require('expect');
const config = require('../../../../src/helpers/assistant/config');

describe('assistant config', () => {
  const collections = Object.entries(config.collections);
  const collectionNames = Object.keys(config.collections);

  it('should only expose collections that exist in the models, under their real name', () => {
    for (const [name, def] of collections) {
      // eslint-disable-next-line import/no-dynamic-require
      const Model = require(`../../../../src/models/${def.model}`);

      expect(Model.collection.name).toBe(name);
    }
  });

  it('should only expose fields that exist in the mongoose schemas', () => {
    const missingFields = [];
    for (const [name, def] of collections) {
      // eslint-disable-next-line import/no-dynamic-require
      const Model = require(`../../../../src/models/${def.model}`);
      for (const field of Object.keys(def.fields).filter(f => f !== '_id')) {
        if (Model.schema.pathType(field) === 'adhocOrUndefined') missingFields.push(`${name}.${field}`);
      }
    }

    expect(missingFields).toEqual([]);
  });

  it('should only expose arrays of sub-documents and sub-fields that exist in the mongoose schemas', () => {
    const missing = [];
    const check = (schema, arrays, prefix) => {
      for (const [name, arrayDef] of Object.entries(arrays || {})) {
        const arrayPath = schema.path(name);
        if (!arrayPath || !arrayPath.schema) {
          missing.push(`${prefix}${name}`);
        } else {
          for (const field of Object.keys(arrayDef.fields)) {
            if (arrayPath.schema.pathType(field) === 'adhocOrUndefined') missing.push(`${prefix}${name}.${field}`);
          }
          check(arrayPath.schema, arrayDef.arrays, `${prefix}${name}.`);
        }
      }
    };

    for (const [name, def] of collections) {
      // eslint-disable-next-line import/no-dynamic-require
      check(require(`../../../../src/models/${def.model}`).schema, def.arrays, `${name}.`);
    }

    expect(missing).toEqual([]);
  });

  it('should have coherent definitions of the arrays of sub-documents', () => {
    const check = (where, arrayDef) => {
      expect(`${where}: ${arrayDef.description}`).not.toMatch(/: undefined$/);
      for (const [field, fieldDef] of Object.entries(arrayDef.fields)) {
        expect(['string', 'number', 'boolean', 'date', 'objectId']).toContain(fieldDef.type);
        if (fieldDef.ref) expect(collectionNames).toContain(fieldDef.ref);
        if (fieldDef.enum) expect(fieldDef.enum.length).toBeGreaterThan(0);
        expect(`${where}.${field}: ${fieldDef.description}`).not.toMatch(/: undefined$/);
      }
      for (const [name, nested] of Object.entries(arrayDef.arrays || {})) check(`${where}.${name}`, nested);
    };

    for (const [name, def] of collections) {
      for (const [arrayName, arrayDef] of Object.entries(def.arrays || {})) {
        expect(def.fields[arrayName]).toBeUndefined();
        expect(def.relations && def.relations[arrayName]).toBeUndefined();
        check(`${name}.${arrayName}`, arrayDef);
      }
    }
  });

  it('should have coherent field definitions, references and relations', () => {
    for (const [name, def] of collections) {
      for (const [field, fieldDef] of Object.entries(def.fields)) {
        expect(['string', 'number', 'boolean', 'date', 'objectId']).toContain(fieldDef.type);
        if (fieldDef.ref) expect(collectionNames).toContain(fieldDef.ref);
        if (fieldDef.enum) expect(fieldDef.enum.length).toBeGreaterThan(0);
        if (fieldDef.encrypted) {
          expect(['text', 'json']).toContain(fieldDef.encrypted);
          expect(fieldDef.type).toBe('string');
        }
        expect(`${name}.${field}: ${fieldDef.description}`).not.toMatch(/: undefined$/);
      }

      for (const [relationName, relation] of Object.entries(def.relations || {})) {
        expect(collectionNames).toContain(relation.to);
        expect(def.fields[relationName]).toBeUndefined();
        expect(relation.localField).toBeTruthy();
        expect(relation.foreignField).toBeTruthy();
      }
    }
  });
});
