// Codec giữa kiểu Postgres và DTO của API. Xem docs/lenxy-smp/11-backend-postgres-s3.md mục 4.
//
// Vì sao cần: driver `pg` trả bigint dưới dạng CHUỖI. Đưa "100000" vào code tính tiền đang dùng
// Number.isFinite() sẽ thành 0 — tức số đã thu biến mất. Mọi cột tiền/đếm phải đi qua toSafeInt.
import { sql, type RawBuilder } from 'kysely';

export class SpaCodecError extends Error {}

/** bigint/int8 → number. Ném lỗi thay vì làm tròn khi vượt Number.MAX_SAFE_INTEGER hoặc không phải số nguyên. */
export function toSafeInt(v: unknown): number {
  let n: number;
  if (typeof v === 'number') n = v;
  else if (typeof v === 'bigint') {
    if (v > BigInt(Number.MAX_SAFE_INTEGER) || v < BigInt(Number.MIN_SAFE_INTEGER)) {
      throw new SpaCodecError(`Số nguyên vượt giới hạn an toàn: ${v}`);
    }
    n = Number(v);
  } else if (typeof v === 'string' && /^-?\d+$/.test(v.trim())) n = Number(v.trim());
  else throw new SpaCodecError(`Không đọc được số nguyên từ giá trị: ${String(v)}`);
  if (!Number.isSafeInteger(n)) throw new SpaCodecError(`Số nguyên vượt giới hạn an toàn: ${String(v)}`);
  return n;
}

/** Múi giờ nghiệp vụ: mọi DTO thời điểm trả ISO kèm +07:00 (03-api-spec.md). */
export const SPA_TZ = 'Asia/Ho_Chi_Minh';

/**
 * timestamptz → "YYYY-MM-DDTHH:MM:SS+07:00", định dạng ngay trong SQL.
 * Làm ở DB thay vì ở JS để không phụ thuộc parser của từng driver (pg trả Date, PGlite khác) hay múi giờ máy chủ.
 */
export function isoVn(column: string): RawBuilder<string> {
  return sql<string>`to_char(${sql.ref(column)} AT TIME ZONE ${sql.lit(SPA_TZ)}, 'YYYY-MM-DD"T"HH24:MI:SS"+07:00"')`;
}

/** date → "YYYY-MM-DD" (ngày lịch, không có giờ, không đổi múi giờ). */
export function ymd(column: string): RawBuilder<string> {
  return sql<string>`to_char(${sql.ref(column)}, 'YYYY-MM-DD')`;
}

const YMD = /^\d{4}-\d{2}-\d{2}$/;

/** Ngày lịch người dùng nhập. Rỗng → null; sai khuôn → null kèm cờ để tầng trên báo 422. */
export function parseYmd(v: string | null | undefined): { ok: true; value: string | null } | { ok: false } {
  if (v === null || v === undefined || v.trim() === '') return { ok: true, value: null };
  const s = v.trim();
  if (!YMD.test(s)) return { ok: false };
  const d = new Date(`${s}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s) return { ok: false };
  return { ok: true, value: s };
}

/** Văn bản `date` của Postgres ("YYYY-MM-DD") giữ nguyên. Năm âm/BC không dùng trong nghiệp vụ → ném lỗi. */
export function pgDateText(v: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) throw new SpaCodecError(`Ngày không đọc được: ${v}`);
  return v;
}

const pad2 = (n: number): string => String(n).padStart(2, '0');

/** Một thời điểm → ISO cố định +07:00, không phụ thuộc múi giờ của máy chạy. */
export function toIsoVn(d: Date): string {
  if (Number.isNaN(d.getTime())) throw new SpaCodecError('Thời điểm không hợp lệ');
  const t = new Date(d.getTime() + 7 * 3600_000);
  return `${t.getUTCFullYear()}-${pad2(t.getUTCMonth() + 1)}-${pad2(t.getUTCDate())}T${pad2(t.getUTCHours())}:${pad2(t.getUTCMinutes())}:${pad2(t.getUTCSeconds())}+07:00`;
}

/**
 * Văn bản `timestamptz` của Postgres ("2026-12-08 08:00:00.123+00", "...+05:30") → ISO +07:00.
 * Bỏ phần nghìn giây: DTO của spa chỉ cần đến giây.
 */
export function pgTimestamptzToIso(v: string): string {
  const m = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})(\.\d+)?([+-]\d{2})(?::?(\d{2}))?$/.exec(v.trim());
  if (!m) throw new SpaCodecError(`Thời điểm không đọc được: ${v}`);
  return toIsoVn(new Date(`${m[1]}T${m[2]}${m[3] ?? ''}${m[4]}:${m[5] ?? '00'}`));
}
