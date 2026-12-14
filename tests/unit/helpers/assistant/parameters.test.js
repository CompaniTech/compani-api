/* eslint-disable max-len */
const { expect } = require('expect');
const Parameters = require('../../../../src/helpers/assistant/parameters');

describe('parameters', () => {
  const pipeline = [
    { $match: { name: { $contains: 'POEI' }, createdAt: { $gte: { $date: '2026-01-01T00:00:00Z' } } } },
    { $lookup: { from: 'courseslots', let: { c: '$_id' }, pipeline: [{ $match: { startDate: { $month: '2026-03' } } }], as: 'slots' } },
    { $addFields: { monthOfCreation: { $month: '$createdAt' }, again: { $contains: 'POEI' }, other: { $month: '2026-13' } } },
  ];

  describe('detect', () => {
    it('should find the months, dates and texts, once each, without their position in the pipeline', () => {
      expect(Parameters.detect(pipeline)).toEqual([
        { kind: 'text', value: 'POEI' },
        { kind: 'date', value: '2026-01-01T00:00:00Z' },
        { kind: 'month', value: '2026-03' },
      ]);
    });
  });

  describe('select', () => {
    it('should return the chosen params with their paths, found in the pipeline and not given by the caller', () => {
      const chosen = [{ kind: 'month', value: '2026-03', label: 'Mois' }, { kind: 'text', value: 'POEI', label: 'Programme' }];

      expect(Parameters.select(pipeline, chosen)).toEqual([
        { label: 'Mois', kind: 'month', paths: [['1', '$lookup', 'pipeline', '0', '$match', 'startDate', '$month']] },
        { label: 'Programme', kind: 'text', paths: [['0', '$match', 'name', '$contains'], ['2', '$addFields', 'again', '$contains']] },
      ]);
    });

    it('should refuse a value that is not in the pipeline, a name used twice and a value chosen twice', () => {
      const refused = [
        [{ kind: 'text', value: 'autre', label: 'Programme' }],
        [{ kind: 'month', value: '2026-03', label: 'Mois' }, { kind: 'text', value: 'POEI', label: 'mois' }],
        [{ kind: 'month', value: '2026-03', label: 'Mois' }, { kind: 'month', value: '2026-03', label: 'Autre mois' }],
      ];

      for (const chosen of refused) {
        expect(() => Parameters.select(pipeline, chosen)).toThrow(/introuvable|même nom|qu'une fois/);
      }
    });
  });
});
