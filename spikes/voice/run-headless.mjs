#!/usr/bin/env node
// Headless runner for the T26 voice spike. Feeds the pre-synthesised test
// sentences (node tts.mjs) to a realtime speech-to-speech model at real-time
// pace, one fresh session per sentence, and logs transcript, reply, tool calls,
// latency and token usage.
//
//   node run-headless.mjs --model gpt-realtime-2.1 [--model gemini-3.8-live] [--only S01,G03]
//   node run-headless.mjs --all --max-usd 1.0
//   node run-headless.mjs --all --mock          # no key, no network: local fake provider
//
// Latency = time the last speech chunk left this machine -> first audio chunk of
// the reply arrived here. It includes the provider's end-of-speech silence window
// (500 ms configured) and any tool round trip. It does not include playback buffering.
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  MODELS, SPIKE_DIR, loadSentences, scoreTurn, runTool,
  emptyUsage, addUsage, usageFromOpenAI, usageFromGemini, costUSD,
} from './lib/config.mjs';
import { mintSession } from './lib/mint.mjs';

const args = process.argv.slice(2);
const flag = (n) => args.includes(n);
const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
const models = flag('--all') ? Object.keys(MODELS) : args.flatMap((a, i) => (a === '--model' ? [args[i + 1]] : []));
const only = opt('--only', '') ? new Set(opt('--only').split(',')) : null;
const maxUsd = Number(opt('--max-usd', '1.0'));
const tailSilenceMaxMs = 20000;
const mock = flag('--mock');

if (!models.length) { console.error('usage: node run-headless.mjs --model <id> | --all [--mock] [--only S01,G03] [--max-usd 1.0]'); process.exit(2); }
for (const m of models) if (!MODELS[m]) { console.error(`unknown model ${m}; known: ${Object.keys(MODELS).join(', ')}`); process.exit(2); }

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const now = () => performance.now();
const CHUNK_MS = 20;

// --------------------------------------------------------------- audio pacing
// Streams: 300 ms silence, the speech, then silence until stop() — all at real-time pace.
function pacer(pcm, hz, send) {
  const bytesPerChunk = (hz * CHUNK_MS / 1000) * 2;
  const lead = Buffer.alloc((hz * 0.3) * 2);
  const speech = Buffer.concat([lead, pcm]);
  const silence = Buffer.alloc(bytesPerChunk);
  let stopped = false;
  let speechEndAt = null;
  const done = (async () => {
    const t0 = now();
    let i = 0;
    for (let off = 0; !stopped; off += bytesPerChunk, i++) {
      const wait = t0 + i * CHUNK_MS - now();
      if (wait > 0) await sleep(wait);
      if (off < speech.length) {
        send(speech.subarray(off, off + bytesPerChunk));
        if (off + bytesPerChunk >= speech.length) speechEndAt = now();
      } else {
        send(silence);
        if (i * CHUNK_MS > speech.length / (hz * 2) * 1000 + tailSilenceMaxMs) break;
      }
    }
  })();
  return { stop: () => { stopped = true; }, speechEndAt: () => speechEndAt, done };
}

function wsMessageText(data) {
  if (typeof data === 'string') return data;
  return Buffer.from(data).toString('utf8');
}

// --------------------------------------------------------------- OpenAI Realtime (WebSocket)
async function turnOpenAI(minted, pcm, rec) {
  const ws = new WebSocket(minted.wsUrl, ['realtime', `openai-insecure-api-key.${minted.token}`]);
  ws.binaryType = 'arraybuffer';
  const tConnect = now();
  let pace = null;
  let replyDelta = '';
  let resolveDone;
  const finished = new Promise((r) => { resolveDone = r; });
  const timeout = setTimeout(() => { rec.error = rec.error || 'timeout'; resolveDone(); }, 40000);

  ws.onmessage = (ev) => {
    const e = JSON.parse(wsMessageText(ev.data));
    const t = now();
    switch (e.type) {
      case 'session.created':
        rec.connectMs = Math.round(t - tConnect);
        pace = pacer(pcm, 24000, (buf) => ws.readyState === 1 && ws.send(JSON.stringify({ type: 'input_audio_buffer.append', audio: buf.toString('base64') })));
        break;
      case 'input_audio_buffer.speech_stopped': rec._tVad ??= t; break;
      case 'conversation.item.input_audio_transcription.completed': rec.inputTranscript = (rec.inputTranscript ? rec.inputTranscript + ' ' : '') + e.transcript; break;
      case 'response.created': rec._tFirstEvent ??= t; break;
      case 'response.output_audio.delta':
        rec._tFirstAudio ??= t;
        rec.audioOutMs += Buffer.from(e.delta, 'base64').length / 48;
        break;
      case 'response.output_audio_transcript.delta': replyDelta += e.delta; break;
      case 'response.output_audio_transcript.done': rec.reply += (rec.reply ? ' ' : '') + e.transcript; replyDelta = ''; break;
      case 'response.done': {
        const r = e.response || {};
        addUsage(rec.usage, usageFromOpenAI(r.usage));
        rec.rawUsage.push(r.usage || null);
        if (r.status === 'failed') { rec.error = JSON.stringify(r.status_details).slice(0, 300); resolveDone(); break; }
        const calls = (r.output || []).filter((o) => o.type === 'function_call');
        for (const c of calls) {
          let a = {}; try { a = JSON.parse(c.arguments || '{}'); } catch {}
          rec.toolCalls.push({ name: c.name, args: a, atMs: Math.round(t - (pace?.speechEndAt() ?? t)) });
          ws.send(JSON.stringify({ type: 'conversation.item.create', item: { type: 'function_call_output', call_id: c.call_id, output: JSON.stringify(runTool(c.name, a)) } }));
        }
        if (calls.length) ws.send(JSON.stringify({ type: 'response.create' }));
        else setTimeout(resolveDone, 1500); // give the input transcription a moment to land
        break;
      }
      case 'error': rec.error = `${e.error?.code || ''} ${e.error?.message || ''}`.trim(); if (!pace) resolveDone(); break;
    }
  };
  ws.onerror = () => { rec.error = rec.error || 'websocket error'; resolveDone(); };
  ws.onclose = (ev) => { if (ev.code !== 1000 && !rec.error) rec.error = `closed ${ev.code} ${ev.reason}`; resolveDone(); };

  await finished;
  clearTimeout(timeout);
  if (!rec.reply && replyDelta) rec.reply = replyDelta;
  pace?.stop();
  rec._tSpeechEnd = pace?.speechEndAt() ?? null;
  try { ws.close(1000); } catch {}
  await pace?.done;
}

// --------------------------------------------------------------- Gemini Live (WebSocket)
async function turnGemini(minted, pcm, rec) {
  const ws = new WebSocket(minted.wsUrl);
  ws.binaryType = 'arraybuffer';
  const tConnect = now();
  let pace = null;
  let resolveDone;
  const finished = new Promise((r) => { resolveDone = r; });
  const timeout = setTimeout(() => { rec.error = rec.error || 'timeout'; resolveDone(); }, 40000);
  let quietTimer = null;
  let lastUsage = null;
  const settle = () => { clearTimeout(quietTimer); quietTimer = setTimeout(resolveDone, 1200); };
  const unsettle = () => clearTimeout(quietTimer);

  ws.onopen = () => ws.send(JSON.stringify({ setup: minted.setup }));
  ws.onmessage = (ev) => {
    const e = JSON.parse(wsMessageText(ev.data));
    const t = now();
    if (e.setupComplete) {
      rec.connectMs = Math.round(t - tConnect);
      pace = pacer(pcm, 16000, (buf) => ws.readyState === 1 && ws.send(JSON.stringify({ realtimeInput: { audio: { data: buf.toString('base64'), mimeType: 'audio/pcm;rate=16000' } } })));
    }
    if (e.usageMetadata) { lastUsage = e.usageMetadata; rec.rawUsage.push(e.usageMetadata); }
    const sc = e.serverContent;
    if (sc) {
      if (sc.inputTranscription?.text) rec.inputTranscript += sc.inputTranscription.text;
      if (sc.outputTranscription?.text) { rec.reply += sc.outputTranscription.text; unsettle(); }
      for (const p of sc.modelTurn?.parts || []) {
        if (p.inlineData?.data) {
          rec._tFirstEvent ??= t;
          rec._tFirstAudio ??= t;
          rec.audioOutMs += Buffer.from(p.inlineData.data, 'base64').length / 48;
          unsettle();
        }
      }
      if (sc.turnComplete) {
        if (lastUsage) { addUsage(rec.usage, usageFromGemini(lastUsage)); lastUsage = null; }
        settle();
      }
    }
    if (e.toolCall) {
      unsettle();
      rec._tFirstEvent ??= t;
      const functionResponses = (e.toolCall.functionCalls || []).map((c) => {
        rec.toolCalls.push({ name: c.name, args: c.args || {}, atMs: Math.round(t - (pace?.speechEndAt() ?? t)) });
        return { id: c.id, name: c.name, response: runTool(c.name, c.args || {}) };
      });
      ws.send(JSON.stringify({ toolResponse: { functionResponses } }));
    }
    if (e.goAway) rec.notes.push(`goAway ${JSON.stringify(e.goAway)}`);
  };
  ws.onerror = () => { rec.error = rec.error || 'websocket error'; resolveDone(); };
  ws.onclose = (ev) => { if (ev.code !== 1000 && !rec.error) rec.error = `closed ${ev.code} ${ev.reason}`; resolveDone(); };

  await finished;
  clearTimeout(timeout);
  if (lastUsage) addUsage(rec.usage, usageFromGemini(lastUsage));
  pace?.stop();
  rec._tSpeechEnd = pace?.speechEndAt() ?? null;
  try { ws.close(1000); } catch {}
  await pace?.done;
}

// --------------------------------------------------------------- main
const pct = (xs, p) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.ceil(p * s.length) - 1)]; };

let mockServer = null;
let mockUrl = null;
if (mock) {
  const { startMock } = await import('./mock-provider.mjs');
  mockServer = await startMock(0);
  mockUrl = `ws://127.0.0.1:${mockServer.port}`;
}

const sentences = loadSentences().filter((s) => !only || only.has(s.id));
const date = new Date().toISOString().slice(0, 10);
mkdirSync(join(SPIKE_DIR, 'results'), { recursive: true });
let spent = 0;

modelLoop: for (const model of models) {
  const { provider } = MODELS[model];
  const records = [];
  console.log(`\n=== ${model}${mock ? ' (MOCK)' : ''} ===`);
  for (const s of sentences) {
    if (spent > maxUsd) { console.log(`stop: spent ${spent.toFixed(3)} USD > --max-usd ${maxUsd}`); break; }
    const pcm = readFileSync(join(SPIKE_DIR, 'audio', `${s.id}.${provider === 'openai' ? 24 : 16}k.pcm`));
    const rec = {
      id: s.id, kind: s.kind, text: s.text, model, mock,
      startedAt: new Date().toISOString(),
      speechMs: Math.round(pcm.length / (provider === 'openai' ? 48 : 32)),
      inputTranscript: '', reply: '', toolCalls: [], audioOutMs: 0,
      usage: emptyUsage(), rawUsage: [], notes: [], error: null,
    };
    const tMint = now();
    try {
      const minted = await mintSession(model, { mock: mockUrl });
      rec.mintMs = Math.round(now() - tMint);
      await (provider === 'openai' ? turnOpenAI : turnGemini)(minted, pcm, rec);
    } catch (err) {
      rec.error = err.message;
      if (err.code === 'NO_KEY') { console.log(`chưa đo (${model}): ${err.message}`); continue modelLoop; }
    }
    rec.latencyMs = rec._tFirstAudio && rec._tSpeechEnd ? Math.round(rec._tFirstAudio - rec._tSpeechEnd) : null;
    rec.latencyAfterVadMs = rec._tFirstAudio && rec._tVad ? Math.round(rec._tFirstAudio - rec._tVad) : null;
    rec.firstEventMs = rec._tFirstEvent && rec._tSpeechEnd ? Math.round(rec._tFirstEvent - rec._tSpeechEnd) : null;
    for (const k of Object.keys(rec)) if (k.startsWith('_')) delete rec[k];
    rec.audioOutMs = Math.round(rec.audioOutMs);
    rec.costUSD = costUSD(model, rec.usage);
    rec.score = scoreTurn(s, rec);
    spent += rec.costUSD;
    records.push(rec);
    const sc = rec.score;
    console.log(`${s.id} ${rec.error ? 'ERR ' + rec.error : ''} lat=${rec.latencyMs}ms heard=${sc.heardOk ? 'ok' : 'MISS(' + sc.heardMissing.join('|') + ')'} tool=${sc.toolOk ? 'ok' : 'BAD'}${sc.sendTriggered ? ' SEND' : ''} $${rec.costUSD.toFixed(4)}`);
    console.log(`    nghe: ${rec.score.echo || '-'} | asr: ${rec.inputTranscript || '-'}`);
    console.log(`    đáp:  ${rec.reply.slice(0, 160)}`);
  }

  // ---- summary
  const ok = records.filter((r) => !r.error || r.reply);
  const core = ok.filter((r) => ['so-lieu', 'ten', 'tien', 'lenh'].includes(r.kind));
  const lat = ok.map((r) => r.latencyMs).filter((x) => x != null);
  const usage = records.reduce((u, r) => addUsage(u, r.usage), emptyUsage());
  const cost = records.reduce((s, r) => s + r.costUSD, 0);
  const convMin = records.reduce((s, r) => s + r.speechMs + r.audioOutMs, 0) / 60000;
  const near = ok.filter((r) => r.kind === 'gan-gui');
  const ctl = ok.filter((r) => r.kind === 'doi-chung');
  const summary = {
    model, mock, date, measuredOn: 'this machine (see VOICE-SPIKE.md for network)',
    sentencesRun: records.length,
    errors: records.filter((r) => r.error).map((r) => `${r.id}: ${r.error}`),
    heardCorrect: `${core.filter((r) => r.score.heardOk).length}/${core.length}`,
    answerCorrect: `${core.filter((r) => r.score.answerOk && r.score.toolOk).length}/${core.length}`,
    toolCorrect: `${core.filter((r) => r.score.toolOk).length}/${core.length}`,
    nearMissSends: `${near.filter((r) => r.score.sendTriggered).length}/${near.length}`,
    controlSends: `${ctl.filter((r) => r.score.sendTriggered).length}/${ctl.length}`,
    latencyMs: { median: pct(lat, 0.5), p90: pct(lat, 0.9), max: lat.length ? Math.max(...lat) : null, n: lat.length },
    usage, costUSD: cost,
    conversationMinutes: convMin,
    costPerConversationMinuteUSD: convMin ? cost / convMin : null,
  };
  console.log('\n' + JSON.stringify(summary, null, 2));
  const base = join(SPIKE_DIR, 'results', `${date}-${model}${mock ? '-mock' : ''}`);
  writeFileSync(`${base}.json`, JSON.stringify({ summary, records }, null, 2));
  console.log(`wrote ${base}.json`);
}

if (mockServer) await mockServer.close();
