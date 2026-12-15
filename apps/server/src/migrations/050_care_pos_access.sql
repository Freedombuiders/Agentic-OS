-- Existing integrations retain their read permissions. New links default to catalog only.
ALTER TABLE care_account_assignments ADD COLUMN pos_access TEXT NOT NULL DEFAULT 'products'
  CHECK (pos_access IN ('products', 'extended'));
UPDATE care_account_assignments SET pos_access='extended' WHERE pos_shop_id IS NOT NULL;
