// A fake realtime provider that speaks just enough of the OpenAI Realtime and
// Gemini Live WebSocket protocols to exercise the harness end to end without a
// key or network. Every number it produces is fake. Used by `--mock`.
//
//   node mock-provider.mjs 8788      # standalone, for the browser page with ?mock=1
import { WebSocketServer } from 'ws';

const rms = (buf) => {
  let s = 0;
  const n = buf.length >> 1;
  for (let i = 0; i < n; i++) { const v = buf.readInt16LE(i * 2) / 32768; s += v * v; }
  return Math.sqrt(s / Math.max(1, n));
};

// Calls onEnd() after `silenceMs` of quiet following some speech.
function vad(hz, onEnd, silenceMs = 500) {
  let spoke = false; let quietMs = 0; let fired = false;
  return (buf) => {
    if (fired) return;
    const ms = (buf.length / 2 / hz) * 1000;
    if (rms(buf) > 0.01) { spoke = true; quietMs = 0; } else if (spoke) {
      quietMs += ms;
      if (quietMs >= silenceMs) { fired = true; onEnd(); }
    }
  };
}

const fakeReply = 'Em nghe: «(mock) không có model thật». Đây là phản hồi giả.';

function openaiConn(ws) {
  const send = (o) => ws.readyState === 1 && ws.send(JSON.stringify(o));
  send({ type: 'session.created', session: {} });
  let calledTool = false;
  const respond = (withTool) => setTimeout(() => {
    send({ type: 'response.created', response: {} });
    if (withTool) {
      send({ type: 'response.done', response: { status: 'completed', output: [{ type: 'function_call', name: 'doc_hom_nay', arguments: '{}', call_id: 'call_mock' }],
        usage: { input_token_details: { text_tokens: 900, audio_tokens: 30 }, output_token_details: { text_tokens: 10, audio_tokens: 0 } } } });
      return;
    }
    const chunk = Buffer.alloc(4800).toString('base64'); // 100 ms of 24 kHz silence
    for (let i = 0; i < 10; i++) send({ type: 'response.output_audio.delta', delta: chunk });
    send({ type: 'response.output_audio_transcript.done', transcript: fakeReply });
    send({ type: 'response.done', response: { status: 'completed', output: [],
      usage: { input_token_details: { text_tokens: 1000, audio_tokens: 30, cached_tokens_details: { text_tokens: 800 } }, output_token_details: { text_tokens: 20, audio_tokens: 20 } } } });
  }, 150);
  const feed = vad(24000, () => {
    send({ type: 'input_audio_buffer.speech_stopped' });
    send({ type: 'conversation.item.input_audio_transcription.completed', transcript: '(mock asr)' });
    calledTool = true;
    respond(true);
  });
  ws.on('message', (raw) => {
    const e = JSON.parse(raw.toString());
    if (e.type === 'input_audio_buffer.append') feed(Buffer.from(e.audio, 'base64'));
    if (e.type === 'response.create' && calledTool) respond(false);
  });
}

function geminiConn(ws) {
  const send = (o) => ws.readyState === 1 && ws.send(Buffer.from(JSON.stringify(o))); // Gemini sends binary frames
  let feed = null;
  ws.on('message', (raw) => {
    const e = JSON.parse(raw.toString());
    if (e.setup) {
      send({ setupComplete: {} });
      feed = vad(16000, () => setTimeout(() => {
        send({ serverContent: { inputTranscription: { text: '(mock asr)' } } });
        send({ toolCall: { functionCalls: [{ id: 'fc_mock', name: 'doc_hom_nay', args: {} }] } });
      }, 150));
    }
    if (e.realtimeInput?.audio && feed) feed(Buffer.from(e.realtimeInput.audio.data, 'base64'));
    if (e.toolResponse) setTimeout(() => {
      const chunk = Buffer.alloc(4800).toString('base64');
      for (let i = 0; i < 10; i++) send({ serverContent: { modelTurn: { parts: [{ inlineData: { mimeType: 'audio/pcm;rate=24000', data: chunk } }] } } });
      send({ serverContent: { outputTranscription: { text: fakeReply } } });
      send({ serverContent: { turnComplete: true }, usageMetadata: { totalTokenCount: 1100,
        promptTokensDetails: [{ modality: 'TEXT', tokenCount: 1000 }, { modality: 'AUDIO', tokenCount: 75 }],
        responseTokensDetails: [{ modality: 'AUDIO', tokenCount: 25 }] } });
    }, 150);
  });
}

export function startMock(port = 8788) {
  return new Promise((resolve) => {
    const wss = new WebSocketServer({ port, host: '127.0.0.1' });
    wss.on('connection', (ws, req) => (req.url.startsWith('/openai') ? openaiConn : geminiConn)(ws));
    wss.on('listening', () => resolve({ port: wss.address().port, close: () => new Promise((r) => wss.close(r)) }));
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const m = await startMock(Number(process.argv[2] || 8788));
  console.log(`mock provider on ws://127.0.0.1:${m.port}`);
}
