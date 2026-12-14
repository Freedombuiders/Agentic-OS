// Hàm tương thích SQLite cho mã cũ chạy trên Postgres (pg/compat). Bộ dịch đổi tên lời gọi sang các hàm sqlite_* này:
//   datetime() → sqlite_datetime, date() → sqlite_date, strftime() → sqlite_strftime, julianday() → sqlite_julianday.
// Thời điểm lưu dạng text như SQLite ('YYYY-MM-DD HH:MM:SS' giờ UTC, hoặc ISO có 'T'/'Z').
// 'localtime' dùng múi giờ phiên (pool đặt theo múi giờ của tiến trình Node, xem pg/compat/db.ts).
import { sql, type Kysely } from 'kysely';

const UP: string[] = [
  // Đọc một thời điểm SQLite (+ bộ biến đổi) thành timestamp UTC không múi giờ.
  `CREATE FUNCTION sqlite_ts(t text, mods text[]) RETURNS timestamp LANGUAGE plpgsql STABLE AS $$
  DECLARE
    ts timestamp;
    m text;
    num text;
    unit text;
    is_epoch boolean := 'unixepoch' = ANY (coalesce(mods, ARRAY[]::text[]));
  BEGIN
    IF t IS NULL THEN RETURN NULL; END IF;
    IF lower(t) = 'now' THEN
      ts := now() AT TIME ZONE 'UTC';
    ELSIF t ~ '^-?[0-9]+(\\.[0-9]+)?$' THEN
      IF is_epoch THEN ts := to_timestamp(t::double precision) AT TIME ZONE 'UTC';
      ELSE ts := to_timestamp((t::double precision - 2440587.5) * 86400) AT TIME ZONE 'UTC';
      END IF;
    ELSE
      BEGIN
        ts := t::timestamptz AT TIME ZONE 'UTC';
        IF t !~ '(Z|[+-][0-9]{2}(:?[0-9]{2})?)$' THEN ts := t::timestamp; END IF;
      EXCEPTION WHEN others THEN RETURN NULL;
      END;
    END IF;
    FOREACH m IN ARRAY coalesce(mods, ARRAY[]::text[]) LOOP
      m := lower(trim(m));
      IF m = 'unixepoch' THEN CONTINUE;
      ELSIF m = 'localtime' THEN ts := (ts AT TIME ZONE 'UTC') AT TIME ZONE current_setting('TimeZone');
      ELSIF m = 'utc' THEN ts := (ts AT TIME ZONE current_setting('TimeZone')) AT TIME ZONE 'UTC';
      ELSIF m = 'start of day' THEN ts := date_trunc('day', ts);
      ELSIF m = 'start of month' THEN ts := date_trunc('month', ts);
      ELSIF m = 'start of year' THEN ts := date_trunc('year', ts);
      ELSIF m ~ '^[+-]?[0-9]+(\\.[0-9]+)? *[a-z]+$' THEN
        num := substring(m FROM '^([+-]?[0-9]+(?:\\.[0-9]+)?)');
        unit := rtrim(trim(substring(m FROM '[a-z]+$')), 's');
        ts := ts + (num || ' ' || unit)::interval;
      ELSE RETURN NULL;
      END IF;
    END LOOP;
    RETURN ts;
  END $$`,
  `CREATE FUNCTION sqlite_datetime(t text, VARIADIC mods text[] DEFAULT ARRAY[]::text[]) RETURNS text LANGUAGE sql STABLE AS $$
    SELECT to_char(sqlite_ts(t, mods), 'YYYY-MM-DD HH24:MI:SS') $$`,
  `CREATE FUNCTION sqlite_date(t text, VARIADIC mods text[] DEFAULT ARRAY[]::text[]) RETURNS text LANGUAGE sql STABLE AS $$
    SELECT to_char(sqlite_ts(t, mods), 'YYYY-MM-DD') $$`,
  `CREATE FUNCTION sqlite_julianday(t text, VARIADIC mods text[] DEFAULT ARRAY[]::text[]) RETURNS double precision LANGUAGE sql STABLE AS $$
    SELECT extract(epoch FROM sqlite_ts(t, mods)) / 86400.0 + 2440587.5 $$`,
  `CREATE FUNCTION sqlite_strftime(fmt text, t text, VARIADIC mods text[] DEFAULT ARRAY[]::text[]) RETURNS text LANGUAGE plpgsql STABLE AS $$
  DECLARE
    ts timestamp := sqlite_ts(t, mods);
    out text := '';
    i int := 1;
    c text;
  BEGIN
    IF ts IS NULL THEN RETURN NULL; END IF;
    WHILE i <= length(fmt) LOOP
      c := substr(fmt, i, 1);
      IF c = '%' AND i < length(fmt) THEN
        i := i + 1;
        c := substr(fmt, i, 1);
        out := out || CASE c
          WHEN 'Y' THEN to_char(ts, 'YYYY') WHEN 'm' THEN to_char(ts, 'MM') WHEN 'd' THEN to_char(ts, 'DD')
          WHEN 'H' THEN to_char(ts, 'HH24') WHEN 'M' THEN to_char(ts, 'MI') WHEN 'S' THEN to_char(ts, 'SS')
          WHEN 'f' THEN to_char(ts, 'SS.MS') WHEN 'j' THEN to_char(ts, 'DDD') WHEN 'w' THEN extract(dow FROM ts)::int::text
          WHEN 'W' THEN lpad(((extract(doy FROM ts)::int + 6 - ((extract(dow FROM ts)::int + 6) % 7)) / 7)::text, 2, '0')
          WHEN 's' THEN floor(extract(epoch FROM ts))::bigint::text WHEN 'J' THEN (extract(epoch FROM ts) / 86400.0 + 2440587.5)::text
          WHEN '%' THEN '%' ELSE '%' || c END;
      ELSE
        out := out || c;
      END IF;
      i := i + 1;
    END LOOP;
    RETURN out;
  END $$`,
  `CREATE FUNCTION sqlite_unixepoch(t text, VARIADIC mods text[] DEFAULT ARRAY[]::text[]) RETURNS bigint LANGUAGE sql STABLE AS $$
    SELECT floor(extract(epoch FROM sqlite_ts(t, mods)))::bigint $$`,
  // SUM(điều kiện) của SQLite (true = 1).
  `CREATE FUNCTION sqlite_bool_add(acc bigint, v boolean) RETURNS bigint LANGUAGE sql IMMUTABLE AS $$
    SELECT acc + CASE WHEN v THEN 1 ELSE 0 END $$`,
  `CREATE AGGREGATE sum(boolean) (SFUNC = sqlite_bool_add, STYPE = bigint, INITCOND = '0')`,
  // ROUND(số thực, n) — Postgres chỉ có cho numeric.
  `CREATE FUNCTION round(x double precision, n integer) RETURNS double precision LANGUAGE sql IMMUTABLE AS $$
    SELECT round(x::numeric, n)::double precision $$`,
  // json_extract(text, '$.a.b' | '$[0]') → text (SQLite trả đúng kiểu; ở đây số thành chuỗi, nơi gọi tự đổi).
  `CREATE FUNCTION sqlite_json_extract(j text, path text) RETURNS text LANGUAGE plpgsql IMMUTABLE AS $$
  DECLARE
    parts text[];
  BEGIN
    IF j IS NULL OR path IS NULL THEN RETURN NULL; END IF;
    parts := regexp_split_to_array(regexp_replace(regexp_replace(path, '^\\$\\.?', ''), '\\[([0-9]+)\\]', '.\\1', 'g'), '\\.');
    parts := array_remove(parts, '');
    RETURN j::jsonb #>> parts;
  EXCEPTION WHEN others THEN RETURN NULL;
  END $$`,
  `CREATE FUNCTION sqlite_json_array_length(j text) RETURNS bigint LANGUAGE plpgsql IMMUTABLE AS $$
  BEGIN
    IF j IS NULL THEN RETURN NULL; END IF;
    RETURN jsonb_array_length(j::jsonb);
  EXCEPTION WHEN others THEN RETURN NULL;
  END $$`,
  // GROUP_CONCAT(x[, sep]) với x bất kỳ kiểu (bộ dịch ép ::text).
  `CREATE FUNCTION sqlite_gc_acc(acc text, v text, sep text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
    SELECT CASE WHEN v IS NULL THEN acc WHEN acc IS NULL THEN v ELSE acc || sep || v END $$`,
  `CREATE FUNCTION sqlite_gc_acc1(acc text, v text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
    SELECT sqlite_gc_acc(acc, v, ',') $$`,
  `CREATE AGGREGATE group_concat(text) (SFUNC = sqlite_gc_acc1, STYPE = text)`,
  `CREATE AGGREGATE group_concat(text, text) (SFUNC = sqlite_gc_acc, STYPE = text)`,
];

export async function up(db: Kysely<unknown>): Promise<void> {
  for (const q of UP) await sql.raw(q).execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  for (const q of [
    'DROP AGGREGATE IF EXISTS group_concat(text, text)',
    'DROP AGGREGATE IF EXISTS group_concat(text)',
    'DROP FUNCTION IF EXISTS sqlite_gc_acc1(text, text)',
    'DROP FUNCTION IF EXISTS sqlite_gc_acc(text, text, text)',
    'DROP FUNCTION IF EXISTS sqlite_json_array_length(text)',
    'DROP FUNCTION IF EXISTS sqlite_json_extract(text, text)',
    'DROP FUNCTION IF EXISTS round(double precision, integer)',
    'DROP AGGREGATE IF EXISTS sum(boolean)',
    'DROP FUNCTION IF EXISTS sqlite_bool_add(bigint, boolean)',
    'DROP FUNCTION IF EXISTS sqlite_unixepoch(text, text[])',
    'DROP FUNCTION IF EXISTS sqlite_strftime(text, text, text[])',
    'DROP FUNCTION IF EXISTS sqlite_julianday(text, text[])',
    'DROP FUNCTION IF EXISTS sqlite_date(text, text[])',
    'DROP FUNCTION IF EXISTS sqlite_datetime(text, text[])',
    'DROP FUNCTION IF EXISTS sqlite_ts(text, text[])',
  ])
    await sql.raw(q).execute(db);
}
