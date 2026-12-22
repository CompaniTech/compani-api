const { expect } = require('expect');
const Parameters = require('../../../../src/helpers/assistant/parameters');

const pipeline = [
  { $match: { name: { $contains: 'POEI' }, createdAt: { $gte: { $date: '2026-01-01T00:00:00Z' } } } },
  {
    $lookup: {
      from: 'courseslots',
      let: { c: '$_id' },
      pipeline: [{ $match: { startDate: { $month: '2026-03' } } }],
      as: 'slots',
    },
  },
  {
    $addFields: {
      monthOfCreation: { $month: '$createdAt' },
      again: { $contains: 'POEI' },
      other: { $month: '2026-13' },
    },
  },
];

describe('detect', () => {
  it('should find the months, dates and texts, once each, without their position in the pipeline', () => {
    const result = Parameters.detect(pipeline);
    expect(result).toEqual([
      { kind: 'text', value: 'POEI' },
      { kind: 'date', value: '2026-01-01T00:00:00Z' },
      { kind: 'month', value: '2026-03' },
    ]);
  });
});

describe('select', () => {
  it('should return the chosen params with their paths, found in the pipeline and not given by the caller', () => {
    const chosen = [
      { kind: 'month', value: '2026-03', label: 'Mois' },
      { kind: 'text', value: 'POEI', label: 'Programme' },
    ];

    const result = Parameters.select(pipeline, chosen);
    expect(result).toEqual([
      { label: 'Mois', kind: 'month', paths: [['1', '$lookup', 'pipeline', '0', '$match', 'startDate', '$month']] },
      {
        label: 'Programme',
        kind: 'text',
        paths: [['0', '$match', 'name', '$contains'], ['2', '$addFields', 'again', '$contains']],
      },
    ]);
  });

  it('should refuse a value that is not in the pipeline, a name used twice and a value chosen twice', () => {
    const refused = [
      [{ kind: 'text', value: 'autre', label: 'Programme' }],
      [{ kind: 'month', value: '2026-03', label: 'Mois' }, { kind: 'text', value: 'POEI', label: 'mois' }],
      [{ kind: 'month', value: '2026-03', label: 'Mois' }, { kind: 'month', value: '2026-03', label: 'Autre mois' }],
    ];

    for (const chosen of refused) {
      const result = () => Parameters.select(pipeline, chosen);
      expect(result).toThrow(/introuvable|même nom|qu'une fois/);
    }
  });
});

describe('withDefaults', () => {
  it('should give the saved value of each param, without its paths', () => {
    const params = Parameters.select(pipeline, [{ kind: 'month', value: '2026-03', label: 'Mois' }]);

    const result = Parameters.withDefaults(params, pipeline);
    expect(result).toEqual([{ label: 'Mois', kind: 'month', defaultValue: '2026-03' }]);
  });
});

describe('apply', () => {
  const params = Parameters.select(pipeline, [
    { kind: 'month', value: '2026-03', label: 'Mois' },
    { kind: 'text', value: 'POEI', label: 'Programme' },
    { kind: 'date', value: '2026-01-01T00:00:00Z', label: 'Début' },
  ]);

  it('should set the given values at every position of the params, keep the others and not change the saved pipeline',
    () => {
      const result = Parameters.apply(pipeline, params, { Programme: 'AFEST', Début: '2026-02-01' });

      expect(result[0].$match.name).toEqual({ $contains: 'AFEST' });
      expect(result[0].$match.createdAt.$gte.$date).toBe('2026-02-01');
      expect(result[2].$addFields.again).toEqual({ $contains: 'AFEST' });
      expect(result[1].$lookup.pipeline[0].$match.startDate).toEqual({ $month: '2026-03' });
      expect(pipeline[0].$match.name).toEqual({ $contains: 'POEI' });
    });

  it('should refuse invalid values', () => {
    for (const values of [{ Mois: '2026-13' }, { Mois: '' }, { Programme: 'a'.repeat(201) }]) {
      const result = () => Parameters.apply(pipeline, params, values);
      expect(result).toThrow(/Valeur invalide/);
    }
  });

  it('should refuse an invalid date', () => {
    const dateParams = Parameters.select(pipeline, [{ kind: 'date', value: '2026-01-01T00:00:00Z', label: 'Début' }]);

    expect(() => Parameters.apply(pipeline, dateParams, { Début: 'pas une date' })).toThrow(/Valeur invalide/);
  });
});
