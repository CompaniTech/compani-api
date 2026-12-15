const { YYYY_MM_DD } = require('../constants');
const { CompaniDate } = require('../dates/companiDates');
const { EncryptionKeyError } = require('./decryption');
const Glossary = require('./glossary');
const { createMasker } = require('./masking');
const { MAX_ROWS, idsIn, isPipelineError, runPipeline, testPipeline } = require('./pipeline');
const { buildAgentPrompt } = require('./prompt');
const { describeCollection, listCollections } = require('./schemaDescription');
const { TOOLS, ToolInputError } = require('./tools');

const DEFAULT_MAX_TURNS = 12;
const MAX_DURATION_MS = 120000;

const info = (message) => {
  // eslint-disable-next-line no-console
  console.log(`[assistant] ${message}`);
};

const emptyReplyError = reply => (reply.stopReason === 'max_tokens'
  ? 'La question est trop complexe pour une seule réponse : reformulez-la ou découpez-la en plusieurs questions.'
  : 'L\'assistant n\'a pas pu répondre à cette question.');

const parsePipeline = (pipeline) => {
  if (typeof pipeline !== 'string') return pipeline;

  try {
    return JSON.parse(pipeline);
  } catch (e) {
    throw new ToolInputError(
      `pipeline est une chaîne de texte qui n'est pas du JSON valide (${e.message}) : accolades ou crochets mal `
      + 'équilibrés ? Envoie un tableau JSON d\'étapes, pas une chaîne.'
    );
  }
};

const createToolRunner = ({ db, allowedIds, masker }) => async (call) => {
  const input = masker.unmaskDeep(call.input);
  const args = { ...input, pipeline: parsePipeline(input.pipeline) };

  if (call.name === 'list_collections') return { content: listCollections() };
  if (call.name === 'describe_collection') return { content: describeCollection(args.name) };
  if (call.name === 'test_pipeline') {
    return { content: JSON.stringify(await testPipeline(db, args.collection, args.pipeline, allowedIds)) };
  }
  if (call.name === 'submit_pipeline') {
    const { documents, truncated } = await runPipeline(db, args.collection, args.pipeline, allowedIds);
    const spec = {
      operation: 'pipeline',
      collection: args.collection,
      pipeline: args.pipeline,
      ...truncated && { limit: MAX_ROWS },
    };

    return { content: 'Pipeline exécuté.', final: { spec, result: { documents, scope: args.scope || '' } } };
  }

  throw new ToolInputError(`Outil inconnu : ${call.name}`);
};

exports.askWithAgent = async ({ question, deps }) => {
  const { llm, db } = deps;
  const startedAt = Date.now();
  const maxTurns = Number(process.env.ASSISTANT_AGENT_MAX_TURNS) || DEFAULT_MAX_TURNS;
  info('agent démarré');
  const finish = (response, turns) => {
    const outcome = response.ok ? 'pipeline exécuté' : `refusé (${response.error})`;
    info(`agent terminé en ${turns} tour(s), ${((Date.now() - startedAt) / 1000).toFixed(0)} s : ${outcome}`);

    return response;
  };

  const masker = createMasker();
  const runTool = createToolRunner({ db, allowedIds: idsIn(question), masker });
  const system = buildAgentPrompt(await Glossary.getGlossary(), CompaniDate().format(YYYY_MM_DD));
  const messages = [{ role: 'user', content: masker.mask(question) }];

  for (let turn = 1; turn <= maxTurns; turn += 1) {
    if (Date.now() - startedAt > MAX_DURATION_MS) {
      const error = 'L\'assistant n\'a pas pu répondre dans le temps imparti : reformulez ou précisez la question.';

      return finish({ ok: false, error }, turn - 1);
    }

    const reply = await llm.chat({ system, messages, tools: TOOLS });
    messages.push({ role: 'assistant', content: reply.blocks });

    if (!reply.toolUses.length) {
      if (!reply.text) {
        const types = reply.blocks.map(block => block.type).join(', ') || 'aucun';
        info(`réponse vide au tour ${turn} : stop_reason=${reply.stopReason}, blocs=${types}`);
      }

      const error = masker.unmaskDeep(reply.text) || emptyReplyError(reply);

      return finish({ ok: false, error }, turn);
    }

    const toolResults = [];
    for (const call of reply.toolUses) {
      let outcome;
      try {
        outcome = await runTool(call);
      } catch (e) {
        if (e instanceof EncryptionKeyError) return finish({ ok: false, error: e.message }, turn);
        if (!isPipelineError(e)) throw e;
        outcome = { content: masker.mask(`ERREUR : ${e.message}`), isError: true };
      }

      if (outcome.final) return finish({ ok: true, ...outcome.final }, turn);

      toolResults.push({
        type: 'tool_result',
        tool_use_id: call.id,
        content: outcome.content,
        ...outcome.isError && { is_error: true },
      });
    }

    messages.push({ role: 'user', content: toolResults });
  }

  const error = `L'assistant n'a pas trouvé de requête valide en ${maxTurns} étapes : reformulez ou précisez.`;

  return finish({ ok: false, error }, maxTurns);
};
