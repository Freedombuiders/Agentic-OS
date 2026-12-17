import { sql, type Kysely } from 'kysely';

// Import only completed jobs. Existing library entries (including their edited cast and posts) take precedence.
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    WITH jobs AS (
      SELECT 'studio' AS source, id, coalesce(nullif(title, ''), template_name) AS title,
        output_path, options_json::jsonb->>'brandId' AS brand, updated_at
      FROM studio_jobs WHERE status = 'done' AND output_path IS NOT NULL
      UNION ALL
      SELECT 'ugc', id, coalesce(nullif(title, ''), 'Video UGC'), output_path,
        (SELECT ref->>'id' FROM jsonb_array_elements(refs_json::jsonb) ref WHERE ref->>'kind' = 'thuong-hieu' LIMIT 1), updated_at
      FROM ugc_jobs WHERE status = 'done' AND output_path IS NOT NULL
    ), added AS (
      INSERT INTO vl_videos (id, title, file_path, brand_id, source, source_id, created_at, updated_at)
      SELECT 'vd_' || substr(md5(source || ':' || id), 1, 16), left(title, 200), output_path, brand, source, id, updated_at, updated_at
      FROM jobs j WHERE NOT EXISTS (SELECT 1 FROM vl_videos v WHERE v.file_path = j.output_path)
      ON CONFLICT DO NOTHING RETURNING id, source, source_id
    ), people AS (
      SELECT a.id, c.id AS kol, row_number() OVER (PARTITION BY a.id ORDER BY min(r.ord)) - 1 AS pos
      FROM added a JOIN ugc_jobs j ON a.source = 'ugc' AND j.id = a.source_id
      CROSS JOIN LATERAL jsonb_array_elements(j.refs_json::jsonb) WITH ORDINALITY r(ref, ord)
      JOIN cast_characters c ON c.id = r.ref->>'id'
      WHERE r.ref->>'kind' = 'nhan-vat' GROUP BY a.id, c.id
    )
    INSERT INTO vl_video_kols (video_id, kol_id, role, position)
    SELECT id, kol, CASE pos WHEN 0 THEN 'main' WHEN 1 THEN 'second' ELSE 'extra' END, pos FROM people
  `.execute(db);
}
