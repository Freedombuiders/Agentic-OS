#!/usr/bin/env node
// hf_local_media.mjs — Cost-saving unified media router for all higgsfield-skills.
// Routes image & video generation to local zero/low-cost providers BEFORE paid Higgsfield credits:
//   0. Agent Built-in Image Generator (`--provider builtin`, Antigravity `image-generator` subagent powered by Nano Banana) — $0 / 0 credits, no external CLI/browser/API; invoked directly by the agent.
//   1. ChatGPT Codex Image (`gen_image_codex.sh`) — $0 extra cost (uses existing ChatGPT subscription); best for faces, exact products, typography, thumbnails, cards, mockups.
//   2. Google Flow · Nano Banana 3 (`gen_flow.mjs image`) — 0 Flow credits; ideal for B-roll, cartoons/illustrations, bulk drafts, stylized backgrounds, game art.
//   3. Google Flow Video (`gen_flow.mjs video` / `extend`) — Omni 1.2 Flash / Veo 3.1 via local flow-mcp (http://127.0.0.1:8787); replaces expensive Seedance/Kling/Minimax credits.
//   4. Higgsfield CLI (`higgsfield`) — explicit fallback when `--provider higgsfield` or when Higgsfield-only features are needed.

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CODEX_SH = path.join(__dirname, 'gen_image_codex.sh');
const FLOW_MJS = path.join(__dirname, 'gen_flow.mjs');
const FLOW_URL = (process.env.FLOW_URL || 'http://127.0.0.1:8787').replace(/\/+$/, '');
const FLOW_TOKEN_FILE = path.join(process.env.FLOW_HOME || path.join(os.homedir(), '.flow-mcp'), 'token');

function hasCmd(cmd) {
  const r = spawnSync('which', [cmd], { encoding: 'utf8' });
  return r.status === 0 && Boolean(r.stdout.trim());
}

function codexStatus() {
  const installed = hasCmd('codex');
  const authFile = path.join(process.env.CODEX_HOME || path.join(os.homedir(), '.codex'), 'auth.json');
  const authed = fs.existsSync(authFile);
  return { available: installed && authed, installed, authed, model: process.env.AIOS_CODEX_IMAGE_MODEL || 'gpt-6.1-sol' };
}

async function flowStatus() {
  if (!fs.existsSync(FLOW_TOKEN_FILE) && !process.env.FLOW_TOKEN) {
    return { available: false, reason: `Missing ${FLOW_TOKEN_FILE}` };
  }
  const token = (process.env.FLOW_TOKEN || fs.readFileSync(FLOW_TOKEN_FILE, 'utf8')).trim();
  try {
    const res = await fetch(`${FLOW_URL}/api/status`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-flow-token': token },
      body: '{}',
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return { available: false, reason: `HTTP ${res.status}` };
    const data = await res.json();
    const flowInfo = data?.flow || {};
    return {
      available: flowInfo.signedIn !== false,
      signedIn: flowInfo.signedIn ?? true,
      url: FLOW_URL,
      projectUrl: flowInfo.url ?? null,
      credits: flowInfo.credits_remaining ?? data?.credits ?? null,
      composer: flowInfo.composer ?? null,
      imageModel: 'Nano Banana 3 (0 credits)',
      videoModels: ['Omni 1.2 Flash', 'Veo 3.1'],
    };
  } catch (err) {
    return { available: false, reason: err instanceof Error ? err.message : String(err) };
  }
}

function higgsfieldStatus() {
  const installed = hasCmd('higgsfield');
  return { available: installed, installed };
}

function parseArgs(argv) {
  const cmd = argv[0];
  const opts = { image: [], ref: [] };
  for (let i = 1; i < argv.length; i++) {
    const k = argv[i];
    if (!k.startsWith('--')) continue;
    const name = k.slice(2);
    const val = argv[i + 1];
    if (val === undefined || val.startsWith('--')) { opts[name] = true; continue; }
    i++;
    if (name === 'image' || name === 'i') opts.image.push(val);
    else if (name === 'ref') opts.ref.push(val);
    else opts[name] = val;
  }
  return { cmd, opts };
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

function runSub(cmd, args) {
  const r = spawnSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  if (r.status !== 0) {
    throw new Error((r.stderr || r.stdout || `${cmd} exited with ${r.status}`).trim());
  }
  return (r.stdout || '').trim();
}

function parseLastJson(out) {
  const lines = out.split('\n').map((l) => l.trim()).filter(Boolean).reverse();
  for (const line of lines) {
    try { return JSON.parse(line); } catch {}
  }
  return null;
}

function normalizeAspectForCodex(aspect) {
  const a = (aspect || '9:16').trim();
  if (['9:16', '16:9', '1:1', '4:5', '3:4', '2:3', '4:3', '3:2'].includes(a)) return a;
  return '9:16';
}

function normalizeAspectForFlow(aspect) {
  const a = (aspect || '9:16').trim();
  if (['9:16', '16:9', '1:1', '4:5', '3:4', '4:3'].includes(a)) return a;
  return a === '2:3' ? '9:16' : '9:16';
}

async function main() {
  const { cmd, opts } = parseArgs(process.argv.slice(2));

  if (!cmd || cmd === 'help' || cmd === '--help') {
    console.log([
      'hf_local_media.mjs — Cost-saving provider router (Agent Built-in Nano Banana + Codex Image + Flow Nano Banana 3 + Flow Video + Higgsfield fallback)',
      '',
      'Commands:',
      '  status',
      '  new-project --title "Project Name"',
      '  image  --out out.png --prompt "..." [--provider auto|builtin|codex|flow|higgsfield] [--aspect 9:16|16:9|1:1|4:5|3:4] [--image ref.png ...] [--style broll|cartoon|product|photo] [--project "..."] [--model "..."]',
      '  video  --out out.mp4 --prompt "..." [--provider auto|flow|higgsfield] [--model "Omni 1.2 Flash"|"Veo 3.1"] [--duration 8] [--resolution 720p] [--aspect 9:16|16:9] [--first-frame f.png] [--last-frame l.png] [--ref r.png ...] [--project "..."] [--max-credits 25]',
      '  extend --video in.mp4 --out out.mp4 --prompt "..." [--duration 5] [--resolution 720p] [--project "..."]',
    ].join('\n'));
    return;
  }

  if (cmd === 'status') {
    const codex = codexStatus();
    const flow = await flowStatus();
    const hf = higgsfieldStatus();
    const builtin = {
      mode: 'agent-tool',
      engine: 'Nano Banana (Antigravity built-in image-generator subagent)',
      credits: 0,
      note: 'Invoked directly by the Antigravity agent via invoke_subagent(TypeName="image-generator"); no external CLI/Flow/API needed. Max 3 reference images per call.',
    };
    const recommended = {
      image_builtin: 'builtin (Antigravity image-generator · Nano Banana, $0 / no external setup)',
      image_fidelity: codex.available ? 'codex ($0 extra)' : flow.available ? 'flow/Nano Banana 3 (0 credits)' : 'builtin / higgsfield',
      image_free_broll: flow.available ? 'flow/Nano Banana 3 (0 credits)' : codex.available ? 'codex ($0 extra)' : 'builtin / higgsfield',
      video: flow.available ? 'flow/Omni 1.2 Flash or Veo 3.1' : 'higgsfield',
    };
    console.log(JSON.stringify({ ok: true, builtin, codex, flow, higgsfield: hf, recommended }, null, 2));
    return;
  }

  if (cmd === 'new-project') {
    const out = runSub('node', [FLOW_MJS, 'new-project', '--title', opts.title || 'Higgsfield Local Project']);
    console.log(out);
    return;
  }

  if (cmd === 'image') {
    const prompt = readPrompt(opts);
    if (!prompt) throw new Error('Missing --prompt (or --prompt-file / stdin)');
    if (!opts.out) throw new Error('Missing --out <file.png>');
    const outPath = path.resolve(opts.out);
    const refs = [...opts.image, ...opts.ref];
    const providerPref = (opts.provider || process.env.HF_IMAGE_PROVIDER || 'auto').toLowerCase();

    const codex = codexStatus();
    const flow = await flowStatus();
    const style = (opts.style || '').toLowerCase();
    const preferFlowFree = Boolean(opts.free || opts.fast) || ['broll', 'cartoon', 'illustration', 'draft', 'texture', 'sprite'].includes(style);

    let chosen = providerPref;
    if (chosen === 'auto') {
      if (preferFlowFree && flow.available) chosen = 'flow';
      else if (codex.available) chosen = 'codex';
      else if (flow.available) chosen = 'flow';
      else chosen = 'higgsfield';
    }

    if (chosen === 'builtin' || chosen === 'native' || chosen === 'antigravity') {
      console.log(JSON.stringify({
        ok: false,
        provider: 'builtin',
        action: 'invoke_subagent',
        subagent: 'image-generator',
        out: outPath,
        aspect: opts.aspect || '3:4',
        references: refs.map((r) => path.resolve(r)),
        note: 'Built-in Nano Banana runs directly inside the Antigravity agent via invoke_subagent(TypeName="image-generator") — not via shell CLI. Invoke it directly with these references and copy the returned file to `out`.',
      }, null, 2));
      return;
    }

    if (chosen === 'codex') {
      if (!codex.available) throw new Error('Codex CLI not available or not authenticated (~/.codex/auth.json). Try --provider flow.');
      const args = ['--out', outPath, '--aspect', normalizeAspectForCodex(opts.aspect), '--prompt', prompt];
      if (opts.model) args.push('--model', opts.model);
      for (const r of refs) args.push('--image', path.resolve(r));
      runSub('bash', [CODEX_SH, ...args]);
      console.log(JSON.stringify({ ok: true, provider: 'codex', model: opts.model || codex.model, file: outPath, credits: 0 }));
      return;
    }

    if (chosen === 'flow') {
      if (!flow.available) throw new Error(`Google Flow MCP unavailable (${flow.reason}). Start flow-mcp or use --provider codex.`);
      const args = [FLOW_MJS, 'image', '--project', opts.project || 'higgsfield-local', '--aspect', normalizeAspectForFlow(opts.aspect), '--out', outPath, '--prompt', prompt];
      if (opts.model) args.push('--model', opts.model);
      for (const r of refs.slice(0, 3)) args.push('--ref', r);
      const raw = runSub('node', args);
      const parsed = parseLastJson(raw) || {};
      console.log(JSON.stringify({ ok: true, provider: 'flow', model: opts.model || 'Nano Banana 3', file: outPath, id: parsed.id ?? null, credits: parsed.credits ?? 0 }));
      return;
    }

    if (chosen === 'higgsfield') {
      const model = opts.model || 'gpt_image_2_6';
      const args = ['generate', 'create', model, '--prompt', prompt, '--aspect_ratio', opts.aspect || '9:16', '--wait', '--json'];
      for (const r of refs) args.push('--image', path.resolve(r));
      const raw = runSub('higgsfield', args);
      console.log(raw);
      return;
    }

    throw new Error(`Unsupported image provider: ${chosen}`);
  }

  if (cmd === 'video') {
    const prompt = readPrompt(opts);
    if (!prompt) throw new Error('Missing --prompt (or --prompt-file / stdin)');
    if (!opts.out) throw new Error('Missing --out <file.mp4>');
    const outPath = path.resolve(opts.out);
    const refs = [...opts.ref, ...opts.image];
    const providerPref = (opts.provider || process.env.HF_VIDEO_PROVIDER || 'auto').toLowerCase();
    const flow = await flowStatus();

    let chosen = providerPref;
    if (chosen === 'auto') {
      chosen = flow.available ? 'flow' : 'higgsfield';
    }

    if (chosen === 'flow') {
      if (!flow.available) throw new Error(`Google Flow MCP unavailable (${flow.reason}). Start flow-mcp or pass --provider higgsfield.`);
      if ((opts['first-frame'] || opts['last-frame']) && refs.length > 0) {
        throw new Error('Google Flow accepts EITHER --first-frame/--last-frame OR --ref (e.g. asset:Chloe), not both in one call. For exact products use --first-frame (generated by Codex); for Flow character voice lock use --ref asset:<Name>.');
      }
      const duration = Number(opts.duration || 8);
      const maxCredits = opts['max-credits'] ? Number(opts['max-credits']) : (duration > 8 ? Math.ceil(duration * 4) : 25);
      const args = [
        FLOW_MJS, 'video',
        '--project', opts.project || 'higgsfield-local',
        '--model', opts.model || 'Omni 1.2 Flash',
        '--duration', String(duration),
        '--resolution', opts.resolution || '720p',
        '--aspect', opts.aspect || '9:16',
        '--max-credits', String(maxCredits),
        '--out', outPath,
        '--prompt', prompt,
      ];
      if (opts['first-frame']) args.push('--first-frame', path.resolve(opts['first-frame']));
      if (opts['last-frame']) args.push('--last-frame', path.resolve(opts['last-frame']));
      for (const r of refs.slice(0, 3)) args.push('--ref', r);
      if (opts['allow-text']) args.push('--allow-text');
      const raw = runSub('node', args);
      const parsed = parseLastJson(raw) || {};
      console.log(JSON.stringify({ ok: true, provider: 'flow', model: opts.model || 'Omni 1.2 Flash', file: outPath, id: parsed.id ?? null, credits: parsed.credits ?? null }));
      return;
    }

    if (chosen === 'higgsfield') {
      const model = opts.model || 'seedance_2_5';
      const args = ['generate', 'create', model, '--prompt', prompt, '--duration', String(opts.duration || 8), '--resolution', opts.resolution || '720p', '--wait', '--json'];
      if (opts['first-frame']) args.push('--start-image', path.resolve(opts['first-frame']));
      if (opts['last-frame']) args.push('--end-image', path.resolve(opts['last-frame']));
      for (const r of refs) args.push('--image', path.resolve(r));
      const raw = runSub('higgsfield', args);
      console.log(raw);
      return;
    }

    throw new Error(`Unsupported video provider: ${chosen}`);
  }

  if (cmd === 'extend') {
    const prompt = readPrompt(opts);
    if (!opts.video || !prompt || !opts.out) throw new Error('Missing --video, --out, or --prompt');
    const args = [
      FLOW_MJS, 'extend',
      '--project', opts.project || 'higgsfield-local',
      '--video', path.resolve(opts.video),
      '--duration', String(opts.duration || 5),
      '--resolution', opts.resolution || '720p',
      '--out', path.resolve(opts.out),
      '--prompt', prompt,
    ];
    if (opts['max-credits']) args.push('--max-credits', String(opts['max-credits']));
    const raw = runSub('node', args);
    const parsed = parseLastJson(raw) || {};
    console.log(JSON.stringify({ ok: true, provider: 'flow', model: 'extend', file: path.resolve(opts.out), id: parsed.id ?? null, credits: parsed.credits ?? null }));
    return;
  }

  throw new Error(`Unknown command: ${cmd}`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
