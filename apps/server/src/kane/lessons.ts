// Gửi giả thuyết Kane sang sổ bài học (Học từ bài đăng › Playbook) dưới dạng bài học "gia-thuyet".
import { LessonError } from '../learn/playbook.js';
import { getLearnService } from '../learn/service.js';
import type { ServerContext } from '../context.js';
import type { KaneHypothesis } from '@aios/shared';
import { getFormat, getHypothesis, KaneError, setHypothesisLesson } from './store.js';

export async function sendHypothesisToLessons(ctx: ServerContext, id: string): Promise<KaneHypothesis> {
  const h = await getHypothesis(ctx, id);
  if (h.lessonPath) return h;
  const f = await getFormat(ctx, h.formatId);
  try {
    const lesson = await getLearnService(ctx).playbook.create(
          { title: `${f.name}: ${h.code} ${h.text}`.slice(0, 160), area: 'noi-dung', text: [h.text, h.evidence ? `Bằng chứng: ${h.evidence}` : '', `Nguồn: Kho nội dung Kane, format ${f.name}.`].filter(Boolean).join('\n\n') },
          { kind: 'system', id: 'kane' },
        );
    return await setHypothesisLesson(ctx, id, lesson.path);
  } catch (e) {
    if (e instanceof LessonError) throw new KaneError(e.message, 409);
    throw e;
  }
}
