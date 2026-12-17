/* eslint-disable max-len */
const { expect } = require('expect');
const config = require('../../../../src/helpers/assistant/config');
const { restrictFields } = require('../../../../src/helpers/assistant/fieldsProjection');

describe('restrictFields', () => {
  it('should only include the declared fields, for every collection', () => {
    Object.entries(config.collections).forEach(([name, collection]) => {
      const [head] = restrictFields(name, [{ $limit: 1 }]);

      expect(Object.keys(head)).toEqual(['$project']);
      expect(Object.keys(head.$project)).toEqual(expect.arrayContaining(Object.keys(collection.fields)));
      expect(Object.values(head.$project).every(value => value === 1)).toBe(true);
    });
  });

  it('should restrict the lookups at any depth, in a sub-pipeline or in a facet', () => {
    const lookup = (from, as, pipeline) => ({ $lookup: { from, localField: '_id', foreignField: 'course', as, ...(pipeline && { pipeline }) } });
    const pipeline = [
      lookup('courseslots', 'slots', [lookup('users', 'trainers')]),
      { $facet: { companies: [lookup('companies', 'company')], total: [{ $count: 'n' }] } },
    ];

    const result = restrictFields('courses', pipeline);

    const fieldsOf = collection => ({ $project: Object.fromEntries(Object.keys(config.collections[collection].fields).map(field => [field, 1])) });
    expect(result[1].$lookup.pipeline[0]).toEqual({ $project: expect.objectContaining(fieldsOf('courseslots').$project) });
    expect(result[1].$lookup.pipeline[1].$lookup.pipeline).toEqual([{ $project: expect.objectContaining(fieldsOf('users').$project) }]);
    expect(result[2].$facet.companies[0].$lookup.pipeline).toEqual([{ $project: expect.objectContaining(fieldsOf('companies').$project) }]);
    expect(result[2].$facet.total).toEqual([{ $count: 'n' }]);
  });
});
