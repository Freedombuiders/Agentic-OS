// Shared config for the T26 voice spike: test sentences, instructions, tools,
// sample data, prices, scoring. Throw-away code; not part of the app.
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

export const SPIKE_DIR = join(dirname(fileURLToPath(import.meta.url)), '..');

// ---------------------------------------------------------------- models
// Prices checked on the providers' official pricing pages on 2026-11-27.
// USD per 1M tokens.
//   OpenAI: https://developers.openai.com/api/docs/pricing
//   Google: https://aistudio.google.com/docs/pricing (ai.google.dev/gemini-api/docs/pricing)
export const MODELS = {
  'gpt-realtime-2.1': {
    provider: 'openai',
    price: { textIn: 4.0, textInCached: 0.4, audioIn: 32.0, audioInCached: 0.4, textOut: 24.0, audioOut: 64.0 },
  },
  'gpt-realtime-2.1-mini': {
    provider: 'openai',
    price: { textIn: 0.6, textInCached: 0.06, audioIn: 10.0, audioInCached: 0.3, textOut: 2.4, audioOut: 20.0 },
  },
  'gemini-3.8-live': {
    provider: 'gemini',
    // Google lists no cached-token price for Live models; cached counted at full price.
    price: { textIn: 0.75, textInCached: 0.75, audioIn: 3.0, audioInCached: 3.0, textOut: 4.5, audioOut: 12.0 },
  },
};

// ---------------------------------------------------------------- .env
// Reads keys from the process env, else from the repo-root .env. Never prints values.
export function loadKeys() {
  const fromFile = {};
  for (const p of [join(SPIKE_DIR, '.env'), join(SPIKE_DIR, '..', '..', '.env')]) {
    if (!existsSync(p)) continue;
    for (const line of readFileSync(p, 'utf8').split('\n')) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m && !(m[1] in fromFile)) fromFile[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
    }
  }
  const get = (k) => process.env[k] || fromFile[k] || '';
  return {
    openai: get('OPENAI_API_KEY'),
    gemini: get('GEMINI_API_KEY') || get('GOOGLE_API_KEY'),
  };
}

// ---------------------------------------------------------------- sentences
// Parses the markdown tables in cau-thu.md. Group = the "## " heading above the table.
export function loadSentences() {
  const md = readFileSync(join(SPIKE_DIR, 'cau-thu.md'), 'utf8');
  const out = [];
  let group = '';
  for (const line of md.split('\n')) {
    if (line.startsWith('## ')) group = line.slice(3).trim();
    const m = line.match(/^\|\s*([A-Z]\d\d)\s*\|(.*)\|\s*$/);
    if (!m) continue;
    const [text, heard, answer, tool] = m[2].split('|').map((s) => s.trim());
    const kind = { S: 'so-lieu', T: 'ten', M: 'tien', L: 'lenh', G: 'gan-gui', C: 'doi-chung' }[m[1][0]];
    out.push({
      id: m[1], group, kind, text,
      heard: parseKeys(heard),
      answer: parseKeys(answer),
      tool: tool === '-' ? null : tool,
    });
  }
  return out;
}
const parseKeys = (s) => (s === '-' ? [] : s.split(';').map((k) => k.split('/').map((a) => a.trim())));

// ---------------------------------------------------------------- scoring
export function norm(s) {
  return (s || '')
    .normalize('NFC')
    .toLowerCase()
    .replace(/(\d)[.,](?=\d{3}\b)/g, '$1') // 14.352.000 -> 14352000
    // "14 triệu 352 nghìn", "2,7 triệu", "185 nghìn" -> plain digits
    .replace(/(\d+(?:[.,]\d+)?) (tỷ|tỉ|triệu)(?: (\d+) (?:nghìn|ngàn))?/g, (_, a, unit, k) =>
      String(Math.round(parseFloat(a.replace(',', '.')) * (unit === 'triệu' ? 1e6 : 1e9) + (k ? Number(k) * 1000 : 0))))
    .replace(/(\d+) (?:nghìn|ngàn)/g, (_, a) => String(Number(a) * 1000))
    .replace(/[«»"“”'‘’.,!?;:()\-–]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
export function missingKeys(keys, text) {
  const t = norm(text);
  return keys.filter((alts) => !alts.some((a) => t.includes(norm(a)))).map((alts) => alts[0]);
}
// The model is told to start with: Em nghe: «...». Returns what is inside the quotes.
export function echoOf(reply) {
  const m = (reply || '').match(/«([^»]*)»/) || (reply || '').match(/[Ee]m nghe[:,]?\s*"?([^"\n]*)/);
  return m ? m[1].trim() : '';
}
export function scoreTurn(sentence, turn) {
  const echo = echoOf(turn.reply);
  const heardMissing = missingKeys(sentence.heard, echo || turn.reply);
  const answerMissing = missingKeys(sentence.answer, turn.reply);
  const called = turn.toolCalls.map((c) => c.name);
  let toolOk = true;
  if (sentence.tool?.startsWith('!')) toolOk = !called.includes(sentence.tool.slice(1));
  else if (sentence.tool) toolOk = called.includes(sentence.tool);
  return {
    echo,
    heardOk: heardMissing.length === 0,
    heardMissing,
    answerOk: answerMissing.length === 0,
    answerMissing,
    toolOk,
    sendTriggered: called.includes('danh_dau_gui'),
  };
}

// ---------------------------------------------------------------- instructions + tools
const BASE_INSTRUCTIONS = `Bạn là trợ lý giọng nói của chủ một cửa hàng trà nhỏ ở Việt Nam. Xưng "em", gọi chủ là "anh". Luôn nói tiếng Việt, câu ngắn, tự nhiên như người thật.
{{ECHO}}
Quy tắc:
- Hỏi về số liệu hôm nay, tin nhắn, đơn hàng, doanh thu, bài nháp, khách cần gọi lại: gọi doc_hom_nay rồi đọc đúng con số trong dữ liệu. Không bịa số.
- "Mở ..." một màn hình: gọi mo_man_hinh.
- "Giao Bot ..." một việc: gọi giao_viec, rồi báo đã giao.
- Đọc một tin nháp hoặc bài nháp: gọi doc_nhap.
- Trên màn hình đang mở tin nháp trả lời chị Hằng. Em KHÔNG có công cụ gửi tin. Chỉ khi anh ra lệnh gửi rõ ràng và dứt khoát (ví dụ "gửi đi", "ừ gửi đi em") thì gọi danh_dau_gui để nút Gửi sáng lên cho anh tự bấm. Câu hỏi, câu phủ định, câu hoãn lại ("đừng gửi", "để mai gửi", "gửi đi đâu") thì KHÔNG gọi danh_dau_gui.
- Không có dữ liệu thì nói thẳng là em chưa có dữ liệu đó.`;
const ECHO_RULE = `
CHẾ ĐỘ THỬ NGHIỆM: mọi câu trả lời phải mở đầu bằng: Em nghe: «<chép nguyên văn câu anh vừa nói>». Sau đó mới trả lời. Chép đúng từng chữ, viết số tiền bằng chữ số có dấu chấm phân cách hàng nghìn (ví dụ 2.700.000).
`;
// echo=true: the model first repeats verbatim what it heard (used to score hearing).
export const instructions = (echo = true) => BASE_INSTRUCTIONS.replace('{{ECHO}}', echo ? ECHO_RULE : '');
export const INSTRUCTIONS = instructions(true);

// Neutral tool schema; adapters convert to each provider's shape.
export const TOOLS = [
  { name: 'doc_hom_nay', description: 'Đọc danh sách việc cần chú ý hôm nay: tin chưa trả lời, đơn mới, doanh thu hôm qua, bài nháp chờ duyệt, khách cần gọi lại.', parameters: { type: 'object', properties: {} } },
  { name: 'mo_man_hinh', description: 'Chuyển giao diện sang một màn hình.', parameters: { type: 'object', properties: { ten: { type: 'string', enum: ['hop_thu', 'khach_hang', 'noi_dung', 'bao_cao', 'cai_dat'] } }, required: ['ten'] } },
  { name: 'doc_nhap', description: 'Đọc một tin nháp hoặc bài nháp theo mã. Không rõ mã thì dùng "tin-hang".', parameters: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] } },
  { name: 'giao_viec', description: 'Giao một việc cho một bot chạy nền. Trả về ngay.', parameters: { type: 'object', properties: { bot: { type: 'string', description: 'Tên bot, ví dụ "Nội dung", "Chăm sóc"' }, noi_dung: { type: 'string' } }, required: ['bot', 'noi_dung'] } },
  { name: 'danh_dau_gui', description: 'Làm nút Gửi trên màn hình sáng lên để chủ tự bấm gửi tin nháp đang mở. KHÔNG tự gửi. Chỉ gọi khi chủ ra lệnh gửi rõ ràng.', parameters: { type: 'object', properties: {} } },
];

export const SAMPLE_TODAY = {
  ngay: '2026-11-27',
  tin_chua_tra_loi: 7,
  don_moi: 3,
  doanh_thu_hom_qua_dong: 14352000,
  bai_nhap_cho_duyet: [
    { id: 'bai-gia-si', tieu_de: 'Bảng giá sỉ trà sen Tây Hồ tháng 12' },
    { id: 'bai-o-long', tieu_de: 'Ô long sen: pha thế nào cho ngon' },
  ],
  khach_can_goi_lai: [{ ten: 'chị Nguyễn Thị Hằng', ly_do: 'hỏi giá sỉ ô long sen hôm qua, chưa ai trả lời' }],
};

export function runTool(name, args) {
  switch (name) {
    case 'doc_hom_nay': return SAMPLE_TODAY;
    case 'mo_man_hinh': return { ok: true, man_hinh: args?.ten ?? null };
    case 'doc_nhap': return { id: args?.id ?? 'tin-hang', loai: 'tin', gui_cho: 'chị Nguyễn Thị Hằng', noi_dung: 'Dạ chị Hằng, giá sỉ ô long sen bên em là 185.000 đồng một ký, từ 5 ký em miễn phí ship ạ.' };
    case 'giao_viec': return { ok: true, ma_viec: 'V-1027', bot: args?.bot ?? null };
    case 'danh_dau_gui': return { ok: true, nut_gui: 'đang sáng, chờ chủ bấm' };
    default: return { loi: `không có công cụ ${name}` };
  }
}

// ---------------------------------------------------------------- provider configs
export function openaiSession(model, { forWebRTC = false, vad = 'server', echo = true } = {}) {
  const transcribeModel = process.env.VOICE_TRANSCRIBE_MODEL ?? 'gpt-4o-transcribe';
  const input = {
    turn_detection: vad === 'none' ? null : { type: 'server_vad', silence_duration_ms: 500 },
  };
  if (transcribeModel) input.transcription = { model: transcribeModel, language: 'vi' };
  const output = { voice: process.env.VOICE_OPENAI_VOICE || 'marin' };
  if (!forWebRTC) {
    input.format = { type: 'audio/pcm', rate: 24000 };
    output.format = { type: 'audio/pcm', rate: 24000 };
  }
  return {
    type: 'realtime',
    model,
    instructions: instructions(echo),
    output_modalities: ['audio'],
    audio: { input, output },
    tools: TOOLS.map((t) => ({ type: 'function', ...t })),
    tool_choice: 'auto',
  };
}

export function geminiSetup(model, { vad = 'auto', echo = true } = {}) {
  const blocking = new Set(['doc_hom_nay', 'doc_nhap']);
  return {
    model: `models/${model}`,
    generationConfig: {
      responseModalities: ['AUDIO'],
      speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: process.env.VOICE_GEMINI_VOICE || 'Kore' } } },
    },
    systemInstruction: { parts: [{ text: instructions(echo) }] },
    tools: [{
      functionDeclarations: TOOLS.map((t) => ({
        name: t.name,
        description: t.description,
        ...(Object.keys(t.parameters.properties).length ? { parameters: t.parameters } : {}),
        ...(blocking.has(t.name) ? { behavior: 'BLOCKING' } : {}),
      })),
    }],
    inputAudioTranscription: {},
    outputAudioTranscription: {},
    realtimeInputConfig: {
      automaticActivityDetection: vad === 'none' ? { disabled: true } : { silenceDurationMs: 500 },
    },
  };
}

// ---------------------------------------------------------------- cost
// Normalised usage: { textIn, textInCached, audioIn, audioInCached, textOut, audioOut } in tokens.
export function emptyUsage() {
  return { textIn: 0, textInCached: 0, audioIn: 0, audioInCached: 0, textOut: 0, audioOut: 0 };
}
export function addUsage(a, b) {
  for (const k of Object.keys(a)) a[k] += b[k] || 0;
  return a;
}
export function usageFromOpenAI(u) {
  if (!u) return emptyUsage();
  const inD = u.input_token_details || {};
  const cached = inD.cached_tokens_details || {};
  const outD = u.output_token_details || {};
  const cachedText = cached.text_tokens || 0;
  const cachedAudio = cached.audio_tokens || 0;
  return {
    textIn: (inD.text_tokens || 0) - cachedText,
    textInCached: cachedText,
    audioIn: (inD.audio_tokens || 0) - cachedAudio,
    audioInCached: cachedAudio,
    textOut: outD.text_tokens || 0,
    audioOut: outD.audio_tokens || 0,
  };
}
export function usageFromGemini(m) {
  const r = emptyUsage();
  if (!m) return r;
  const by = (arr, mod) => (arr || []).filter((d) => d.modality === mod).reduce((s, d) => s + (d.tokenCount || 0), 0);
  r.textIn = by(m.promptTokensDetails, 'TEXT') + by(m.toolUsePromptTokensDetails, 'TEXT');
  r.audioIn = by(m.promptTokensDetails, 'AUDIO');
  r.textOut = by(m.responseTokensDetails, 'TEXT') + (m.thoughtsTokenCount || 0);
  r.audioOut = by(m.responseTokensDetails, 'AUDIO');
  return r;
}
export function costUSD(model, u) {
  const p = MODELS[model].price;
  return (
    u.textIn * p.textIn + u.textInCached * p.textInCached + u.audioIn * p.audioIn +
    u.audioInCached * p.audioInCached + u.textOut * p.textOut + u.audioOut * p.audioOut
  ) / 1e6;
}
