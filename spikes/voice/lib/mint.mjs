// Mints short-lived keys so the real API key never reaches the browser.
// Endpoints per the providers' docs (checked 2026-11-27):
//   OpenAI: POST /v1/realtime/client_secrets  -> { value }  (guides/realtime-webrtc)
//   Google: POST /v1beta/auth_tokens          -> { name }   (live-api/ephemeral-tokens)
import { MODELS, loadKeys, openaiSession, geminiSetup } from './config.mjs';

const GEMINI_WS =
  'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained';

// opts: { mock?: 'ws://127.0.0.1:8788', forWebRTC?: bool, vad?: 'auto'|'none', echo?: bool }
export async function mintSession(model, opts = {}) {
  const m = MODELS[model];
  if (!m) throw new Error(`unknown model ${model}`);
  const vad = opts.vad || 'auto';
  const echo = opts.echo !== false;

  if (opts.mock) {
    const base = opts.mock.replace(/\/$/, '');
    return m.provider === 'openai'
      ? { provider: 'openai', model, mock: true, token: 'mock-ephemeral', session: openaiSession(model, { forWebRTC: opts.forWebRTC, vad, echo }),
          wsUrl: `${base}/openai?model=${encodeURIComponent(model)}`, webrtcUrl: null }
      : { provider: 'gemini', model, mock: true, token: 'mock-ephemeral', setup: geminiSetup(model, { vad, echo }),
          wsUrl: `${base}/gemini?access_token=mock-ephemeral` };
  }

  const keys = loadKeys();
  if (m.provider === 'openai') {
    if (!keys.openai) throw Object.assign(new Error('OPENAI_API_KEY is not set'), { code: 'NO_KEY' });
    const session = openaiSession(model, { forWebRTC: opts.forWebRTC, vad, echo });
    const r = await fetch('https://api.openai.com/v1/realtime/client_secrets', {
      method: 'POST',
      headers: { Authorization: `Bearer ${keys.openai}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ expires_after: { anchor: 'created_at', seconds: 600 }, session }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.value) throw new Error(`OpenAI client_secrets ${r.status}: ${JSON.stringify(j.error || j).slice(0, 300)}`);
    return {
      provider: 'openai', model, token: j.value, expiresAt: j.expires_at, session,
      wsUrl: `wss://api.openai.com/v1/realtime?model=${encodeURIComponent(model)}`,
      webrtcUrl: 'https://api.openai.com/v1/realtime/calls',
    };
  }

  if (!keys.gemini) throw Object.assign(new Error('GEMINI_API_KEY / GOOGLE_API_KEY is not set'), { code: 'NO_KEY' });
  const now = Date.now();
  const setup = geminiSetup(model, { vad, echo });
  const r = await fetch('https://generativelanguage.googleapis.com/v1beta/auth_tokens', {
    method: 'POST',
    headers: { 'x-goog-api-key': keys.gemini, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      uses: 1,
      expireTime: new Date(now + 30 * 60e3).toISOString(),
      newSessionExpireTime: new Date(now + 2 * 60e3).toISOString(),
      liveConnectConstraints: { model: setup.model, config: { responseModalities: ['AUDIO'] } },
    }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.name) throw new Error(`Gemini auth_tokens ${r.status}: ${JSON.stringify(j.error || j).slice(0, 300)}`);
  return {
    provider: 'gemini', model, token: j.name, setup,
    wsUrl: `${GEMINI_WS}?access_token=${encodeURIComponent(j.name)}`,
  };
}
