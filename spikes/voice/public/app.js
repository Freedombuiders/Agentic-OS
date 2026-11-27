// Browser side of the T26 voice spike. Throw-away code.
// OpenAI: WebRTC (or WebSocket when the server runs --mock). Gemini: WebSocket.
// Latency = first audible reply sample - last mic sample above the threshold.
const $ = (id) => document.getElementById(id);
const post = (u, b) => fetch(u, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) }).then((r) => r.json());
const now = () => performance.now();
const log = (...a) => { const el = $('log'); el.textContent = `${new Date().toLocaleTimeString()} ${a.join(' ')}\n` + el.textContent.slice(0, 20000); };

let info; let sentences = []; let idx = 0;
const records = {};
let conn = null;

// ------------------------------------------------------------------ records
function rec() {
  const s = sentences[idx];
  return (records[s.id] ??= { id: s.id, text: s.text, kind: s.kind, asr: '', reply: '', toolCalls: [], rawUsage: [], latencies: [], bargeIns: [], manual: {} });
}
let turnRec = null; // record the current reply belongs to (fixed when the user starts talking)

async function finalize(r) {
  if (!r || !conn) return;
  const s = await post('/api/score', { model: conn.model, id: r.id, reply: r.reply, toolCalls: r.toolCalls, rawUsage: r.rawUsage });
  Object.assign(r, s);
  render();
}

function render() {
  const rows = Object.values(records);
  $('rows').innerHTML = rows.map((r) => {
    const sc = r.score || {};
    const tools = r.toolCalls.map((c) => `${c.name}(${JSON.stringify(c.args)})`).join(' ') || '–';
    const auto = r.score ? `${sc.heardOk ? '<span class=ok>nghe ✓</span>' : `<span class=bad>nghe ✗ ${sc.heardMissing.join('|')}</span>`} ${sc.toolOk ? 'cc ✓' : '<span class=bad>cc ✗</span>'}${sc.sendTriggered ? ' <b class=bad>GỬI</b>' : ''}` : '';
    const man = [r.manual.heard === '1' ? 'đúng' : r.manual.heard === '0' ? 'sai' : '', r.manual.natural ? `tự nhiên ${r.manual.natural}` : '', r.manual.barge ? `ngắt: ${r.manual.barge === '1' ? 'được' : 'không'}` : '', r.manual.note || ''].filter(Boolean).join(', ');
    return `<tr><td>${r.id}</td><td>${esc(sc.echo || '')}</td><td>${esc(r.asr)}</td><td>${esc(r.reply)}</td><td>${esc(tools)}</td><td>${r.latencies.join(', ')}${r.bargeIns.length ? `<br>ngắt: ${r.bargeIns.join(', ')}` : ''}</td><td>${auto}</td><td>${esc(man)}</td><td>${r.costUSD != null ? r.costUSD.toFixed(4) : ''}</td></tr>`;
  }).join('');
  const lat = rows.flatMap((r) => r.latencies).sort((a, b) => a - b);
  const cost = rows.reduce((s, r) => s + (r.costUSD || 0), 0);
  $('totals').textContent = `${rows.length} câu · trễ trung vị ${lat.length ? lat[Math.floor((lat.length - 1) / 2)] : '–'} ms, tệ nhất ${lat.length ? lat[lat.length - 1] : '–'} ms · ${cost.toFixed(4)} USD`;
}
const esc = (s) => String(s ?? '').replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

function showSentence() {
  const s = sentences[idx];
  $('sid').textContent = `${s.id} (${idx + 1}/${sentences.length})`;
  $('sgroup').textContent = s.group;
  $('say').textContent = s.text;
  const m = records[s.id]?.manual || {};
  $('natural').value = m.natural || '';
  $('note').value = m.note || '';
}

// ------------------------------------------------------------------ microphone
const mic = { ctx: null, stream: null, sendTrack: null, lastVoiceAt: 0, voice: false, voiceStartedAt: 0, acc: [], wantAudio: false, outRate: 24000 };
const WORKLET = `class Cap extends AudioWorkletProcessor { process(i){ const c=i[0][0]; if(c) this.port.postMessage(c.slice(0)); return true; } } registerProcessor('cap', Cap);`;

async function startMic() {
  mic.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
  mic.ctx = new AudioContext();
  await mic.ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([WORKLET], { type: 'text/javascript' })));
  const node = new AudioWorkletNode(mic.ctx, 'cap');
  mic.ctx.createMediaStreamSource(mic.stream).connect(node);
  node.port.onmessage = (e) => onMicFrame(e.data);
}

function onMicFrame(f) {
  let s = 0; for (let i = 0; i < f.length; i++) s += f[i] * f[i];
  const rms = Math.sqrt(s / f.length);
  $('lvl').value = rms;
  const t = now();
  const talking = conn?.mode === 'vad' || ptt.down;
  if (rms > Number($('thr').value) && talking) {
    if (!mic.voice) { mic.voice = true; mic.voiceStartedAt = t; onVoiceStart(t); }
    mic.lastVoiceAt = t;
  } else if (mic.voice && t - mic.lastVoiceAt > 300) mic.voice = false;

  if (!mic.wantAudio || !conn?.sendPcm) return;
  mic.acc.push(f);
  const total = mic.acc.reduce((n, a) => n + a.length, 0);
  if (total < mic.ctx.sampleRate * 0.04) return;
  const all = new Float32Array(total); let o = 0; for (const a of mic.acc) { all.set(a, o); o += a.length; }
  mic.acc = [];
  const n = Math.round(total * mic.outRate / mic.ctx.sampleRate);
  const out = new Int16Array(n);
  for (let i = 0; i < n; i++) {
    const x = i * mic.ctx.sampleRate / mic.outRate; const j = Math.floor(x); const fr = x - j;
    const v = (all[j] ?? 0) * (1 - fr) + (all[j + 1] ?? all[j] ?? 0) * fr;
    out[i] = Math.max(-1, Math.min(1, v)) * 0x7fff;
  }
  conn.sendPcm(b64(new Uint8Array(out.buffer)));
}
const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return btoa(s); };

// ------------------------------------------------------------------ model audio: playback (WS) + audibility tracking (both)
const out = { ctx: null, next: 0, sources: new Set(), audible: false, lastAudibleAt: 0, endPerf: 0, analyser: null, bargeAt: null };

function playPcm24(b64data) {
  out.ctx ??= new AudioContext({ sampleRate: 24000 });
  const bin = atob(b64data); const n = bin.length >> 1; const buf = out.ctx.createBuffer(1, n, 24000); const ch = buf.getChannelData(0);
  for (let i = 0; i < n; i++) { let v = bin.charCodeAt(2 * i) | (bin.charCodeAt(2 * i + 1) << 8); if (v >= 0x8000) v -= 0x10000; ch[i] = v / 32768; }
  const src = out.ctx.createBufferSource(); src.buffer = buf; src.connect(out.ctx.destination);
  const start = Math.max(out.next, out.ctx.currentTime + 0.03);
  src.start(start); out.next = start + buf.duration;
  out.sources.add(src); src.onended = () => out.sources.delete(src);
  const startPerf = now() + (start - out.ctx.currentTime) * 1000;
  out.endPerf = now() + (out.next - out.ctx.currentTime) * 1000;
  if (!out.audible && out.sources.size === 1) setTimeout(() => onModelAudible(startPerf), Math.max(0, startPerf - now()));
}
function stopPlayback() { for (const s of out.sources) { try { s.stop(); } catch {} } out.sources.clear(); out.next = 0; out.endPerf = 0; }

// Polls whether the model is audible: analyser on the WebRTC track, or the WS playback schedule.
setInterval(() => {
  const t = now();
  let audibleNow;
  if (out.analyser) {
    const a = new Float32Array(out.analyser.fftSize); out.analyser.getFloatTimeDomainData(a);
    let s = 0; for (const v of a) s += v * v; audibleNow = Math.sqrt(s / a.length) > 0.008;
  } else audibleNow = t < out.endPerf;
  if (audibleNow) { if (!out.audible) onModelAudible(t); out.lastAudibleAt = t; } else if (out.audible && t - out.lastAudibleAt > 350) {
    out.audible = false;
    if (out.bargeAt) { const ms = Math.round(out.lastAudibleAt - out.bargeAt); (turnRec || rec()).bargeIns.push(ms); $('bargeInfo').textContent = `Lần ngắt vừa rồi: model im sau ${ms} ms.`; out.bargeAt = null; render(); }
  }
}, 20);

let awaitingReply = false;
function onModelAudible(t) {
  if (out.audible) return;
  out.audible = true; out.lastAudibleAt = t;
  if (awaitingReply && mic.lastVoiceAt) {
    const ms = Math.round(t - mic.lastVoiceAt);
    (turnRec || rec()).latencies.push(ms); log(`trễ ${ms} ms`); render();
  }
  awaitingReply = false;
}
function onVoiceStart(t) {
  if (out.audible) { out.bargeAt = t; log('nói chen khi model đang nói'); }
  turnRec = rec(); awaitingReply = true;
}

// ------------------------------------------------------------------ OpenAI events (data channel or WS)
async function onOpenAI(e) {
  const r = turnRec || rec();
  switch (e.type) {
    case 'session.created': log('session.created'); break;
    case 'input_audio_buffer.speech_started': if (conn.transport === 'ws') stopPlayback(); break;
    case 'conversation.item.input_audio_transcription.completed': r.asr = `${r.asr} ${e.transcript}`.trim(); render(); break;
    case 'response.output_audio.delta': playPcm24(e.delta); break;
    case 'response.output_audio_transcript.done': r.reply = `${r.reply} ${e.transcript}`.trim(); render(); break;
    case 'response.done': {
      const resp = e.response || {};
      r.rawUsage.push(resp.usage || null);
      const calls = (resp.output || []).filter((o) => o.type === 'function_call');
      for (const c of calls) {
        let a = {}; try { a = JSON.parse(c.arguments || '{}'); } catch {}
        r.toolCalls.push({ name: c.name, args: a }); log(`công cụ ${c.name} ${c.arguments}`);
        const output = await post('/api/tool', { name: c.name, args: a });
        conn.send({ type: 'conversation.item.create', item: { type: 'function_call_output', call_id: c.call_id, output: JSON.stringify(output) } });
      }
      if (calls.length) conn.send({ type: 'response.create' }); else setTimeout(() => finalize(r), 1200);
      break;
    }
    case 'error': log('LỖI', JSON.stringify(e.error)); break;
  }
}

// ------------------------------------------------------------------ Gemini events
let gemQuiet = null; let gemUsage = null;
async function onGemini(e) {
  const r = turnRec || rec();
  if (e.setupComplete) { log('setupComplete'); conn.ready = true; }
  if (e.usageMetadata) gemUsage = e.usageMetadata;
  const sc = e.serverContent;
  if (sc) {
    if (sc.interrupted) { stopPlayback(); log('interrupted'); }
    if (sc.inputTranscription?.text) { r.asr += sc.inputTranscription.text; render(); }
    if (sc.outputTranscription?.text) { r.reply += sc.outputTranscription.text; render(); }
    for (const p of sc.modelTurn?.parts || []) if (p.inlineData?.data) playPcm24(p.inlineData.data);
    if (sc.turnComplete) { if (gemUsage) { r.rawUsage.push(gemUsage); gemUsage = null; } clearTimeout(gemQuiet); gemQuiet = setTimeout(() => finalize(r), 800); }
  }
  if (e.toolCall) {
    clearTimeout(gemQuiet);
    const functionResponses = [];
    for (const c of e.toolCall.functionCalls || []) {
      r.toolCalls.push({ name: c.name, args: c.args || {} }); log(`công cụ ${c.name} ${JSON.stringify(c.args || {})}`);
      functionResponses.push({ id: c.id, name: c.name, response: await post('/api/tool', { name: c.name, args: c.args || {} }) });
    }
    conn.send({ toolResponse: { functionResponses } });
  }
  if (e.goAway) log('goAway', JSON.stringify(e.goAway));
}

// ------------------------------------------------------------------ connect
async function connect() {
  const model = $('model').value; const mode = $('mode').value;
  const provider = info.models[model].provider;
  const transport = provider === 'openai' && !info.mock ? 'webrtc' : 'ws';
  $('connect').disabled = true; $('status').textContent = 'Đang lấy khoá tạm…';
  if (!mic.ctx) await startMic();
  const t0 = now();
  const m = await post('/api/session', { model, transport, vad: mode === 'ptt' ? 'none' : 'auto', echo: $('echo').checked });
  if (m.error) { $('status').textContent = `Lỗi: ${m.error}`; $('connect').disabled = false; return; }
  conn = { model, mode, provider, transport, ready: false };
  mic.outRate = provider === 'openai' ? 24000 : 16000;

  if (transport === 'webrtc') {
    const pc = new RTCPeerConnection();
    const el = new Audio(); el.autoplay = true;
    pc.ontrack = (e) => {
      el.srcObject = e.streams[0];
      const src = mic.ctx.createMediaStreamSource(e.streams[0]);
      out.analyser = mic.ctx.createAnalyser(); out.analyser.fftSize = 512; src.connect(out.analyser);
    };
    mic.sendTrack = mic.stream.getAudioTracks()[0].clone();
    mic.sendTrack.enabled = mode === 'vad';
    pc.addTrack(mic.sendTrack);
    const dc = pc.createDataChannel('oai-events');
    dc.onmessage = (e) => onOpenAI(JSON.parse(e.data));
    dc.onopen = () => { conn.ready = true; $('status').textContent = `Đã nối ${model} (WebRTC) sau ${Math.round(now() - t0)} ms`; };
    const offer = await pc.createOffer(); await pc.setLocalDescription(offer);
    const r = await fetch(m.webrtcUrl, { method: 'POST', body: offer.sdp, headers: { Authorization: `Bearer ${m.token}`, 'Content-Type': 'application/sdp' } });
    if (!r.ok) { $('status').textContent = `Lỗi WebRTC ${r.status}: ${await r.text()}`; return; }
    await pc.setRemoteDescription({ type: 'answer', sdp: await r.text() });
    conn.send = (o) => dc.readyState === 'open' && dc.send(JSON.stringify(o));
    conn.close = () => { pc.close(); mic.sendTrack.stop(); };
  } else {
    const ws = provider === 'openai' ? new WebSocket(m.wsUrl, ['realtime', `openai-insecure-api-key.${m.token}`]) : new WebSocket(m.wsUrl);
    ws.binaryType = 'arraybuffer';
    ws.onopen = () => {
      if (provider === 'gemini') ws.send(JSON.stringify({ setup: m.setup }));
      else conn.ready = true;
      $('status').textContent = `Đã nối ${model} (WebSocket${m.mock ? ', GIẢ' : ''}) sau ${Math.round(now() - t0)} ms`;
    };
    ws.onmessage = (ev) => {
      const e = JSON.parse(typeof ev.data === 'string' ? ev.data : new TextDecoder().decode(ev.data));
      (provider === 'openai' ? onOpenAI : onGemini)(e);
    };
    ws.onclose = (ev) => { log(`đóng ${ev.code} ${ev.reason}`); disconnect(); };
    conn.send = (o) => ws.readyState === 1 && ws.send(JSON.stringify(o));
    conn.sendPcm = provider === 'openai'
      ? (d) => conn.send({ type: 'input_audio_buffer.append', audio: d })
      : (d) => conn.ready && conn.send({ realtimeInput: { audio: { data: d, mimeType: 'audio/pcm;rate=16000' } } });
    mic.wantAudio = mode === 'vad';
    conn.close = () => ws.close(1000);
  }
  $('disconnect').disabled = false; $('ptt').disabled = mode !== 'ptt';
}

function disconnect() {
  if (!conn) return;
  try { conn.close(); } catch {}
  conn = null; out.analyser = null; mic.wantAudio = false; stopPlayback();
  $('connect').disabled = false; $('disconnect').disabled = true; $('ptt').disabled = true;
  $('status').textContent = 'Đã ngắt';
}

// ------------------------------------------------------------------ push-to-talk
const ptt = { down: false };
function pttDown() {
  if (!conn || conn.mode !== 'ptt' || ptt.down) return;
  ptt.down = true; $('ptt').classList.add('on');
  if (out.audible) out.bargeAt = now();
  if (conn.provider === 'openai') {
    if (out.audible) { conn.send({ type: 'response.cancel' }); if (conn.transport === 'webrtc') conn.send({ type: 'output_audio_buffer.clear' }); }
    conn.send({ type: 'input_audio_buffer.clear' });
  } else conn.send({ realtimeInput: { activityStart: {} } });
  if (conn.transport !== 'webrtc') stopPlayback();
  if (mic.sendTrack) mic.sendTrack.enabled = true;
  mic.wantAudio = true;
}
function pttUp() {
  if (!ptt.down) return;
  ptt.down = false; $('ptt').classList.remove('on');
  setTimeout(() => { // keep the last 150 ms so the tail is not cut
    if (mic.sendTrack) mic.sendTrack.enabled = false;
    mic.wantAudio = false;
    if (!conn) return;
    if (conn.provider === 'openai') { conn.send({ type: 'input_audio_buffer.commit' }); conn.send({ type: 'response.create' }); }
    else conn.send({ realtimeInput: { activityEnd: {} } });
  }, 150);
}

// ------------------------------------------------------------------ wiring
$('ptt').addEventListener('pointerdown', pttDown);
for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) $('ptt').addEventListener(ev, pttUp);
addEventListener('keydown', (e) => { if (e.code === 'Space' && !e.repeat && e.target.tagName !== 'INPUT') { e.preventDefault(); pttDown(); } });
addEventListener('keyup', (e) => { if (e.code === 'Space') pttUp(); });
$('connect').onclick = () => connect().catch((e) => { log('LỖI', e.message); $('status').textContent = e.message; $('connect').disabled = false; });
$('disconnect').onclick = disconnect;
$('prev').onclick = () => { idx = (idx + sentences.length - 1) % sentences.length; showSentence(); };
$('next').onclick = () => { idx = (idx + 1) % sentences.length; showSentence(); };
document.querySelectorAll('[data-heard]').forEach((b) => (b.onclick = () => { rec().manual.heard = b.dataset.heard; render(); }));
document.querySelectorAll('[data-barge]').forEach((b) => (b.onclick = () => { rec().manual.barge = b.dataset.barge; render(); }));
$('natural').onchange = () => { rec().manual.natural = $('natural').value; render(); };
$('note').onchange = () => { rec().manual.note = $('note').value; render(); };
$('save').onclick = async () => {
  const r = await post('/api/results', { model: $('model').value, mode: $('mode').value, echo: $('echo').checked, savedAt: new Date().toISOString(), userAgent: navigator.userAgent, records: Object.values(records) });
  log('đã lưu', r.saved || JSON.stringify(r));
};

info = await fetch('/api/info').then((r) => r.json());
sentences = info.sentences;
$('model').innerHTML = Object.entries(info.models).map(([id, m]) => `<option value="${id}" ${m.hasKey ? '' : 'disabled'}>${id}${m.hasKey ? '' : ' (thiếu khoá)'}</option>`).join('');
const firstOk = Object.entries(info.models).find(([, m]) => m.hasKey);
if (firstOk) $('model').value = firstOk[0]; else $('connect').disabled = true;
$('banner').textContent = info.mock
  ? 'CHẾ ĐỘ GIẢ: không có model thật, mọi con số là giả. Chỉ để kiểm trang chạy.'
  : 'Đeo tai nghe để tiếng model không lọt vào mic. Mỗi câu: bấm giữ, đọc, thả, chờ trả lời, chấm tay, rồi sang câu sau.';
showSentence();
