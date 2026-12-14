const axios = require('axios');
const Boom = require('@hapi/boom');

const ANTHROPIC_URL = 'https://api.anthropic.com/v1/messages';
const ANTHROPIC_VERSION = '2023-06-01';
const ANTHROPIC_MAX_TOKENS = 16000;
const REQUEST_TIMEOUT_MS = 90000;

const settings = () => {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new Error('ANTHROPIC_API_KEY manquante : assistant non configuré.');
  const model = process.env.ASSISTANT_LLM_MODEL;
  if (!model) throw new Error('ASSISTANT_LLM_MODEL manquante : assistant non configuré.');

  return {
    headers: { 'x-api-key': apiKey, 'anthropic-version': ANTHROPIC_VERSION },
    model,
    effort: 'low',
  };
};

const post = async (headers, body) => {
  try {
    const response = await axios.post(ANTHROPIC_URL, body, { headers, timeout: REQUEST_TIMEOUT_MS });

    return response.data;
  } catch (e) {
    if (e.response) {
      throw Boom.serverUnavailable(
        'L\'assistant est indisponible : le modèle de langage a renvoyé une erreur.',
        { status: e.response.status, body: e.response.data }
      );
    }
    if (e.code === 'ECONNABORTED') {
      throw Boom.serverUnavailable(
        'L\'assistant est indisponible : le modèle de langage a mis trop de temps à répondre.',
        { cause: e.message }
      );
    }

    throw Boom.serverUnavailable(
      'L\'assistant est indisponible : le modèle de langage est injoignable.',
      { cause: e.message }
    );
  }
};

exports.chat = async ({ system, messages, tools }) => {
  const { headers, model, effort } = settings();

  const data = await post(headers, {
    model,
    max_tokens: ANTHROPIC_MAX_TOKENS,
    cache_control: { type: 'ephemeral' },
    system,
    messages,
    tools,
    output_config: { effort },
  });

  const blocks = data.content || [];

  return {
    blocks,
    text: blocks.filter(block => block.type === 'text').map(block => block.text).join(''),
    toolUses: blocks.filter(block => block.type === 'tool_use'),
    stopReason: data.stop_reason,
  };
};
