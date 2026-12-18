/**
 * LLM providers. The app never talks to a provider directly — only this
 * server does, using LLM_API_KEY / LLM_PROVIDER / LLM_MODEL from the env.
 *
 * Providers are non-streaming: the server receives the full completion and
 * emits it to the client as chunked `delta` frames, so the UX stays smooth.
 */

const DEFAULT_MODELS = {
  openai: 'gpt-4o-mini',
  anthropic: 'claude-sonnet-4-20250514',
  xai: 'grok-3-mini',
};

function endpointFor(config) {
  const { provider, baseUrl } = config;
  if (provider === 'anthropic') {
    return baseUrl || 'https://api.anthropic.com/v1/messages';
  }
  if (provider === 'xai') {
    return baseUrl || 'https://api.x.ai/v1/chat/completions';
  }
  return baseUrl || 'https://api.openai.com/v1/chat/completions';
}

/**
 * @returns {Promise<string>} assistant text
 * @throws when misconfigured or the provider errors
 */
export async function complete(config, { system, prompt }) {
  const { provider, apiKey, model } = config;
  if (provider === 'mock' || !apiKey) {
    throw new Error('LLM provider not configured');
  }
  const modelName = model || DEFAULT_MODELS[provider] || DEFAULT_MODELS.openai;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 60_000);
  try {
    if (provider === 'anthropic') {
      const res = await fetch(endpointFor(config), {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: modelName,
          max_tokens: 1024,
          system,
          messages: [{ role: 'user', content: prompt }],
        }),
      });
      if (!res.ok) throw new Error(`Anthropic error ${res.status}`);
      const json = await res.json();
      return (json.content?.[0]?.text ?? '').trim();
    }

    // OpenAI-compatible (openai + xai)
    const res = await fetch(endpointFor(config), {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: modelName,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: prompt },
        ],
      }),
    });
    if (!res.ok) throw new Error(`Provider error ${res.status}`);
    const json = await res.json();
    return (json.choices?.[0]?.message?.content ?? '').trim();
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Speech-to-text via an OpenAI-compatible `/audio/transcriptions` endpoint.
 * @param {{provider:string, apiKey:string, baseUrl:string}} config
 * @param {{buffer: Buffer, filename: string, mimetype: string}} audio
 */
export async function transcribe(config, { buffer, filename, mimetype }) {
  if (config.provider === 'mock' || !config.apiKey) {
    const err = new Error('Transcription not configured — set LLM_API_KEY with an OpenAI-compatible provider');
    err.status = 400;
    throw err;
  }
  const base = config.baseUrl
    ? config.baseUrl.replace(/\/chat\/completions$/, '')
    : config.provider === 'anthropic'
      ? null
      : config.provider === 'xai'
        ? 'https://api.x.ai/v1'
        : 'https://api.openai.com/v1';
  if (!base) {
    const err = new Error('Transcription is not supported by the anthropic provider');
    err.status = 400;
    throw err;
  }
  const form = new FormData();
  form.append('file', new Blob([buffer], { type: mimetype || 'audio/m4a' }), filename || 'dictation.m4a');
  form.append('model', 'whisper-1');
  const res = await fetch(`${base}/audio/transcriptions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${config.apiKey}` },
    body: form,
  });
  if (!res.ok) throw Object.assign(new Error(`Transcription failed (${res.status})`), { status: 502 });
  const json = await res.json();
  return { text: json.text ?? '' };
}
