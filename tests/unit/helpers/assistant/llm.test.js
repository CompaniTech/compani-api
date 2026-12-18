/* eslint-disable max-len */
const sinon = require('sinon');
const { expect } = require('expect');
const axios = require('axios');
const LlmHelper = require('../../../../src/helpers/assistant/llm');

describe('llm chat', () => {
  let axiosPost;
  let previousEnv;
  const tools = [{ name: 'test_pipeline', description: 'Teste', input_schema: { type: 'object', properties: {} } }];
  const messages = [
    { role: 'user', content: 'question' },
    { role: 'assistant', content: [{ type: 'thinking', thinking: '', signature: 's' }, { type: 'tool_use', id: 't1', name: 'a', input: { x: 1 } }] },
    { role: 'user', content: [{ type: 'tool_result', tool_use_id: 't1', content: 'r1' }] },
  ];
  const chat = () => LlmHelper.chat({ system: 'regles', messages, tools });

  beforeEach(() => {
    previousEnv = {
      ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY,
      ASSISTANT_LLM_MODEL: process.env.ASSISTANT_LLM_MODEL,
      ASSISTANT_LLM_EFFORT: process.env.ASSISTANT_LLM_EFFORT,
    };
    process.env.ANTHROPIC_API_KEY = 'cle-de-test';
    process.env.ASSISTANT_LLM_MODEL = 'claude-test';
    delete process.env.ASSISTANT_LLM_EFFORT;
    axiosPost = sinon.stub(axios, 'post');
  });
  afterEach(() => {
    axiosPost.restore();
    for (const [key, value] of Object.entries(previousEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  it('should send the conversation and the tools to Claude, and return the blocks, the text and the tool calls', async () => {
    const blocks = [{ type: 'text', text: 'Je teste' }, { type: 'tool_use', id: 'toolu_1', name: 'test_pipeline', input: { collection: 'courses' } }];
    axiosPost.resolves({ data: { content: blocks, stop_reason: 'tool_use' } });

    const result = await chat();

    expect(result).toEqual({ blocks, text: 'Je teste', toolUses: [blocks[1]], stopReason: 'tool_use' });
    const [url, body, options] = axiosPost.getCall(0).args;
    expect(url).toBe('https://api.anthropic.com/v1/messages');
    expect(options).toEqual({
      headers: { 'x-api-key': 'cle-de-test', 'anthropic-version': '2023-06-01' },
      timeout: 90000,
    });
    expect(body).toEqual({
      model: 'claude-test',
      max_tokens: 16000,
      cache_control: { type: 'ephemeral' },
      system: 'regles',
      messages,
      tools,
      output_config: { effort: 'low' },
    });
  });

  it('should refuse to call Claude without a key or a model', async () => {
    delete process.env.ANTHROPIC_API_KEY;
    try {
      await chat();
      expect(true).toBe(false);
    } catch (e) {
      expect(e.message).toMatch(/ANTHROPIC_API_KEY manquante/);
    }

    process.env.ANTHROPIC_API_KEY = 'cle-de-test';
    delete process.env.ASSISTANT_LLM_MODEL;
    try {
      await chat();
      expect(true).toBe(false);
    } catch (e) {
      expect(e.message).toMatch(/ASSISTANT_LLM_MODEL manquante/);
      sinon.assert.notCalled(axiosPost);
    }
  });

  const unavailable = [
    {
      case: 'answers with an error',
      error: { response: { status: 500, data: 'boom' } },
      message: /le modèle de langage a renvoyé une erreur/,
      data: { status: 500, body: 'boom' },
    },
    {
      case: 'can not be reached',
      error: new Error('connect ECONNREFUSED'),
      message: /injoignable/,
      data: { cause: 'connect ECONNREFUSED' },
    },
    {
      case: 'takes too long to answer',
      error: Object.assign(new Error('timeout of 90000ms exceeded'), { code: 'ECONNABORTED' }),
      message: /a mis trop de temps à répondre/,
      data: { cause: 'timeout of 90000ms exceeded' },
    },
  ];
  unavailable.forEach((test) => {
    it(`should return a 503 when Claude ${test.case}`, async () => {
      axiosPost.rejects(test.error);

      try {
        await chat();
        expect(true).toBe(false);
      } catch (e) {
        expect(e.output.statusCode).toBe(503);
        expect(e.message).toMatch(test.message);
        expect(e.data).toEqual(test.data);
      }
    });
  });
});
