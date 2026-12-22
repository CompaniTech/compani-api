/* eslint-disable max-len */
class ToolInputError extends Error {}

const pipelineSchema = {
  type: 'object',
  properties: {
    collection: { type: 'string', description: 'Collection de départ' },
    pipeline: { type: 'array', items: { type: 'object' }, description: 'Étapes du pipeline d\'agrégation : un TABLEAU JSON d\'objets (jamais une chaîne de texte)' },
  },
  required: ['collection', 'pipeline'],
};

const submitSchema = {
  ...pipelineSchema,
  properties: {
    ...pipelineSchema.properties,
    scope: {
      type: 'string',
      description: 'UNE phrase pour l\'utilisateur : ce que contient le résultat (périmètre, filtres appliqués) et, s\'il y en a, '
        + 'les éléments de la demande que tu n\'as pas pu fournir.',
    },
  },
  required: ['collection', 'pipeline', 'scope'],
};

const TOOLS = [
  {
    name: 'list_collections',
    description: 'Liste les collections avec leur description, leurs références (champ→collection), leurs tableaux et leurs '
      + 'relations inverses. À appeler une fois au début.',
    input_schema: { type: 'object', properties: {} },
  },
  {
    name: 'describe_collection',
    description: 'Décrit UNE collection : champs, types, valeurs possibles, références. À n\'appeler que pour les collections '
      + 'dont tu utilises les champs (jamais pour suivre toute une chaîne de références).',
    input_schema: { type: 'object', properties: { name: { type: 'string' } }, required: ['name'] },
  },
  {
    name: 'test_pipeline',
    description: 'Teste un pipeline : renvoie le nombre de lignes après les étapes qui changent leur nombre ($match, '
      + '$unwind, $group...) et à la fin, et les noms des champs de sortie (jamais les valeurs). Sert à repérer l\'étape où '
      + 'on tombe à 0. Les comptages s\'arrêtent à 10 000 : ce plafond ne limite pas le résultat de submit_pipeline, '
      + 'qui n\'est tronqué qu\'au-delà de 5 000 lignes.',
    input_schema: pipelineSchema,
  },
  {
    name: 'submit_pipeline',
    description: 'Soumet le pipeline FINAL, une fois testé. Termine la conversation : le serveur l\'exécute et affiche le '
      + 'résultat à l\'utilisateur.',
    input_schema: submitSchema,
  },
];

module.exports = { ToolInputError, TOOLS };
