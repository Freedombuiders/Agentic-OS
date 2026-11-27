#!/usr/bin/env node
// Control check for the synthetic test audio: transcribe every sentence with a
// local Whisper (whisper.cpp, no network, no cost) and score it with the same
// "Nghe ra" keys. If a local ASR cannot hear a sentence, a failure on that
// sentence by a cloud model says more about the synthetic voice than the model.
//
//   WHISPER_MODEL=~/.cache/whisper-cpp/ggml-large-v3-turbo-q5_0.bin node asr-baseline.mjs
import { execFileSync } from 'node:child_process';
import { writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { SPIKE_DIR, loadSentences, missingKeys } from './lib/config.mjs';

const model = process.env.WHISPER_MODEL || join(homedir(), '.cache/whisper-cpp/ggml-large-v3-turbo-q5_0.bin');
const out = [];
for (const s of loadSentences()) {
  const wav = join(SPIKE_DIR, 'audio', `${s.id}.wav`);
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-f', 's16le', '-ar', '16000', '-ac', '1', '-i', join(SPIKE_DIR, 'audio', `${s.id}.16k.pcm`), wav]);
  const t0 = performance.now();
  const txt = execFileSync('whisper-cli', ['-m', model, '-l', 'vi', '-nt', '-np', '-f', wav], { encoding: 'utf8' }).trim();
  const ms = Math.round(performance.now() - t0);
  rmSync(wav);
  const miss = missingKeys(s.heard, txt);
  out.push({ id: s.id, kind: s.kind, text: s.text, transcript: txt, heardOk: !miss.length, missing: miss, ms });
  console.log(`${s.id} ${miss.length ? 'MISS(' + miss.join('|') + ')' : 'ok'} ${ms}ms  ${txt}`);
}
const core = out.filter((r) => ['so-lieu', 'ten', 'tien', 'lenh'].includes(r.kind));
const all = out.length;
const summary = {
  date: new Date().toISOString().slice(0, 10), asr: model.split('/').pop(),
  heardCore: `${core.filter((r) => r.heardOk).length}/${core.length}`,
  heardAll: `${out.filter((r) => r.heardOk).length}/${all}`,
  medianMs: out.map((r) => r.ms).sort((a, b) => a - b)[Math.floor((all - 1) / 2)],
};
console.log(summary);
mkdirSync(join(SPIKE_DIR, 'results'), { recursive: true });
writeFileSync(join(SPIKE_DIR, 'results', `${summary.date}-asr-baseline.json`), JSON.stringify({ summary, records: out }, null, 2));
