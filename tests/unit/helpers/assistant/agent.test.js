/* eslint-disable max-len */
const sinon = require('sinon');
const { expect } = require('expect');
const { MongoServerError } = require('mongodb');
const Glossary = require('../../../../src/helpers/assistant/glossary');
const { askWithAgent } = require('../../../../src/helpers/assistant/agent');

const call = (name, input, id = `id_${name}`) => ({ type: 'tool_use', id, name, input });
const reply = (...toolUses) => ({ blocks: toolUses, text: '', toolUses });
const text = content => ({ blocks: [{ type: 'text', text: content }], text: content, toolUses: [] });

describe('askWithAgent', () => {
  let chat;
  let aggregate;
  let db;
  let previousMaxTurns;
  let log;

  beforeEach(() => {
    previousMaxTurns = process.env.ASSISTANT_AGENT_MAX_TURNS;
    log = sinon.stub(console, 'log');
    chat = sinon.stub();
    aggregate = sinon.stub().callsFake(() => ({ toArray: sinon.stub().resolves([{ n: 2 }]) }));
    db = { collection: sinon.stub().returns({ aggregate }) };
  });
  afterEach(() => {
    log.restore();
    if (previousMaxTurns === undefined) delete process.env.ASSISTANT_AGENT_MAX_TURNS;
    else process.env.ASSISTANT_AGENT_MAX_TURNS = previousMaxTurns;
  });

  const run = question => askWithAgent({ question, deps: { llm: { chat }, db } });

  it('should explore the schema, test the pipeline, then run the submitted one for the user', async () => {
    const pipeline = [{ $match: { type: 'single' } }, { $project: { type: 1 } }];
    chat.onCall(0).resolves(reply(call('list_collections', {})));
    chat.onCall(1).resolves(reply(call('describe_collection', { name: 'courses' })));
    chat.onCall(2).resolves(reply(call('test_pipeline', { collection: 'courses', pipeline })));
    chat.onCall(3).resolves(reply(call('submit_pipeline', { collection: 'courses', pipeline: JSON.stringify(pipeline), scope: 'Formations individuelles.' })));

    const result = await run('formations individuelles');

    expect(result.ok).toBe(true);
    expect(log.getCall(0).args[0]).toBe('[assistant] agent démarré');
    expect(log.getCall(1).args[0]).toMatch(/^\[assistant\] agent terminé en 4 tour\(s\), \d+ s : pipeline exécuté$/);
    expect(result.spec).toEqual({ operation: 'pipeline', collection: 'courses', pipeline });
    expect(result.result).toEqual({ documents: [{ n: 2 }], scope: 'Formations individuelles.' });

    const [{ system, messages, tools }] = chat.getCall(0).args;
    expect(system).toMatch(/Date du jour : \d{4}-\d{2}-\d{2}/);
    expect(messages[0]).toEqual({ role: 'user', content: 'formations individuelles' });
    expect(tools.map(tool => tool.name)).toEqual(['list_collections', 'describe_collection', 'test_pipeline', 'submit_pipeline']);
    expect(tools[3].input_schema.required).toEqual(['collection', 'pipeline', 'scope']);

    const toolResults = messages.filter(message => message.role === 'user' && Array.isArray(message.content)).flatMap(message => message.content);
    expect(toolResults.map(toolResult => toolResult.tool_use_id)).toEqual(['id_list_collections', 'id_describe_collection', 'id_test_pipeline']);
    expect(JSON.parse(toolResults[2].content)).toEqual({
      rowCount: 2,
      stageCounts: [{ stage: 1, operator: '$match', rows: 2 }, { stage: 2, operator: '$project', rows: 2 }],
      outputFields: ['n'],
    });
    expect(messages[1]).toEqual({ role: 'assistant', content: [call('list_collections', {})] });
  });

  it('should never send the email to the model, and use the real value in the pipeline', async () => {
    const pipeline = [{ $match: { 'local.email': '<EMAIL_1>' } }];
    chat.onCall(0).resolves(reply(call('submit_pipeline', { collection: 'users', pipeline })));

    const result = await run('le compte de machin@truc.com');

    expect(chat.getCall(0).args[0].messages[0].content).toBe('le compte de <EMAIL_1>');
    expect(aggregate.getCall(0).args[0][0]).toEqual({ $match: { 'local.email': 'machin@truc.com' } });
    expect(result.spec.pipeline[0].$match['local.email']).toBe('machin@truc.com');
  });

  it('should send the refusal of a tool back to the model, with the real values masked, and let it correct itself', async () => {
    chat.onCall(0).resolves(reply(call('test_pipeline', { collection: 'users', pipeline: [{ $match: { 'local.email': { $regex: 'machin@truc.com' } } }] })));
    chat.onCall(1).resolves(reply(call('describe_collection', { name: 'courses' }), call('describe_collection', { name: 'users' }, 'autre')));
    chat.onCall(2).resolves(text('Impossible avec ces données.'));

    const result = await run('le compte de machin@truc.com');

    expect(result).toEqual({ ok: false, error: 'Impossible avec ces données.' });

    const toolResults = chat.getCall(2).args[0].messages
      .filter(message => message.role === 'user' && Array.isArray(message.content))
      .flatMap(message => message.content);
    expect(toolResults.find(toolResult => toolResult.tool_use_id === 'id_test_pipeline')).toEqual({
      type: 'tool_result',
      tool_use_id: 'id_test_pipeline',
      is_error: true,
      content: expect.stringMatching(/ERREUR : \$regex est interdit/),
    });
    const described = toolResults.filter(toolResult => ['id_describe_collection', 'autre'].includes(toolResult.tool_use_id));
    expect(described[0].content).toMatch(/^Collection courses/);
    expect(described[1].content).toMatch(/^Collection users/);
    expect(chat.getCall(2).args[0].messages[4].content.map(toolResult => toolResult.tool_use_id)).toEqual(['id_describe_collection', 'autre']);
  });

  it('should tell the model where the pipeline sent as a text is not valid JSON', async () => {
    chat.onCall(0).resolves(reply(call('test_pipeline', { collection: 'courses', pipeline: '[{"$match": {}}}]' })));
    chat.onCall(1).resolves(text('Impossible.'));

    await run('une question');

    const [{ content, is_error: isError }] = chat.getCall(1).args[0].messages[2].content;
    expect(isError).toBe(true);
    expect(content).toMatch(/ERREUR : pipeline est une chaîne de texte qui n'est pas du JSON valide \(.*position 15/);
  });

  it('should give up between two turns when the question takes too long', async () => {
    const clock = sinon.useFakeTimers({ now: 0, toFake: ['Date'] });
    chat.callsFake(async () => {
      clock.tick(125000);

      return reply(call('list_collections', {}));
    });

    try {
      const result = await run('une question');

      expect(result.ok).toBe(false);
      expect(result.error).toMatch(/dans le temps imparti/);
      sinon.assert.calledOnce(chat);
    } finally {
      clock.restore();
    }
  });

  it('should send a MongoDB error back to the model like a refusal of the pipeline', async () => {
    aggregate.callsFake(() => { throw new MongoServerError({ message: 'operation exceeded time limit' }); });
    chat.onCall(0).resolves(reply(call('test_pipeline', { collection: 'courses', pipeline: [{ $match: {} }] })));
    chat.onCall(1).resolves(text('Trop long.'));

    const result = await run('une question');

    expect(result).toEqual({ ok: false, error: 'Trop long.' });
    const [{ content }] = chat.getCall(1).args[0].messages[2].content;
    expect(content).toBe('ERREUR : operation exceeded time limit');
  });

  it('should log why the model answered nothing, and say so when the answer was cut', async () => {
    chat.onCall(0).resolves({ blocks: [{ type: 'thinking', thinking: '' }], text: '', toolUses: [], stopReason: 'max_tokens' });
    chat.onCall(1).resolves({ blocks: [], text: '', toolUses: [], stopReason: 'end_turn' });

    const cut = await run('une question');
    const empty = await run('une question');

    expect(cut).toEqual({ ok: false, error: 'La question est trop complexe pour une seule réponse : reformulez-la ou découpez-la en plusieurs questions.' });
    expect(empty).toEqual({ ok: false, error: 'L\'assistant n\'a pas pu répondre à cette question.' });
    expect(log.getCall(1).args[0]).toBe('[assistant] réponse vide au tour 1 : stop_reason=max_tokens, blocs=thinking');
  });

  it('should stop after the maximum number of turns', async () => {
    process.env.ASSISTANT_AGENT_MAX_TURNS = '2';
    chat.resolves(reply(call('list_collections', {})));

    const result = await run('une question');

    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/en 2 étapes/);
    sinon.assert.calledTwice(chat);
  });

  it('should return the error of the encryption key, and not catch a bug', async () => {
    chat.resolves(reply(call('submit_pipeline', { collection: 'users', pipeline: [{ $match: {} }] })));
    aggregate.callsFake(() => ({ toArray: sinon.stub().resolves([{ phone: '00000000000000000000000000000000:abcd' }]) }));
    const previousKey = process.env.ENCRYPTION_KEY;
    delete process.env.ENCRYPTION_KEY;

    const keyError = await run('les téléphones');
    if (previousKey !== undefined) process.env.ENCRYPTION_KEY = previousKey;
    expect(keyError).toEqual({ ok: false, error: 'ENCRYPTION_KEY manquante : impossible de déchiffrer les champs chiffrés.' });

    aggregate.callsFake(() => { throw new TypeError('bug'); });
    try {
      await run('une question');
      expect(true).toBe(false);
    } catch (e) {
      expect(e).toBeInstanceOf(TypeError);
    }
  });

  it('should put the glossary in the system prompt of the question', async () => {
    const getGlossary = sinon.stub(Glossary, 'getGlossary').resolves('- **mot** : sens');
    chat.onCall(0).resolves(text('Impossible.'));

    await run('une question');

    expect(chat.getCall(0).args[0].system).toMatch(/Vocabulaire métier :\n- \*\*mot\*\* : sens\n/);
    getGlossary.restore();
  });
});
