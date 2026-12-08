-- [BW] Bán hàng đa kênh: kênh sàn (khoá mã hoá), SKU theo size, đơn + dòng hàng, biến động kho, nhật ký đồng bộ.
-- Tiền số nguyên VND. Thời gian ISO UTC. is_demo = 1: dữ liệu mẫu, xoá được một lần ở màn Kênh bán.

CREATE TABLE com_channels (
  id              TEXT PRIMARY KEY,           -- tiktokshop | shopee | lazada | website | facebook | pos
  shop_name       TEXT NOT NULL DEFAULT '',
  status          TEXT NOT NULL DEFAULT 'chua-noi' CHECK (status IN ('chua-noi','da-noi','loi')),
  credentials_enc TEXT,                       -- v1:... JSON các ô khoá (crypto.ts)
  auto_sync       INTEGER NOT NULL DEFAULT 1,
  cursor          TEXT,                       -- mốc thời gian (giây) lần đồng bộ thành công gần nhất
  last_sync_at    TEXT,
  last_error      TEXT,
  updated_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
INSERT INTO com_channels (id) VALUES ('tiktokshop'), ('shopee'), ('lazada'), ('website'), ('facebook'), ('pos');

CREATE TABLE com_skus (
  sku            TEXT PRIMARY KEY,            -- vd GT-BE-37
  product_slug   TEXT NOT NULL,               -- thư mục sản phẩm trong Bộ não (san-pham/<slug>)
  product_name   TEXT NOT NULL,
  color          TEXT NOT NULL DEFAULT '',
  size           TEXT NOT NULL DEFAULT '',
  price_vnd      INTEGER NOT NULL DEFAULT 0,
  stock          INTEGER NOT NULL DEFAULT 0,
  reorder_point  INTEGER NOT NULL DEFAULT 5,
  active         INTEGER NOT NULL DEFAULT 1,
  is_demo        INTEGER NOT NULL DEFAULT 0,
  updated_at     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX com_skus_product ON com_skus(product_slug, color, size);

-- Mã SKU trên sàn → SKU nội bộ (seller_sku trùng mã nội bộ thì không cần dòng ở đây).
CREATE TABLE com_sku_map (
  channel_id  TEXT NOT NULL,
  ext_sku_id  TEXT NOT NULL,
  sku         TEXT NOT NULL REFERENCES com_skus(sku) ON DELETE CASCADE,
  PRIMARY KEY (channel_id, ext_sku_id)
);

CREATE TABLE com_orders (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  channel_id     TEXT NOT NULL,
  ext_id         TEXT NOT NULL,
  status         TEXT NOT NULL DEFAULT 'cho-xac-nhan'
                 CHECK (status IN ('cho-xac-nhan','cho-lay-hang','dang-giao','da-giao','hoan-tra','huy')),
  ext_status     TEXT NOT NULL DEFAULT '',
  customer_name  TEXT NOT NULL DEFAULT '',
  phone          TEXT NOT NULL DEFAULT '',
  phone_norm     TEXT NOT NULL DEFAULT '',
  address        TEXT NOT NULL DEFAULT '',
  province       TEXT NOT NULL DEFAULT '',
  total_vnd      INTEGER NOT NULL DEFAULT 0,
  shipping_vnd   INTEGER NOT NULL DEFAULT 0,
  discount_vnd   INTEGER NOT NULL DEFAULT 0,
  payment_method TEXT NOT NULL DEFAULT '',
  cod            INTEGER NOT NULL DEFAULT 0,
  note           TEXT NOT NULL DEFAULT '',
  return_reason  TEXT NOT NULL DEFAULT '',
  contact_id     INTEGER REFERENCES crm_contacts(id) ON DELETE SET NULL,
  stock_applied  INTEGER NOT NULL DEFAULT 0,  -- 1 = đơn này đang giữ hàng (đã trừ kho)
  is_demo        INTEGER NOT NULL DEFAULT 0,
  raw            TEXT,                        -- JSON gốc từ sàn (gọn), để tra lỗi
  ordered_at     TEXT NOT NULL,
  updated_at     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE (channel_id, ext_id)
);
CREATE INDEX com_orders_time ON com_orders(ordered_at);
CREATE INDEX com_orders_status ON com_orders(status);
CREATE INDEX com_orders_phone ON com_orders(phone_norm);
CREATE INDEX com_orders_contact ON com_orders(contact_id);

CREATE TABLE com_order_items (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id    INTEGER NOT NULL REFERENCES com_orders(id) ON DELETE CASCADE,
  sku         TEXT NOT NULL DEFAULT '',       -- '' = chưa khớp SKU nội bộ
  ext_sku_id  TEXT NOT NULL DEFAULT '',
  name        TEXT NOT NULL DEFAULT '',
  color       TEXT NOT NULL DEFAULT '',
  size        TEXT NOT NULL DEFAULT '',
  qty         INTEGER NOT NULL DEFAULT 1,
  price_vnd   INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX com_order_items_order ON com_order_items(order_id);
CREATE INDEX com_order_items_sku ON com_order_items(sku);

CREATE TABLE com_stock_moves (
  id      INTEGER PRIMARY KEY AUTOINCREMENT,
  sku     TEXT NOT NULL,
  delta   INTEGER NOT NULL,
  reason  TEXT NOT NULL,                      -- order | restock | adjust | import | demo
  ref     TEXT NOT NULL DEFAULT '',
  at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX com_stock_moves_sku ON com_stock_moves(sku, at);

CREATE TABLE com_sync_log (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  channel_id  TEXT NOT NULL,
  started_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  finished_at TEXT,
  ok          INTEGER NOT NULL DEFAULT 0,
  fetched     INTEGER NOT NULL DEFAULT 0,
  created     INTEGER NOT NULL DEFAULT 0,
  updated     INTEGER NOT NULL DEFAULT 0,
  error       TEXT
);
CREATE INDEX com_sync_log_channel ON com_sync_log(channel_id, id);
