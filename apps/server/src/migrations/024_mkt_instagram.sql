-- Instagram qua Composio: tài khoản IG nối (gộp theo ig_user_id vì cùng một tài khoản có thể nối nhiều lần).
CREATE TABLE mkt_ig_accounts (
  ig_user_id           TEXT PRIMARY KEY,
  connected_account_id TEXT,
  username             TEXT,
  checked_at           TEXT
);
