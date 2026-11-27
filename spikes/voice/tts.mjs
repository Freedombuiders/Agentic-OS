#!/usr/bin/env node
// Synthesises the test sentences with the macOS Vietnamese voice ("Linh")
// into raw PCM16 mono at 24 kHz (OpenAI) and 16 kHz (Gemini), with leading and
// trailing silence trimmed so the runner knows exactly when "speech" ends.
// This is a synthetic voice, not a real Vietnamese speaker.
//
//   node tts.mjs            # all sentences
//   VOICE_TTS_VOICE=Linh VOICE_TTS_RATE=170 node tts.mjs
import { execFileSync } from 'node:child_process';
import { mkdirSync, existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { loadSentences, SPIKE_DIR } from './lib/config.mjs';

const voice = process.env.VOICE_TTS_VOICE || 'Linh';
const rate = process.env.VOICE_TTS_RATE || '175';
const dir = join(SPIKE_DIR, 'audio');
mkdirSync(dir, { recursive: true });

const trim =
  'silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse';

for (const s of loadSentences()) {
  const aiff = join(dir, `${s.id}.aiff`);
  execFileSync('say', ['-v', voice, '-r', rate, '-o', aiff, s.text]);
  for (const hz of [24000, 16000]) {
    const out = join(dir, `${s.id}.${hz / 1000}k.pcm`);
    if (existsSync(out)) rmSync(out);
    execFileSync('ffmpeg', ['-loglevel', 'error', '-i', aiff, '-af', trim, '-ac', '1', '-ar', String(hz), '-f', 's16le', out]);
  }
  rmSync(aiff);
  process.stdout.write(`${s.id} `);
}
console.log(`\nwrote ${dir}`);
