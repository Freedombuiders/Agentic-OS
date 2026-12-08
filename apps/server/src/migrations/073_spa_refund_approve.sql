-- Lenxy SMP — hoàn tiền vượt ngưỡng phải được duyệt (11-backend-postgres-s3.md mục 6.3, 04-business-rules.md mục 1).
-- Ngưỡng đọc từ env SPA_REFUND_APPROVAL_THRESHOLD (đồng, mặc định 5.000.000; 0 = mọi khoản hoàn đều cần duyệt).
-- Khoản hoàn lớn hơn ngưỡng chỉ người có quyền 'order.refund.approve' mới làm được (người đó tự duyệt khi thao tác);
-- không có quyền → 403 refund_approval_required. Gán cho role_admin như các quyền tiền nhạy cảm khác (order.refund).
INSERT INTO spa_permission (key, group_key, label, sensitive, sort) VALUES
  ('order.refund.approve', 'order', 'Duyệt hoàn tiền vượt ngưỡng', 1, 255);
INSERT INTO spa_role_permission (role_id, perm_key) VALUES
  ('role_admin', 'order.refund.approve');
