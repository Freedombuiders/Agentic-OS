// Dựng và QC video Bluewind bằng ffmpeg (playbook Bước 6–7, Phụ lục A.4): cắt đuôi, đưa về dọc 9:16 bằng nền mờ,
// nối bằng concat filter + mã hoá lại, đo âm lượng/đứng hình, trích khung để bot soi. Không đụng DB hay HTTP.
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import {
  BW_CLIP_TRIM_SEC,
  BW_SPEED_MAX,
  BW_SPEED_MIN,
  BW_VIDEO_HEIGHT,
  BW_VIDEO_MAX_SEC,
  BW_VIDEO_MIN_SEC,
  BW_VIDEO_WIDTH,
  type BwQcCheck,
  type BwQcReport,
} from '@aios/shared';
import { BwError } from './errors.js';

const execFileP = promisify(execFile);

export interface MediaDeps {
  /** Đường dẫn ffmpeg; mặc định process.env.AIOS_FFMPEG hoặc "ffmpeg" trong PATH. */
  ffmpeg?: string;
  ffprobe?: string;
}

const ffmpegBin = (d?: MediaDeps): string => d?.ffmpeg || process.env.AIOS_FFMPEG || 'ffmpeg';
const ffprobeBin = (d?: MediaDeps): string => d?.ffprobe || process.env.AIOS_FFPROBE || 'ffprobe';

const FPS = 30;
const MAX_QC_FRAMES = 24;
const QC_FRAME_WIDTH = 360;

/** Chạy một lệnh; lỗi (kể cả không có file chạy) thành BwError(502) kèm 300 ký tự cuối stderr. */
async function run(bin: string, args: string[]): Promise<{ stdout: string; stderr: string }> {
  try {
    const { stdout, stderr } = await execFileP(bin, args, { maxBuffer: 64 * 1024 * 1024, encoding: 'utf8' });
    return { stdout, stderr };
  } catch (e) {
    const err = e as NodeJS.ErrnoException & { stderr?: string };
    if (err.code === 'ENOENT') throw new BwError(`Không chạy được "${bin}": chưa cài hoặc không có trong PATH (đặt AIOS_FFMPEG nếu để chỗ khác).`, 502);
    const tail = (err.stderr || err.message || '').toString().trim().slice(-300);
    throw new BwError(`ffmpeg lỗi: ${tail}`, 502);
  }
}

const num = (v: unknown, fallback = 0): number => {
  const n = typeof v === 'string' ? parseFloat(v) : typeof v === 'number' ? v : NaN;
  return Number.isFinite(n) ? n : fallback;
};

// ---------------------------------------------------------------- probe

export interface ProbeResult {
  durationSec: number;
  width: number;
  height: number;
  videoCodec: string;
  audioCodec: string | null;
  hasAudio: boolean;
}

interface FfprobeJson {
  format?: { duration?: string };
  streams?: { codec_type?: string; codec_name?: string; width?: number; height?: number; duration?: string }[];
}

export async function probe(file: string, deps?: MediaDeps): Promise<ProbeResult> {
  if (!fs.existsSync(file)) throw new BwError(`Không thấy file video: ${file}`, 400);
  const { stdout } = await run(ffprobeBin(deps), ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', file]);
  let j: FfprobeJson;
  try {
    j = JSON.parse(stdout) as FfprobeJson;
  } catch {
    throw new BwError(`ffprobe trả về dữ liệu không đọc được cho ${file}`, 502);
  }
  const streams = j.streams ?? [];
  const v = streams.find((s) => s.codec_type === 'video');
  const a = streams.find((s) => s.codec_type === 'audio');
  if (!v) throw new BwError(`File không có luồng hình: ${file}`, 400);
  const durationSec = num(j.format?.duration, num(v.duration, 0));
  return {
    durationSec,
    width: v.width ?? 0,
    height: v.height ?? 0,
    videoCodec: v.codec_name ?? '',
    audioCodec: a?.codec_name ?? null,
    hasAudio: !!a,
  };
}

// ---------------------------------------------------------------- Trích khung

/** Trích một khung jpg chất lượng cao; mặc định lấy ở (thời lượng − 0,4 s) làm keyframe nối clip sau. */
export async function extractKeyframe(clipFile: string, outFile: string, opts: { atSec?: number } = {}, deps?: MediaDeps): Promise<string> {
  const info = await probe(clipFile, deps);
  const maxAt = Math.max(0, info.durationSec - 0.05);
  const at = Math.min(Math.max(0, opts.atSec ?? info.durationSec - 0.4), maxAt);
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  await run(ffmpegBin(deps), ['-y', '-v', 'error', '-ss', at.toFixed(3), '-i', clipFile, '-frames:v', '1', '-q:v', '2', outFile]);
  if (!fs.existsSync(outFile)) throw new BwError(`ffmpeg không trích được khung tại ${at.toFixed(2)} s của ${clipFile}`, 502);
  return outFile;
}

// ---------------------------------------------------------------- Dựng final

export interface AssembleInput {
  clips: string[];
  /** Mỗi clip cắt còn bấy nhiêu giây (mặc định BW_CLIP_TRIM_SEC). Clip ngắn hơn thì giữ nguyên. */
  trimSec?: number;
  /** Độ dài đoạn cuối (nếu khác trimSec). */
  lastClipSec?: number;
  /** 1–BW_SPEED_MAX; tăng tốc nhẹ, giữ cao độ bằng atempo. */
  speed?: number;
  outFile: string;
  width?: number;
  height?: number;
}

/** Cắt đuôi từng clip, đưa về width x height (nền mờ nếu tỷ lệ khác, không kéo giãn), nối bằng concat filter, mã hoá lại. */
export async function assembleFinal(input: AssembleInput, deps?: MediaDeps): Promise<{ file: string; durationSec: number }> {
  const { clips, outFile } = input;
  if (!Array.isArray(clips) || clips.length === 0) throw new BwError('Chưa có clip nào để nối.', 400);
  const missing = clips.filter((c) => !c || !fs.existsSync(c));
  if (missing.length) throw new BwError(`Không thấy file clip: ${missing.join(', ')}`, 400);
  const trimSec = input.trimSec ?? BW_CLIP_TRIM_SEC;
  if (!(trimSec > 0)) throw new BwError('trimSec phải lớn hơn 0.', 400);
  const speed = input.speed ?? 1;
  if (!(speed >= BW_SPEED_MIN && speed <= BW_SPEED_MAX)) {
    throw new BwError(`Tốc độ ${speed} ngoài khoảng cho phép ${BW_SPEED_MIN}–${BW_SPEED_MAX} (tăng tốc nhẹ, giữ cao độ).`, 400);
  }
  const W = input.width ?? BW_VIDEO_WIDTH;
  const H = input.height ?? BW_VIDEO_HEIGHT;

  const infos = await Promise.all(clips.map((c) => probe(c, deps)));
  const parts: string[] = [];
  const labels: string[] = [];
  infos.forEach((info, i) => {
    const isLast = i === clips.length - 1;
    const want = isLast && input.lastClipSec ? input.lastClipSec : trimSec;
    const d = Math.max(0.1, Math.min(want, info.durationSec > 0 ? info.durationSec : want)).toFixed(3);
    const sameAspect = info.width > 0 && info.height > 0 && Math.abs(info.width / info.height - W / H) < 0.01;
    const head = `[${i}:v]trim=0:${d},setpts=PTS-STARTPTS,fps=${FPS}`;
    if (sameAspect) {
      parts.push(`${head},scale=${W}:${H}:flags=lanczos,setsar=1,format=yuv420p[v${i}]`);
    } else {
      // Nền mờ: bản scale-to-fill + boxblur làm nền, bản gốc scale-to-fit đặt giữa (không kéo giãn, không cắt mất hình).
      parts.push(
        `${head},split=2[bs${i}][fs${i}]`,
        `[bs${i}]scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},boxblur=20:5[bg${i}]`,
        `[fs${i}]scale=${W}:${H}:force_original_aspect_ratio=decrease:flags=lanczos[fg${i}]`,
        `[bg${i}][fg${i}]overlay=(W-w)/2:(H-h)/2,setsar=1,format=yuv420p[v${i}]`,
      );
    }
    const fmt = 'aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo';
    if (info.hasAudio) {
      parts.push(`[${i}:a]${fmt},apad,atrim=0:${d},asetpts=PTS-STARTPTS[a${i}]`);
    } else {
      parts.push(`anullsrc=r=48000:cl=stereo,${fmt},atrim=0:${d},asetpts=PTS-STARTPTS[a${i}]`);
    }
    labels.push(`[v${i}][a${i}]`);
  });
  const fast = speed > 1.0001;
  parts.push(`${labels.join('')}concat=n=${clips.length}:v=1:a=1[${fast ? 'vc' : 'v'}][${fast ? 'ac' : 'a'}]`);
  if (fast) parts.push(`[vc]setpts=PTS/${speed}[v]`, `[ac]atempo=${speed}[a]`);

  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  const args = ['-y', '-v', 'error'];
  for (const c of clips) args.push('-i', c);
  args.push(
    '-filter_complex', parts.join(';'),
    '-map', '[v]', '-map', '[a]',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-pix_fmt', 'yuv420p', '-r', String(FPS),
    '-c:a', 'aac', '-b:a', '160k', '-ar', '48000',
    '-movflags', '+faststart',
    outFile,
  );
  await run(ffmpegBin(deps), args);
  const out = await probe(outFile, deps);
  return { file: outFile, durationSec: out.durationSec };
}

// ---------------------------------------------------------------- QC

export interface QcInput {
  file: string;
  outDir: string;
  /** Mốc bắt đầu từng đoạn trong video final (giây); mặc định chia theo BW_CLIP_TRIM_SEC. */
  sceneStartSecs?: number[];
  minSec?: number;
  maxSec?: number;
}

interface Analysis {
  meanDb: number | null;
  maxDb: number | null;
  freezes: { start: number; end: number; duration: number }[];
}

const dbOf = (s: string | undefined): number | null => {
  if (s === undefined) return null;
  if (/inf/i.test(s)) return -120;
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : null;
};

async function analyse(file: string, info: ProbeResult, deps?: MediaDeps): Promise<Analysis> {
  const args = ['-hide_banner', '-nostats', '-i', file, '-vf', 'freezedetect=n=-50dB:d=0.8'];
  if (info.hasAudio) args.push('-af', 'volumedetect');
  args.push('-f', 'null', '-');
  const { stderr } = await run(ffmpegBin(deps), args);

  const freezes: { start: number; end: number; duration: number }[] = [];
  let cur: { start: number; end?: number; duration?: number } | null = null;
  const close = (): void => {
    if (!cur) return;
    const duration = cur.duration ?? (cur.end !== undefined ? cur.end - cur.start : Math.max(0, info.durationSec - cur.start));
    freezes.push({ start: cur.start, end: cur.end ?? cur.start + duration, duration });
    cur = null;
  };
  for (const line of stderr.split(/\r?\n/)) {
    const st = /freeze_start:\s*(-?[\d.]+)/.exec(line);
    if (st) { close(); cur = { start: num(st[1]) }; continue; }
    const du = /freeze_duration:\s*(-?[\d.]+)/.exec(line);
    if (du && cur) { cur.duration = num(du[1]); continue; }
    const en = /freeze_end:\s*(-?[\d.]+)/.exec(line);
    if (en && cur) { cur.end = num(en[1]); close(); }
  }
  close();

  const mean = /mean_volume:\s*(-?[\d.]+|-inf)\s*dB/.exec(stderr);
  const max = /max_volume:\s*(-?[\d.]+|-inf)\s*dB/.exec(stderr);
  return { meanDb: dbOf(mean?.[1]), maxDb: dbOf(max?.[1]), freezes };
}

/** Mốc trích khung: đầu/giữa/cuối mỗi đoạn + các mốc nối, tối đa MAX_QC_FRAMES. */
function frameTimes(duration: number, sceneStarts: number[]): number[] {
  const starts = [...new Set(sceneStarts.filter((s) => s >= 0 && s < duration))].sort((a, b) => a - b);
  if (starts.length === 0 || starts[0] !== 0) starts.unshift(0);
  const clamp = (t: number): number => Math.min(Math.max(0, t), Math.max(0, duration - 0.05));
  const segTimes: number[] = [];
  const joinTimes: number[] = [];
  starts.forEach((s, i) => {
    const e = starts[i + 1] ?? duration;
    const len = e - s;
    segTimes.push(s + len * 0.15, s + len * 0.5, s + len * 0.85);
    if (i > 0) joinTimes.push(s);
  });
  const uniq = (xs: number[]): number[] => {
    const seen = new Set<string>();
    return xs.map(clamp).filter((t) => {
      const k = t.toFixed(1);
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  };
  let all = uniq([...segTimes, ...joinTimes]);
  if (all.length > MAX_QC_FRAMES) all = uniq(segTimes);
  if (all.length > MAX_QC_FRAMES) {
    const step = all.length / MAX_QC_FRAMES;
    all = Array.from({ length: MAX_QC_FRAMES }, (_, i) => all[Math.floor(i * step)] as number);
  }
  return all.sort((a, b) => a - b);
}

export async function qcVideo(input: QcInput, deps?: MediaDeps): Promise<BwQcReport> {
  const { file, outDir } = input;
  const minSec = input.minSec ?? BW_VIDEO_MIN_SEC;
  const maxSec = input.maxSec ?? BW_VIDEO_MAX_SEC;
  const info = await probe(file, deps);
  const an = await analyse(file, info, deps);

  // Khung để soi bằng mắt
  fs.mkdirSync(outDir, { recursive: true });
  const defaultStarts: number[] = [];
  for (let t = 0; t < info.durationSec; t += BW_CLIP_TRIM_SEC) defaultStarts.push(t);
  const times = frameTimes(info.durationSec, input.sceneStartSecs?.length ? input.sceneStartSecs : defaultStarts);
  const frames: { atSec: number; file: string }[] = [];
  for (const t of times) {
    const out = path.join(outDir, `qc-${t.toFixed(1)}.jpg`);
    await run(ffmpegBin(deps), ['-y', '-v', 'error', '-ss', t.toFixed(3), '-i', file, '-frames:v', '1', '-vf', `scale=${QC_FRAME_WIDTH}:-2`, '-q:v', '3', out]);
    if (fs.existsSync(out)) frames.push({ atSec: Math.round(t * 10) / 10, file: out });
  }

  const checks: BwQcCheck[] = [];
  const dur = info.durationSec;
  checks.push({
    id: 'duration',
    label: `Thời lượng ${minSec}–${maxSec} giây`,
    ok: dur >= minSec && dur <= maxSec,
    detail: `${dur.toFixed(1)} giây${dur < minSec ? `, ngắn hơn ${minSec} giây` : dur > maxSec ? `, dài hơn ${maxSec} giây (tăng tốc nhẹ 1,05–1,11 lần hoặc bớt cảnh)` : ''}.`,
  });
  checks.push({
    id: 'size',
    label: `Đúng ${BW_VIDEO_WIDTH}x${BW_VIDEO_HEIGHT} dọc 9:16`,
    ok: info.width === BW_VIDEO_WIDTH && info.height === BW_VIDEO_HEIGHT,
    detail: `${info.width}x${info.height}.`,
  });
  checks.push({
    id: 'audio',
    label: 'Có tiếng',
    ok: info.hasAudio,
    detail: info.hasAudio ? `Luồng âm thanh ${info.audioCodec}.` : 'Không có luồng âm thanh.',
  });
  checks.push({
    id: 'codec',
    label: 'Codec H.264 + AAC',
    ok: info.videoCodec === 'h264' && info.audioCodec === 'aac',
    detail: `hình ${info.videoCodec || '?'}, tiếng ${info.audioCodec ?? 'không có'}.`,
  });
  if (!info.hasAudio || an.meanDb === null || an.maxDb === null) {
    checks.push({ id: 'loudness', label: 'Âm lượng trung bình −23..−12 dB, đỉnh ≤ 0 dB', ok: false, detail: 'Cảnh báo: không đo được âm lượng vì file không có tiếng.' });
  } else {
    const meanOk = an.meanDb >= -23 && an.meanDb <= -12;
    const maxOk = an.maxDb <= 0;
    const why = [!meanOk ? (an.meanDb < -23 ? 'trung bình quá nhỏ' : 'trung bình quá to') : '', !maxOk ? 'đỉnh vượt 0 dB (dễ vỡ tiếng)' : ''].filter(Boolean).join(', ');
    checks.push({
      id: 'loudness',
      label: 'Âm lượng trung bình −23..−12 dB, đỉnh ≤ 0 dB',
      ok: meanOk && maxOk,
      detail: `trung bình ${an.meanDb.toFixed(1)} dB, đỉnh ${an.maxDb.toFixed(1)} dB${why ? `. Cảnh báo: ${why}` : ''}.`,
    });
  }
  checks.push({
    id: 'freeze',
    label: 'Không đoạn đứng hình ≥ 0,8 giây',
    ok: an.freezes.length === 0,
    detail: an.freezes.length === 0
      ? 'Không có đoạn đứng hình.'
      : `Có ${an.freezes.length} đoạn đứng hình: ${an.freezes.map((f) => `${f.start.toFixed(1)}–${f.end.toFixed(1)} s`).join(', ')}. Cắt phần đứng hoặc tạo lại đoạn đó (không dùng boomerang).`,
  });
  checks.push({
    id: 'visual',
    label: 'Soi khung bằng mắt',
    ok: true,
    detail: `Máy chỉ đo được phần kỹ thuật. Bot phải Read các khung đã trích (${frames.length} khung trong ${outDir}) để soi: giày đúng ảnh thật (da lộn, sao đục lỗ, logo BN, đế gum núm tròn), không có phụ đề hay chữ cháy trong hình, nhân vật không đổi tóc/áo/mặt giữa các đoạn.`,
  });

  return {
    file,
    durationSec: dur,
    width: info.width,
    height: info.height,
    videoCodec: info.videoCodec,
    audioCodec: info.audioCodec,
    hasAudio: info.hasAudio,
    meanDb: an.meanDb,
    maxDb: an.maxDb,
    freezes: an.freezes,
    frames,
    checks,
    ok: checks.every((c) => c.ok),
    createdAt: new Date().toISOString(),
  };
}
