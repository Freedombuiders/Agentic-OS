import type { DreamVideoFull } from '@aios/shared';

/** Escape một ô CSV: có dấu phẩy, ngoặc kép hoặc xuống dòng thì bọc ngoặc kép. */
export function csvCell(v: string | number | null | undefined): string {
  const s = v === null || v === undefined ? '' : String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

const round2 = (n: number | null) => (n === null ? '' : Math.round(n * 100) / 100);

/** CSV UTF-8 có BOM để Excel đọc đúng tiếng Việt. */
export function videosToCsv(videos: DreamVideoFull[]): string {
  const head = ['Kênh', 'Tiêu đề', 'Link', 'Ngày đăng', 'Lượt xem', 'Thích', 'Bình luận', 'Chia sẻ', 'Tương tác %', 'Hệ số ×', 'Đã phân tích'];
  const rows = videos.map((v) => [
    v.channelName, v.title, v.url, v.postedAt ? v.postedAt.slice(0, 10) : '', v.views, v.likes, v.comments, v.shares,
    round2(v.engagement), round2(v.ratio), v.analysisStatus === 'done' ? 'có' : 'không',
  ]);
  return '﻿' + [head, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}
