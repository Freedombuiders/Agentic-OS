// Storyboard Video: ghép prompt (hàm thuần, có test). Chuyển từ bản làm tay tập 01 Sơn Toàn Cầu:
// storyboard/ve_storyboard.py (tờ storyboard cho Codex) và make_scenes_v3.py (prompt clip cho Flow Omni).
import type { StoryboardCast, StoryboardClip, StoryboardClipTiming, StoryboardDoc, StoryboardShot } from '@aios/shared';
import { STORYBOARD_MAX_CAST_PER_CLIP } from '@aios/shared';

/** Câu phong cách mặc định đặt đầu mọi prompt clip (doc.style rỗng thì dùng). */
export const DEFAULT_STYLE = 'Vertical 9:16 handheld phone video, photorealistic, natural skin, sharp focus, documentary short-video style, no music, light room tone.';

const noDot = (s: string) => s.trim().replace(/[.\s]+$/, '');
const sentence = (s: string) => (/[.!?]$/.test(s.trim()) ? s.trim() : `${s.trim()}.`);
const t1 = (n: number) => n.toFixed(1);

const locOf = (doc: StoryboardDoc, id: string) => doc.locations.find((l) => l.id === id);
const castOf = (doc: StoryboardDoc, key: string) => doc.cast.find((c) => c.key === key);

/** Nhân vật xuất hiện trong clip: người nói + người được nhắc tên trong hành động, giữ thứ tự của doc.cast. */
export function castInClip(doc: StoryboardDoc, clip: StoryboardClip): StoryboardCast[] {
  const text = clip.shots.map((s) => `${s.frame} ${s.action}`).join(' ').toLowerCase();
  const who = new Set(clip.shots.map((s) => s.who));
  return doc.cast.filter((c) => who.has(c.key) || text.includes(c.name.toLowerCase()) || new RegExp(`\\b${c.key.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(text));
}

/** Ảnh tham chiếu cho tờ storyboard: ảnh của nhân vật có mặt trong clip (tối đa 2), theo thứ tự "reference image k". */
export function sheetReferenceImages(doc: StoryboardDoc, clip: StoryboardClip): string[] {
  return castInClip(doc, clip).filter((c) => !!c.image).slice(0, STORYBOARD_MAX_CAST_PER_CLIP).map((c) => c.image as string);
}

function castBlock(doc: StoryboardDoc, clip: StoryboardClip): string {
  const inClip = castInClip(doc, clip);
  const withImg = inClip.filter((c) => !!c.image).slice(0, STORYBOARD_MAX_CAST_PER_CLIP);
  const parts = inClip.map((c) => {
    const k = withImg.indexOf(c);
    const ref = k >= 0 ? ` (reference image ${k + 1})` : '';
    const look = c.look.trim() ? ` ${sentence(c.look)}` : '';
    const outfit = c.outfit.trim() ? ` In every panel wearing ${noDot(c.outfit)}.` : '';
    return `${c.name}${ref}:${look}${outfit}`.replace(':  ', ': ');
  });
  const keep = withImg.length ? ` Keep ${withImg.length > 1 ? 'both faces' : 'the face'} exactly like the reference photo${withImg.length > 1 ? 's' : ''} in every panel.` : '';
  return parts.length ? `${parts.join(' ')}${keep}` : '';
}

/** Số cột của lưới tờ storyboard: 4 khi >= 7 cảnh, 3 khi 3-6, 2 khi <= 2. */
export const sheetColumns = (n: number): number => (n >= 7 ? 4 : n > 2 ? 3 : 2);

const frameOf = (s: StoryboardShot) => (s.insert && !/no faces/i.test(s.frame) ? `${s.frame}, no faces` : s.frame);

const cutText = (s: StoryboardShot, last: boolean) => (last ? 'end' : s.cut === 'whip' ? 'fast whip pan' : 'hard cut');

/** Prompt Codex vẽ MỘT tờ storyboard (lưới các khung 9:16, ảnh thật, chỉ số khung nhỏ). */
export function buildSheetPrompt(doc: StoryboardDoc, clip: StoryboardClip, _timing?: StoryboardClipTiming, note?: string): string {
  const n = clip.shots.length;
  const cols = sheetColumns(n);
  const rows = Math.ceil(n / cols);
  const panels = clip.shots
    .map((s, i) => `Panel ${i + 1}: [${frameOf(s)}] in ${noDot(locOf(doc, s.where)?.description ?? s.where)}. ${s.action.replace(/^INSERT:\s*/i, '').trim()} (transition out: ${cutText(s, i === n - 1)})`)
    .join('\n');
  const cast = castBlock(doc, clip);
  const extra = note?.trim() ? `\nOwner note for this redraw: ${note.trim()}` : '';
  return (
    `Use the image generation tool to draw ONE image: a professional film storyboard sheet for a vertical 9:16 short video, ` +
    `${n} panels laid out in ${cols} columns x ${rows} rows, each panel a vertical 9:16 frame with a thin white gutter, panels read ` +
    `left to right, top to bottom. Photorealistic cinematic stills (not sketches), consistent lighting and the same location across ` +
    `panels. Put only a small panel number (1-${n}) in the top-left corner of each panel; no other text, no captions, no speech bubbles.\n` +
    `${cast ? `${cast}\n` : ''}${panels}${extra}\nDo not ask questions; just generate the image.`
  );
}

/** Câu thêm vào tờ storyboard khi gửi kèm ảnh góc khác của nhân vật (sau các ảnh front). */
export function sheetAngleNote(angles: Array<{ name: string; index: number; role: string }>): string {
  if (!angles.length) return '';
  return `\n${angles.map((a) => `Reference image ${a.index} shows ${a.name} again from a ${a.role.replace('_', ' ')} angle (same person).`).join(' ')} Use these angles so faces stay identical when people turn their heads.`;
}

/** Ngoại hình/trang phục các nhân vật trong clip: "<tên> wears …; <tên> wears …". Rỗng nếu không ai có outfit. */
export function clipOutfit(doc: StoryboardDoc, clip: StoryboardClip): string {
  return castInClip(doc, clip).filter((c) => c.outfit.trim()).map((c) => `${c.name} wears ${noDot(c.outfit)}`).join('; ');
}

/** Tham chiếu Flow: tối đa 2 nhân vật (flowAsset nếu có, không thì ảnh) + tờ storyboard = tối đa 3. */
export function clipReferences(doc: StoryboardDoc, clip: StoryboardClip, sheetPath: string): string[] {
  const refs = castInClip(doc, clip).map((c) => c.flowAsset.trim() || c.image || '').filter(Boolean).slice(0, STORYBOARD_MAX_CAST_PER_CLIP);
  return [...refs, sheetPath];
}

/** Gộp các cảnh liên tiếp cùng người nói thành một dòng DIALOGUE có mốc giây. */
function dialogueLines(doc: StoryboardDoc, clip: StoryboardClip, timing: StoryboardClipTiming): string {
  const groups: Array<{ who: string; start: number; end: number; say: string[] }> = [];
  clip.shots.forEach((s, i) => {
    const tm = timing.shots[i]!;
    const g = groups[groups.length - 1];
    if (g && g.who === s.who) {
      g.end = tm.end;
      g.say.push(s.say.trim());
    } else groups.push({ who: s.who, start: tm.start, end: tm.end, say: [s.say.trim()] });
  });
  return groups.map((g) => `${t1(g.start)}-${t1(g.end)} s ${castOf(doc, g.who)?.name ?? g.who}: "${g.say.join(' ')}"`).join(' ');
}

/** Prompt Flow (Omni 1.2 Flash) cho MỘT clip: tờ storyboard là ảnh tham chiếu 3, cảnh theo mốc giây, lời thoại có mốc. */
export function buildClipPrompt(doc: StoryboardDoc, clip: StoryboardClip, timing: StoryboardClipTiming): string {
  const n = clip.shots.length;
  const board =
    `REFERENCE IMAGE 3 is a STORYBOARD SHEET: a grid of ${n} numbered panels used ONLY as the shot plan. SHOT i must match panel i ` +
    `(framing, camera angle, location, props, action, people). The video itself is always ONE single full-screen vertical picture: ` +
    `never show a grid, split screen, panel borders or panel numbers. From the very first frame at 0.0 s the picture is already ` +
    `live-action SHOT 1; the storyboard sheet itself, paper, handwriting or any printed text never appear on screen.`;

  const used: string[] = [];
  for (const s of clip.shots) if (!used.includes(s.where)) used.push(s.where);
  const locName = (id: string) => (locOf(doc, id)?.name ?? id).toUpperCase();
  const locs = used.map((id) => `${locName(id)} = ${noDot(locOf(doc, id)?.description ?? id)}.`).join(' ');

  const shots = clip.shots
    .map((s, i) => {
      const tm = timing.shots[i]!;
      const frame = frameOf(s);
      const action = s.insert ? `Cutaway illustrating the words: ${s.action.replace(/^INSERT:\s*/i, '').trim()}` : s.action.trim();
      const who = castOf(doc, s.who)?.name ?? s.who;
      const sound = s.insert ? `${who} voice continues off-screen` : `${who} on camera, lips synced`;
      const then = i === n - 1 ? '' : s.cut === 'whip' ? ' Then FAST WHIP PAN.' : ' Then HARD CUT.';
      return `SHOT ${i + 1} (${t1(tm.start)}-${t1(tm.end)} s, ${frame}, ${locName(s.where)}): ${sentence(action)} Sound: ${sound}, words heard during this shot: "${s.say.trim()}".${then}`;
    })
    .join(' ');

  const speakers: StoryboardCast[] = [];
  for (const s of clip.shots) {
    const c = castOf(doc, s.who);
    if (c && !speakers.includes(c)) speakers.push(c);
  }
  const voices = speakers.filter((c) => c.voice.trim()).map((c) => `VOICE of ${c.name}: ${noDot(c.voice)}.`).join(' ');

  return [
    board,
    `${doc.style.trim() || DEFAULT_STYLE} This ${clip.duration}-second clip is ${n} shots joined by cuts at the exact times given, same people, same light, continuous dialogue running across the cuts.`,
    `LOCATIONS: ${locs}`,
    shots,
    voices,
    'The speaking starts immediately at 0.0 s and never pauses; when the speaker is on camera the lips are synced, otherwise the voice continues over the shot.',
    `DIALOGUE, exact words, Vietnamese: ${dialogueLines(doc, clip, timing)}`,
  ].filter(Boolean).join(' ');
}
