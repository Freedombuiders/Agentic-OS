#!/usr/bin/env node
// gen_flow.mjs — CLI gọn gọi Google Flow MCP cục bộ (http://127.0.0.1:8787) cho Nano Banana 3 (0 credit) và Flow Video (Omni 1.2 Flash / Veo 3.1).
// Đọc token từ ~/.flow-mcp/token (hoặc FLOW_TOKEN).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const BASE = (process.env.FLOW_URL || 'http://127.0.0.1:8787').replace(/\/+$/, '');
const TOKEN_FILE = path.join(process.env.FLOW_HOME || path.join(os.homedir(), '.flow-mcp'), 'token');

function getToken() {
  if (process.env.FLOW_TOKEN?.trim()) return process.env.FLOW_TOKEN.trim();
  if (!fs.existsSync(TOKEN_FILE)) throw new Error(`Không thấy ${TOKEN_FILE}. Hãy mở flow-mcp trước.`);
  return fs.readFileSync(TOKEN_FILE, 'utf8').trim();
}

async function call(method, body = {}, timeoutMs = 120_000) {
  const res = await fetch(`${BASE}/api/${method}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-flow-token': getToken() },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const text = await res.text();
  let json;
  try { json = JSON.parse(text); } catch { json = { raw: text }; }
  if (!res.ok) throw new Error(json?.error || `Flow HTTP ${res.status}: ${text.slice(0, 300)}`);
  return json;
}

function resolveRef(val) {
  return /^(asset:|https?:)/i.test(val) ? val : path.resolve(val);
}

function readPrompt(opts) {
  if (opts['prompt-file']) return fs.readFileSync(path.resolve(opts['prompt-file']), 'utf8').trim();
  if (opts.prompt) return opts.prompt;
  if (!process.stdin.isTTY) {
    const data = fs.readFileSync(0, 'utf8').trim();
    if (data) return data;
  }
  return '';
}

function parseArgs(argv) {
  const cmd = argv[0];
  const opts = { ref: [] };
  for (let i = 1; i < argv.length; i++) {
    const k = argv[i];
    if (!k.startsWith('--')) continue;
    const name = k.slice(2);
    const val = argv[i + 1];
    if (val === undefined || val.startsWith('--')) { opts[name] = true; continue; }
    i++;
    if (name === 'ref' || name === 'image') opts.ref.push(resolveRef(val));
    else opts[name] = val;
  }
  return { cmd, opts };
}

async function waitJobs(jobIds, maxMinutes = 15) {
  const deadline = Date.now() + maxMinutes * 60_000;
  while (Date.now() < deadline) {
    const w = await call('wait', { job_ids: jobIds, timeout_seconds: 60 }, 90_000);
    if (w.finished) return w.jobs;
    await new Promise((r) => setTimeout(r, 1500));
  }
  throw new Error(`Hết thời gian chờ (${maxMinutes} phút) cho job ${jobIds.join(', ')}`);
}

async function main() {
  const { cmd, opts } = parseArgs(process.argv.slice(2));
  if (!cmd || cmd === 'help' || cmd === '--help') {
    console.log([
      'Cách dùng:',
      '  gen_flow.mjs status',
      '  gen_flow.mjs new-project --title "Ten du an"',
      '  gen_flow.mjs image --project <ten> --prompt "..." [--aspect 9:16] [--model "Nano Banana Pro"] [--ref img.png] [--out out.png]',
      '  gen_flow.mjs video --project <ten> --prompt "..." [--aspect 9:16] [--model "Omni 1.2 Flash"] [--duration 8] [--resolution 720p] [--first-frame f.png] [--ref img.png] [--out out.mp4]',
      '  gen_flow.mjs extend --project <ten> --video clip.mp4 --prompt "..." [--duration 5] [--resolution 720p] [--out out.mp4]',
    ].join('\n'));
    return;
  }

  if (cmd === 'status') {
    console.log(JSON.stringify(await call('status'), null, 2));
    return;
  }

  if (cmd === 'new-project') {
    const r = await call('new_project', { title: opts.title || 'AIOS Video Project' });
    console.log(JSON.stringify(r, null, 2));
    return;
  }

  if (cmd === 'image') {
    const prompt = readPrompt(opts);
    if (!prompt) throw new Error('Thiếu --prompt (hoặc --prompt-file / stdin)');
    const scene = {
      type: 'image',
      prompt,
      aspect_ratio: opts.aspect || '9:16',
      ...(opts.model ? { model: opts.model } : {}), // bỏ trống → mặc định Nano Banana 3 (0 credit)
      ...(opts.ref.length ? { reference_images: opts.ref.slice(0, 3) } : {}),
    };
    const q = await call('generate', { project: opts.project || 'aios-video', scenes: [scene] });
    const id = q.jobs?.[0]?.id;
    if (!id) throw new Error('Flow không tạo được job ảnh.');
    const [job] = await waitJobs([id], Number(opts.timeout || 15));
    const file = job?.files?.find((f) => /\.(png|jpe?g|webp)$/i.test(f) && fs.existsSync(f));
    if (job?.status !== 'done' || !file) throw new Error(`Flow ảnh lỗi: ${job?.error || job?.note || job?.status}`);
    if (opts.out) {
      fs.mkdirSync(path.dirname(path.resolve(opts.out)), { recursive: true });
      fs.copyFileSync(file, path.resolve(opts.out));
      console.log(JSON.stringify({ ok: true, id, file: path.resolve(opts.out), rawFile: file, credits: job.credits ?? 0 }));
    } else {
      console.log(JSON.stringify({ ok: true, id, file, credits: job.credits ?? 0 }));
    }
    return;
  }

  if (cmd === 'video') {
    const prompt = readPrompt(opts);
    if (!prompt) throw new Error('Thiếu --prompt (hoặc --prompt-file / stdin)');
    const scene = {
      type: 'video',
      prompt,
      aspect_ratio: opts.aspect || '9:16',
      ...(opts.model ? { model: opts.model } : { model: 'Omni 1.2 Flash' }),
      ...(opts.duration ? { duration: Number(opts.duration) } : { duration: 8 }),
      ...(opts.resolution ? { resolution: opts.resolution } : { resolution: '720p' }),
      ...(opts['first-frame'] ? { first_frame: path.resolve(opts['first-frame']) } : {}),
      ...(opts['last-frame'] ? { last_frame: path.resolve(opts['last-frame']) } : {}),
      ...(opts.ref.length ? { reference_images: opts.ref.slice(0, 3) } : {}),
      ...(opts['allow-text'] ? { allow_text: true } : {}),
    };
    const q = await call('generate', {
      project: opts.project || 'aios-video',
      ...(opts['max-credits'] ? { max_credits: Number(opts['max-credits']) } : {}),
      scenes: [scene],
    });
    const id = q.jobs?.[0]?.id;
    if (!id) throw new Error('Flow không tạo được job video.');
    const [job] = await waitJobs([id], Number(opts.timeout || 20));
    const file = job?.files?.find((f) => /\.(mp4|mov|webm)$/i.test(f) && fs.existsSync(f));
    if (job?.status !== 'done' || !file) throw new Error(`Flow video lỗi: ${job?.error || job?.note || job?.status}`);
    if (opts.out) {
      fs.mkdirSync(path.dirname(path.resolve(opts.out)), { recursive: true });
      fs.copyFileSync(file, path.resolve(opts.out));
      console.log(JSON.stringify({ ok: true, id, file: path.resolve(opts.out), rawFile: file, credits: job.credits ?? null }));
    } else {
      console.log(JSON.stringify({ ok: true, id, file, credits: job.credits ?? null }));
    }
    return;
  }

  if (cmd === 'extend') {
    const prompt = readPrompt(opts);
    if (!opts.video || !prompt) throw new Error('Thiếu --video hoặc --prompt');
    const q = await call('extend', {
      project: opts.project || 'aios-video',
      video: path.resolve(opts.video),
      prompt,
      ...(opts.duration ? { duration: Number(opts.duration) } : { duration: 5 }),
      ...(opts.resolution ? { resolution: opts.resolution } : { resolution: '720p' }),
      ...(opts['max-credits'] ? { max_credits: Number(opts['max-credits']) } : {}),
    });
    const id = q.jobs?.[0]?.id;
    if (!id) throw new Error('Flow không tạo được job extend.');
    const [job] = await waitJobs([id], Number(opts.timeout || 20));
    const file = job?.files?.find((f) => /\.(mp4|mov|webm)$/i.test(f) && fs.existsSync(f));
    if (job?.status !== 'done' || !file) throw new Error(`Flow extend lỗi: ${job?.error || job?.note || job?.status}`);
    if (opts.out) {
      fs.mkdirSync(path.dirname(path.resolve(opts.out)), { recursive: true });
      fs.copyFileSync(file, path.resolve(opts.out));
      console.log(JSON.stringify({ ok: true, id, file: path.resolve(opts.out), rawFile: file, credits: job.credits ?? null }));
    } else {
      console.log(JSON.stringify({ ok: true, id, file, credits: job.credits ?? null }));
    }
    return;
  }

  throw new Error(`Lệnh không hỗ trợ: ${cmd}`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : String(e));
  process.exit(1);
});
