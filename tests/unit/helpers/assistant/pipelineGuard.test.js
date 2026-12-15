/* eslint-disable max-len */
const { expect } = require('expect');
const { assertReadOnlyPipeline, PipelineGuardError } = require('../../../../src/helpers/assistant/pipelineGuard');

describe('assertReadOnlyPipeline', () => {
  const allowedCollections = ['attendances', 'users'];

  it('should accept the read stages, the lookups with a sub-pipeline, the expressions and $facet', () => {
    const pipeline = [
      { $match: { status: 'present', $expr: { $gt: ['$a', 1] } } },
      { $lookup: { from: 'users', localField: 'trainee', foreignField: '_id', as: 'trainee' } },
      { $lookup: { from: 'users', let: { u: '$trainee' }, pipeline: [{ $match: { $expr: { $eq: ['$_id', '$$u'] } } }], as: 'u' } },
      { $unwind: { path: '$trainee', preserveNullAndEmptyArrays: false } },
      { $addFields: { n: { $size: '$u' } } },
      { $project: { _id: 0, 'trainee.identity.firstname': 1 } },
      { $group: { _id: '$$ROOT' } },
      { $replaceRoot: { newRoot: '$_id' } },
      { $sort: { 'trainee.identity.firstname': 1 } },
      { $facet: { rows: [{ $skip: 1 }, { $limit: 5 }], total: [{ $count: 'n' }] } },
    ];

    expect(() => assertReadOnlyPipeline(pipeline, allowedCollections)).not.toThrow();
  });

  it('should refuse writes, stages out of the list, lookups out of the whitelist, even in a sub-pipeline', () => {
    const refused = [
      [{ $out: 'users' }],
      [{ $merge: { into: 'users' } }],
      [{ $match: {}, $out: 'users' }],
      [{ $unionWith: 'users' }],
      [{ $graphLookup: { from: 'users', startWith: '$a', connectFromField: 'a', connectToField: 'b', as: 'g' } }],
      [{ $lookup: { from: 'roles', localField: 'role', foreignField: '_id', as: 'role' } }],
      [{ $lookup: { from: 'users', localField: 'a', foreignField: 'b', as: 'u', unknown: 1 } }],
      [{ $lookup: { from: 'users', pipeline: [{ $out: 'users' }], as: 'u' } }],
      [{ $lookup: { from: 'users', pipeline: [{ $lookup: { from: 'roles', localField: 'a', foreignField: 'b', as: 'r' } }], as: 'u' } }],
      [{ $facet: { a: [{ $merge: { into: 'users' } }] } }],
      [{ $facet: { a: 'pas un pipeline' } }],
    ];

    for (const pipeline of refused) {
      expect(() => assertReadOnlyPipeline(pipeline, allowedCollections)).toThrow(PipelineGuardError);
    }
    expect(() => assertReadOnlyPipeline({ $match: {} }, allowedCollections)).toThrow(PipelineGuardError);
  });

  it('should refuse the operators that turn data into field names, even nested', () => {
    const forbidden = [
      { $replaceRoot: { newRoot: { $arrayToObject: [[{ k: '$comment', v: 1 }]] } } },
      { $addFields: { a: { $setField: { field: '$comment', input: '$$ROOT', value: 1 } } } },
      { $project: { a: { $map: { input: '$list', in: { $arrayToObject: [[{ k: '$$this', v: 1 }]] } } } } },
    ];

    for (const stage of forbidden) {
      expect(() => assertReadOnlyPipeline([stage], allowedCollections)).toThrow(PipelineGuardError);
    }
  });

  it('should refuse server-side javascript, even nested', () => {
    const forbidden = [
      { $match: { $where: 'sleep(1000)' } },
      { $match: { $and: [{ a: { $function: { body: 'x', args: [], lang: 'js' } } }] } },
      { $match: { $expr: { $function: { body: 'x', args: [], lang: 'js' } } } },
      { $addFields: { a: { $accumulator: { init: 'x' } } } },
    ];

    for (const stage of forbidden) {
      expect(() => assertReadOnlyPipeline([stage], allowedCollections)).toThrow(PipelineGuardError);
    }
  });
});
