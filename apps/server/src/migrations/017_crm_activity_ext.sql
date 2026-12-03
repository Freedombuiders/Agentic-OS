-- Hoạt động nhập từ nguồn ngoài (vd nhật ký tiếp cận 10X) có mã ngoài để nhập lại không bị trùng.
ALTER TABLE crm_activities ADD COLUMN external_id TEXT;
CREATE UNIQUE INDEX crm_activities_ext ON crm_activities(external_id) WHERE external_id IS NOT NULL;
