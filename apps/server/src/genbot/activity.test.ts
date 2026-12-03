import { describe, expect, it } from 'vitest';
import { GenbotActivity, liveOf } from './activity.js';

describe('liveOf', () => {
  it('rảnh: trả luồng chính để mở chat', () => {
    expect(liveOf({ id: 'b', busy: false, activity: 'idle', threadId: 't1', mainThreadId: 'm', tasks: [] })).toMatchObject({ status: 'idle', threadId: 'm', title: null });
  });
  it('đang làm: lấy luồng và tiêu đề của việc đang chạy', () => {
    const l = liveOf({ id: 'b', busy: true, activity: 'working', mainThreadId: 'm', tasks: [
      { threadId: 'a', title: 'Cũ', busy: false, activity: 'idle' },
      { threadId: 'x', title: 'Viết kịch bản', busy: true, activity: 'working', turnStartedAt: 5 },
    ] });
    expect(l).toMatchObject({ status: 'working', threadId: 'x', title: 'Viết kịch bản', since: 5 });
  });
  it('chờ duyệt thắng đang làm', () => {
    const l = liveOf({ id: 'b', busy: true, tasks: [
      { threadId: 'x', busy: true, activity: 'working' },
      { threadId: 'y', title: 'Đăng bài', busy: true, activity: 'waiting-on-you' },
    ] });
    expect(l).toMatchObject({ status: 'waiting', threadId: 'y', title: 'Đăng bài' });
  });
});

describe('GenbotActivity.apply', () => {
  it('gộp tasksPartial, xoá bot bị xoá', () => {
    const a = new GenbotActivity();
    a.apply({ kind: 'bot', bot: { id: 'b', tasks: [{ threadId: 'a', title: 'A' }, { threadId: 'c', title: 'C' }] } });
    a.apply({ kind: 'bot', tasksPartial: true, bot: { id: 'b', busy: true, tasks: [{ threadId: 'a', title: 'A2', busy: true }] } });
    const bots = (a as unknown as { bots: Map<string, { tasks: { title: string }[] }> }).bots;
    expect(bots.get('b')!.tasks.map((t) => t.title).sort()).toEqual(['A2', 'C']);
    a.apply({ kind: 'bot.deleted', botId: 'b' });
    expect(bots.has('b')).toBe(false);
  });
});
