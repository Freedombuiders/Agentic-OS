-- Lenxy SMP — ảnh minh hoạ sản phẩm & dịch vụ (một hoặc nhiều ảnh mỗi mục).
-- File nằm trên đĩa ở data/spa-media/<file>; bảng chỉ giữ tên file và thứ tự. Ảnh sort nhỏ nhất là ảnh bìa.
-- owner_kind/owner_id trỏ tới spa_product hoặc spa_service nên không khai khoá ngoại; xoá ảnh đi qua API.
-- Bản Postgres: modules/spa/db/migrations/0003_catalog_image.ts.
CREATE TABLE spa_catalog_image (
  id          TEXT PRIMARY KEY,
  owner_kind  TEXT NOT NULL CHECK (owner_kind IN ('product','service')),
  owner_id    TEXT NOT NULL,
  file        TEXT NOT NULL UNIQUE,
  mime        TEXT NOT NULL,
  size_bytes  INTEGER NOT NULL,
  width       INTEGER,
  height      INTEGER,
  sort        INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL,
  created_by  TEXT
);
CREATE INDEX spa_catalog_image_owner_idx ON spa_catalog_image (owner_kind, owner_id, sort);
