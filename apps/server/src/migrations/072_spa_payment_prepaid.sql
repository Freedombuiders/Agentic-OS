-- Lenxy SMP — phiếu thu trả bằng ví trả trước phải trừ ví (11-backend-postgres-s3.md mục 6.2, 04-business-rules.md mục 4).
-- Dùng ví trả đơn = một spa_payment method 'tk_tra_truoc' VÀ một spa_prepaid_txn âm tương ứng, trong CÙNG transaction.
-- Cột mới ghi phiếu thu này trừ (hoặc hoàn về) ví nào; phiếu đối ứng / phiếu hoàn mang cùng ví với phiếu gốc.
--
-- Dữ liệu cũ nhập từ MySpa có phiếu 'tk_tra_truoc' không trừ ví: cột để NULL, KHÔNG sửa ngược. Đối ứng một phiếu cũ
-- như vậy cũng không cộng lại ví (vì trước đó ví chưa bị trừ).
ALTER TABLE spa_payment ADD COLUMN prepaid_card_id TEXT REFERENCES spa_prepaid_card(id);
CREATE INDEX spa_payment_prepaid_idx ON spa_payment(prepaid_card_id) WHERE prepaid_card_id IS NOT NULL;
