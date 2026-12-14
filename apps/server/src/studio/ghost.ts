// Talking Head Editor (mã gốc: ghost-editor của kurbaitaev, MIT, github.com/kurbaitaev/ghost-editor, ở vendor/ghost-editor): skill Claude Code edit clip nói chuyện thành
// reel 9:16 theo 19 kiểu + 7 preset. Không có bộ dựng chạy nền: bot GenBot đọc skill "ghost-editor" và tự chạy script.
// AIOS lo: danh mục kiểu cho màn Mẫu, liên kết ~/.claude/skills/ghost-editor → vendor, bật skill trên bot, chạy doctor.sh.
import { genbotAuthHeaders } from '../genbot/device.js';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { GhostCheck, GhostStatus, StudioCategory, StudioTemplate, StudioTemplateDetail } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { ROOT } from '../env.js';
import { settingsOf } from '../pg/settings.js';

export const GHOST_SKILL = 'ghost-editor';

let dir = path.join(ROOT, 'vendor', 'ghost-editor');
let skillsDir = path.join(os.homedir(), '.claude', 'skills');
export const ghostDir = (): string => dir;
export const ghostSkillPath = (): string => path.join(skillsDir, GHOST_SKILL);
/** Venv Python của skill (Python 3.11 + scripts/venvs/media.txt). Đặt bin của nó đầu PATH thì `python3`/`whisper` trỏ vào đây. */
export const GHOST_VENV = path.join(os.homedir(), '.venvs', 'media');
export const ghostPathEnv = (base: string | undefined = process.env.PATH): string => [path.join(GHOST_VENV, 'bin'), base].filter(Boolean).join(path.delimiter);
/** Test: trỏ sang thư mục giả. */
export function configureGhost(p: { dir?: string; skillsDir?: string }): void {
  if (p.dir) dir = p.dir;
  if (p.skillsDir) skillsDir = p.skillsDir;
}

/** Thư mục dự án reel của một việc (bot làm việc ở đây; build/, assets/, file MP4). */
export const ghostProjectDir = (dataDir: string, jobId: string): string => path.join(dataDir, 'studio', 'ghost', jobId);

/** footage: clip = cần clip nói chuyện; clips = nhiều clip (POV); voice = lời đọc trên B-roll; none = không cần clip (có kịch bản). */
interface GhostStyle {
  ref: string;
  name: string;
  /** Câu gọi kiểu trong skill ("edit this in Clean OS"). */
  call: string;
  blurb: string;
  bestFor: string[];
  /** recipes/<recipe>/ hoặc styles/<preset>.json */
  recipe?: string;
  preset?: string;
  footage: 'clip' | 'clips' | 'voice' | 'none';
  /** Cần thêm gì ngoài clip. */
  needs?: string;
}

const S = (s: GhostStyle) => s;
export const GHOST_STYLES: GhostStyle[] = [
  S({ ref: 'clean-os', name: 'Clean OS', call: 'edit this in Clean OS', recipe: 'clean-os', footage: 'clip',
    blurb: 'Apple-ad talking head that lives inside your phone: clean word cards, iOS-style scenes, a red selection box.',
    bestFor: ['Reflective or explanatory monologues', 'Lines that name something you could see on a phone (a date, a notification, a search)'] }),
  S({ ref: 'seoul-list', name: 'Seoul list', call: 'make a Seoul list', recipe: 'seoul-list', footage: 'voice',
    blurb: 'A calm voice-over list over fast B-roll and white collage pages, phone-UI stickers, an iMessage outro.',
    bestFor: ['5-8 observations about a place, a trip or a topic', 'Voice-over (not to camera), ~45 s'], needs: 'Your own B-roll clips work best (put their paths in the notes).' }),
  S({ ref: 'result', name: 'RESULT', call: 'edit this in RESULT style', recipe: 'result-podcast', footage: 'clip',
    blurb: 'Warm podcast edit: navy dust cards, polaroids, a stop-motion paper stack, Caveat handwriting, film-burn leaks.',
    bestFor: ['Storytelling, nostalgia', 'Podcast-style monologues, lists of memories'] }),
  S({ ref: 'stan-style', name: 'stan style', call: 'edit this in stan style', recipe: 'stan-style', footage: 'clip',
    blurb: 'Seated tool tutorial with your screen recordings behind your head.',
    bestFor: ['Tool or app tutorials'], needs: 'Needs real screen recordings of the tool (put their paths in the notes).' }),
  S({ ref: 'explainer', name: 'Vector explainer', call: 'make an animated explainer', recipe: 'explainer-vector', footage: 'none',
    blurb: 'No camera: a narrator and one SVG world that draws itself, serif headlines, word-reveal captions.',
    bestFor: ['Parables, life lessons', 'Concepts you can draw (a process, a contrast, a growth story)'], needs: 'Write the script in the content box. The narrator voice needs an ElevenLabs key.' }),
  S({ ref: 'pov-montage', name: 'POV montage', call: 'cut these POV clips into a reel', recipe: 'pov-montage', footage: 'clips',
    blurb: 'Smart-glasses or GoPro clips cut into a story: speed-ups, flash-forward hook, freeze-frame + record scratch.',
    bestFor: ['Trips, vlogs, a day in the life'], needs: 'Upload one clip; put the paths of the other clips in the notes.' }),
  S({ ref: 'face-result', name: 'Face RESULT', call: 'edit this in Face RESULT', recipe: 'result-podcast', footage: 'clip',
    blurb: 'RESULT around your face: paper props, polaroids and quote cards beside you, never on you.',
    bestFor: ['The RESULT look when you talk to camera'] }),
  S({ ref: 'kinetic-doc', name: 'Kinetic doc', call: 'make a kinetic doc', recipe: 'kinetic-doc', footage: 'clip',
    blurb: 'Black-and-white archive documentary with one red accent, words popping on as you say them.',
    bestFor: ['Documentary tone', 'Talking head, voice-over over pictures, or B-roll with voice-over'] }),
  S({ ref: 'whiteboard', name: 'Whiteboard', call: 'edit this in Whiteboard', recipe: 'whiteboard', footage: 'clip',
    blurb: 'Split screen: a marker board on top draws each thought live, you below.',
    bestFor: ['One idea per sentence: psychology, advice, how something works', '25-60 s'] }),
  S({ ref: 'step-deck', name: 'Step Deck', call: 'make a Step Deck', recipe: 'step-deck', footage: 'clip',
    blurb: 'Numbered tips deck: giant italic numerals, word cards and prints cut between your face.',
    bestFor: ['Tips and numbered lists over a talking head'] }),
  S({ ref: 'product-page', name: 'Product page', call: 'edit this as a Product page', recipe: 'product-page', footage: 'clip',
    blurb: 'A tool review laid out like a product page: real pictures, rebuilt UI, hairline drawings.',
    bestFor: ['Review or demo of a named tool, app or book'], needs: 'Put the product link in the notes.' }),
  S({ ref: 'tactile-paper', name: 'Tactile paper', call: 'edit this in Tactile paper', recipe: 'tactile-paper', footage: 'clip',
    blurb: 'Your talk on printed paper that moves like stop-motion, with real page folds.',
    bestFor: ['A talk told on printed paper, your face on the personal lines'] }),
  S({ ref: 'caption-news', name: 'Caption News', call: 'edit this in Caption News', recipe: 'caption-news', footage: 'clip',
    blurb: 'Big chunked captions, the keyword on a yellow block, source tags. Reads with the sound off.',
    bestFor: ['News-style takes', 'Videos watched on mute'] }),
  S({ ref: 'news-package', name: 'News Package', call: 'make a News Package', recipe: 'news-package', footage: 'clip',
    blurb: 'You as the anchor of a TV news segment: sting, chest strap, rundown ticked off at the end.',
    bestFor: ['One story with 3-5 points'] }),
  S({ ref: 'telestrator', name: 'Telestrator', call: 'edit this in Telestrator', recipe: 'telestrator', footage: 'clip',
    blurb: 'Freeze the frame and draw on it like a sports replay: rings, marker arrows, tactics boards.',
    bestFor: ['A line about an object (a phone, an app, a list, a book)'] }),
  S({ ref: 'halftone-dossier', name: 'Halftone Dossier', call: 'make a Halftone Dossier', recipe: 'halftone-dossier', footage: 'clip',
    blurb: 'A retro printed case file: halftone dots, stamps that slam, drawn exhibits.',
    bestFor: ['A subject you can "put on file": a habit, a product, a tool, a myth'] }),
  S({ ref: 'swiss-grid', name: 'Swiss Grid', call: 'edit this in Swiss Grid', recipe: 'swiss-grid', footage: 'clip',
    blurb: 'A strict 6-column grid poster with one red, words set flush left, giant numeral chapter cards.',
    bestFor: ['A talk in chapters, set like a poster'] }),
  S({ ref: 'data-story', name: 'Data Story', call: 'make a Data Story', recipe: 'data-story', footage: 'clip',
    blurb: 'Pencil charts of real, sourced numbers drawn on cream paper.',
    bestFor: ['Lines that carry a quantity'], needs: 'Every number needs a source: put links in the notes.' }),
  S({ ref: 'hologram-hud', name: 'Hologram HUD', call: 'edit this in Hologram HUD', recipe: 'hologram-hud', footage: 'clip',
    blurb: 'The thing you talk about scanned into a glowing wireframe, target boxes lock on, values roll in.',
    bestFor: ['A talk about an object (a phone, a book, a list of habits)'] }),
  // Preset một chữ (styles/<name>.json): đổi giao diện, nhịp vẫn lên theo từng clip
  S({ ref: 'preset-clean', name: 'Clean (preset)', call: 'clean', preset: 'clean', footage: 'clip',
    blurb: 'Bold mixed-case captions, the active word in the accent, snap zooms, no scenes.',
    bestFor: ['Business talking heads, advice'] }),
  S({ ref: 'preset-editorial', name: 'Editorial (preset)', call: 'editorial', preset: 'editorial', footage: 'clip',
    blurb: 'Lowercase blur-in captions, tilted pill tags, highlight wipes, full-screen scenes over the voice.',
    bestFor: ['Data, insight, "new research shows"'] }),
  S({ ref: 'preset-meme', name: 'Meme (preset)', call: 'meme', preset: 'meme', footage: 'clip',
    blurb: 'Outline captions, emoji and memes beside the head, reaction sounds on the punchlines.',
    bestFor: ['Entertainment, hot takes, reactions'] }),
  S({ ref: 'preset-cinematic', name: 'Cinematic (preset)', call: 'cinematic', preset: 'cinematic', footage: 'clip',
    blurb: 'Film grade, grain, vignette, B&W B-roll stills, keywords in a glowing serif italic.',
    bestFor: ['Stories, founder journeys, emotional turns'] }),
  S({ ref: 'preset-launch', name: 'Launch (preset)', call: 'launch', preset: 'launch', footage: 'clip',
    blurb: 'Dark UI windows with typed prompts, phone frames with chats, glitch transitions, violet accent.',
    bestFor: ['Product and AI launches, feature demos'] }),
  S({ ref: 'preset-kinetic', name: 'Kinetic (preset)', call: 'kinetic', preset: 'kinetic', footage: 'clip',
    blurb: 'Full-screen word-by-word type on a solid colour, you in a round picture-in-picture.',
    bestFor: ['Hooks, quotes, manifestos, lists'] }),
  S({ ref: 'preset-pop', name: 'Pop (preset)', call: 'pop', preset: 'pop', footage: 'clip',
    blurb: 'Giant words behind you (person cut-out), uppercase captions with hot colour boxes.',
    bestFor: ['Personal brand, lifestyle, bold claims'] }),
];

export const ghostStyle = (ref: string): GhostStyle | undefined => GHOST_STYLES.find((s) => s.ref === ref);
const styleFile = (s: GhostStyle): string => (s.recipe ? path.join(dir, 'recipes', s.recipe) : path.join(dir, 'styles', `${s.preset}.json`));
export const ghostNeedsClip = (ref: string): boolean => (ghostStyle(ref)?.footage ?? 'clip') !== 'none';

export function ghostTemplates(): StudioTemplate[] {
  return GHOST_STYLES.map((s) => ({
    kind: 'ghost', ref: s.ref, name: s.name, blurb: s.blurb, category: (s.preset ? 'ghost-preset' : 'ghost') as StudioCategory,
    genre: s.bestFor[0] ?? '', technique: [], difficulty: null, narration: s.footage === 'none',
    thumbUrl: `/api/studio/thumb?kind=ghost&ref=${encodeURIComponent(s.ref)}`, ready: fs.existsSync(styleFile(s)),
    // tác giả không cho dùng lại clip demo ("watch, don't reuse") nên không có video xem trước từng kiểu
    previewUrl: null, skill: `${GHOST_SKILL} › ${s.recipe ? `recipes/${s.recipe}` : `styles/${s.preset}.json`}`,
  }));
}

function readText(f: string, max: number): string {
  try {
    const t = fs.readFileSync(f, 'utf8');
    return t.length > max ? `${t.slice(0, max)}\n…` : t;
  } catch {
    return '';
  }
}

export function ghostTemplateDetail(ref: string): StudioTemplateDetail | null {
  const s = ghostStyle(ref);
  const template = ghostTemplates().find((t) => t.ref === ref);
  if (!s || !template) return null;
  let guidance = '';
  if (s.recipe) guidance = readText(path.join(dir, 'recipes', s.recipe, 'README.md'), 12_000);
  else {
    const about = (() => {
      try {
        return String((JSON.parse(fs.readFileSync(styleFile(s), 'utf8')) as { _about?: unknown })._about ?? '');
      } catch {
        return '';
      }
    })();
    guidance = [about, readText(path.join(dir, 'references', 'styles.md'), 6000)].filter(Boolean).join('\n\n');
  }
  const fits = [...s.bestFor, ...(s.needs ? [s.needs] : [])];
  return { template, guidance, summary: s.blurb, fits, slots: [], durationS: null };
}

/** Ảnh xem trước cắt từ ảnh lưới của tác giả (chỉ để trên máy, không đưa vào git). */
export function ghostThumb(ref: string): string | null {
  if (!/^[a-z0-9-]{1,60}$/.test(ref)) return null;
  const f = path.join(dir, 'aios-thumbs', `${ref}.jpg`);
  return fs.existsSync(f) ? f : null;
}

/** Thông tin cho lời giao việc. */
export function ghostStyleBrief(ref: string): { call: string; recipe: string | null; preset: string | null; footage: string; needs: string | null } {
  const s = ghostStyle(ref);
  return { call: s?.call ?? ref, recipe: s?.recipe ? `recipes/${s.recipe}` : null, preset: s?.preset ?? null, footage: s?.footage ?? 'clip', needs: s?.needs ?? null };
}

// ─── Skill + cài đặt ─────────────────────────────────────────────────────────

function realpath(p: string): string | null {
  try {
    return fs.realpathSync(p);
  } catch {
    return null;
  }
}

/** Tạo ~/.claude/skills/ghost-editor → vendor/ghost-editor nếu chưa có. Không đụng vào thư mục/symlink đã có sẵn. */
export function ensureGhostSkillLink(): { path: string; linked: boolean; note: string | null } {
  const link = ghostSkillPath();
  const target = realpath(dir);
  if (!target || !fs.existsSync(path.join(dir, 'SKILL.md'))) return { path: link, linked: false, note: 'Chưa có vendor/ghost-editor.' };
  let st: fs.Stats | null = null;
  try {
    st = fs.lstatSync(link);
  } catch {
    st = null;
  }
  if (!st) {
    try {
      fs.mkdirSync(path.dirname(link), { recursive: true });
      fs.symlinkSync(target, link, 'dir');
      return { path: link, linked: true, note: null };
    } catch (e) {
      return { path: link, linked: false, note: `Không tạo được liên kết skill: ${e instanceof Error ? e.message : e}` };
    }
  }
  const cur = realpath(link);
  if (cur === target) return { path: link, linked: true, note: null };
  return { path: link, linked: false, note: `${link} đã có sẵn và trỏ chỗ khác (${cur ?? 'hỏng'}); AIOS không ghi đè. Xoá nó đi rồi bấm Kiểm tra lại.` };
}

const DOCTOR_KEY = 'studio.ghost.doctor';

export function parseDoctor(raw: string): { missing: number; checks: GhostCheck[] } {
  const checks: GhostCheck[] = [];
  let i = 0;
  for (const line of raw.split('\n')) {
    const m = /^\s{2}(ok|MISS|opt|WARN)\s+(.*)$/.exec(line);
    if (!m) continue;
    const [label, fix] = m[2]!.split(/\s+->\s+/, 2);
    let ok: GhostCheck['ok'] = m[1] === 'ok' ? true : m[1] === 'MISS' ? false : 'opt';
    let detail = (fix ?? '').trim();
    // libass chỉ cần cho phụ đề đốt bằng ffmpeg, không script nào của skill dùng (phụ đề vẽ bằng HTML). Build lại ffmpeg
    // sẽ thay ffmpeg của cả máy (LumReels, vhs dùng chung) nên AIOS coi là tuỳ chọn.
    if (ok === false && /^ffmpeg libass/.test(label!.trim())) {
      ok = 'opt';
      detail = 'optional: only for ffmpeg-burned subtitles, which no ghost-editor script uses';
    }
    checks.push({ id: `c${i++}`, ok, label: label!.trim(), detail });
  }
  return { missing: checks.filter((c) => c.ok === false).length, checks };
}

/** Chạy scripts/doctor.sh (chỉ kiểm, không cài gì; có một lệnh gọi thử Gemini nếu đã có key). */
export function runGhostDoctor(ctx: ServerContext, timeoutMs = 180_000): Promise<GhostStatus['doctor']> {
  return new Promise((resolve) => {
    const script = path.join(dir, 'scripts', 'doctor.sh');
    if (!fs.existsSync(script)) return resolve(null);
    execFile('bash', [script], { cwd: dir, timeout: timeoutMs, maxBuffer: 2 * 1024 * 1024, env: { ...process.env, PATH: ghostPathEnv(), PYTHONUTF8: '1' } }, (err, stdout, stderr) => {
      const raw = `${stdout}${stderr ? `\n${stderr}` : ''}`.trim() || (err ? String(err.message) : '');
      const out = { at: new Date().toISOString(), ...parseDoctor(raw), raw: raw.slice(-20_000) };
      void settingsOf(ctx.db).set(DOCTOR_KEY, JSON.stringify(out));
      resolve(out);
    });
  });
}

export function lastGhostDoctor(ctx: ServerContext): GhostStatus['doctor'] {
  const v = (settingsOf(ctx.db).get(DOCTOR_KEY) ?? undefined);
  try {
    return v ? (JSON.parse(v) as GhostStatus['doctor']) : null;
  } catch {
    return null;
  }
}

export interface GhostBotDeps {
  fetch?: typeof fetch;
  ui?: string | null;
}

/** Skill ghost-editor trên bot GenBot: đọc (enable=false) hoặc bật (enable=true). null = không đọc/ghi được. */
export async function ghostBotSkill(ui: string | null, genbotId: string | null, enable: boolean, deps: GhostBotDeps = {}): Promise<boolean | null> {
  if (!ui || !genbotId) return null;
  const f = deps.fetch ?? fetch;
  const base = `${ui.replace(/\/+$/, '')}/api/bots/${encodeURIComponent(genbotId)}/skills`;
  try {
    const res = await f(base, { redirect: 'manual', headers: genbotAuthHeaders(), signal: AbortSignal.timeout(4000) });
    if (!res.ok) return null;
    const body = (await res.json()) as { skills?: Array<{ name?: string; enabled?: boolean }> };
    const cur = body.skills?.find((s) => s.name === GHOST_SKILL);
    if (!cur) {
      if (!enable) return false;
      // GenBot giữ bản SKILL.md riêng cho từng bot: cài qua skill-template (SKILL.md trỏ $S về ~/.claude/skills/ghost-editor)
      const text = readText(path.join(dir, 'SKILL.md'), 250_000);
      const desc = /^description:\s*"?(.*?)"?\s*$/m.exec(text)?.[1] ?? 'Talking Head Editor';
      const add = await f(`${ui.replace(/\/+$/, '')}/api/bots/${encodeURIComponent(genbotId)}/skill-template`, {
        method: 'POST', redirect: 'manual', headers: genbotAuthHeaders({ 'content-type': 'application/json' }), signal: AbortSignal.timeout(6000),
        body: JSON.stringify({ name: GHOST_SKILL, description: desc.slice(0, 1024), source: ghostSkillPath(), text, enabled: true }),
      });
      return add.ok ? true : null;
    }
    if (cur.enabled || !enable) return !!cur.enabled;
    const on = await f(`${base}/${GHOST_SKILL}`, {
      method: 'PATCH', redirect: 'manual', headers: genbotAuthHeaders({ 'content-type': 'application/json' }), body: JSON.stringify({ enabled: true }), signal: AbortSignal.timeout(4000),
    });
    return on.ok ? true : null;
  } catch {
    return null;
  }
}

export function ghostUpstreamCommit(): string | null {
  const c = readText(path.join(dir, 'UPSTREAM_COMMIT'), 100).trim();
  return c || null;
}
