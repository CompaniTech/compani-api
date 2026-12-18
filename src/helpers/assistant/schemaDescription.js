const config = require('./config');
const { ToolInputError } = require('./tools');

const describeField = (name, def) => {
  const list = def.array ? ' (liste)' : '';
  const type = def.ref ? `→ ${def.ref}${list}` : `${def.type}${list}`;
  const details = [def.enum && `valeurs : ${def.enum.join(', ')}`, def.encrypted && 'chiffré'].filter(Boolean);

  return `  - ${name} (${type})${details.length ? ` [${details.join(' ; ')}]` : ''} : ${def.description}`;
};

const describeRelation = (name, def) => `  - ${name} : $lookup {from: "${def.to}", localField: "${def.localField}", `
  + `foreignField: "${def.foreignField}"} : ${def.description}`;

const referencesOf = fields => Object.entries(fields)
  .filter(([, def]) => def.ref && !def.secret)
  .map(([field, def]) => `${field}→${def.ref}${def.array ? '[]' : ''}`);

exports.listCollections = () => Object.entries(config.collections).flatMap(([name, col]) => {
  const refs = referencesOf(col.fields);
  const arrays = Object.entries(col.arrays || {})
    .map(([array, def]) => ({ array, refs: referencesOf(def.fields) }))
    .filter(({ refs: arrayRefs }) => arrayRefs.length)
    .map(({ array, refs: arrayRefs }) => `${array}[]{${arrayRefs.join(', ')}}`);
  const inverses = Object.entries(col.relations || {}).map(([relation, def]) => `${relation}⇐${def.to}`);

  return [
    `${name} : ${col.description}`,
    ...refs.length ? [`   refs : ${refs.join(', ')}`] : [],
    ...arrays.length ? [`   tableaux : ${arrays.join(', ')}`] : [],
    ...inverses.length ? [`   inverses : ${inverses.join(', ')}`] : [],
  ];
}).join('\n');

exports.describeCollection = (name) => {
  const col = config.collections[name];
  if (!col) {
    throw new ToolInputError(
      `Collection inconnue : ${name}. Collections : ${Object.keys(config.collections).join(', ')}`
    );
  }

  const fields = Object.entries(col.fields)
    .filter(([, def]) => !def.secret)
    .map(([field, def]) => describeField(field, def));
  const arrays = Object.entries(col.arrays || {}).flatMap(([array, def]) => [
    `Tableau de sous-documents "${array}" : ${def.description}`,
    ...Object.entries(def.fields)
      .map(([field, fieldDef]) => `  ${describeField(`${array}.${field}`, fieldDef)}`),
  ]);
  const relations = Object.entries(col.relations || {}).map(([relation, def]) => describeRelation(relation, def));

  return [
    `Collection ${name} : ${col.description}`,
    'Champs :',
    ...fields,
    ...arrays,
    ...relations.length
      ? ['Relations inverses (à joindre par $lookup, ce ne sont pas des champs de cette collection) :', ...relations]
      : [],
  ].join('\n');
};
