#!/usr/bin/env node
// Smoke test for the browser page against the MOCK provider: Chromium gets a
// synthesised sentence as a fake microphone, the page runs in "Luôn nghe" mode,
// and we check that a reply, a tool call and a latency show up for each model.
// Needs Playwright's Chromium (repo devDependency) and `node tts.mjs` first.
import { spawn, execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { SPIKE_DIR } from './lib/config.mjs';
import { chromium } from 'playwright';

const wav = join(SPIKE_DIR, 'audio', 'check-S02.wav');
execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-f', 's16le', '-ar', '16000', '-ac', '1', '-i', join(SPIKE_DIR, 'audio', 'S02.16k.pcm'),
  '-af', 'adelay=500,apad=pad_dur=4', '-ar', '48000', wav]);

const port = 8799;
const srv = spawn(process.execPath, [join(SPIKE_DIR, 'server.mjs'), '--mock'], { env: { ...process.env, PORT: String(port) }, stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise((r) => srv.stdout.once('data', r));

const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${wav}`, '--autoplay-policy=no-user-gesture-required'] });
let failed = 0;
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.log('pageerror', e.message));
  await page.goto(`http://localhost:${port}/`);
  const models = await page.$$eval('#model option', (os) => os.map((o) => o.value));
  for (const m of models) {
    await page.reload();
    await page.selectOption('#model', m);
    await page.selectOption('#mode', 'vad');
    await page.click('#connect');
    await page.waitForFunction(() => /\d+ ms|\d+$/.test(document.querySelector('#rows td:nth-child(6)')?.textContent || ''), null, { timeout: 30000 }).catch(() => {});
    await page.waitForTimeout(1500);
    const row = await page.$$eval('#rows tr:first-child td', (tds) => tds.map((td) => td.textContent));
    const ok = row.length && row[3].includes('mock') && row[4].includes('doc_hom_nay') && /\d/.test(row[5]);
    if (!ok) failed++;
    console.log(`${ok ? 'OK  ' : 'FAIL'} ${m}: reply="${(row[3] || '').slice(0, 40)}" tool="${row[4] || ''}" latency="${row[5] || ''}"`);
    await page.click('#disconnect').catch(() => {});
  }
} finally {
  await browser.close();
  srv.kill();
}
process.exit(failed ? 1 : 0);
