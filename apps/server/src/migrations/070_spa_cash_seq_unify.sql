-- Lenxy SMP — hợp nhất bộ đếm mã phiếu quỹ.
-- Lỗi: phiếu thu tự sinh khi bán hàng (order/repo.ts) lấy số từ bộ đếm 'cash', phiếu thu lập tay
-- (finance/repo.ts) lấy từ 'cash_in'; cả hai ra mã PT-xxxxxx. spa_cash_entry.code là UNIQUE nên khi
-- hai bộ đếm cùng đi tới một số, lệnh ghi thứ hai hỏng. Ngoài ra phiếu hoàn tiền (kind = 'chi') mang nhầm PT-.
-- Từ nay: PT- chỉ do 'cash_in' cấp, PC- chỉ do 'cash_out' cấp (ids.ts cashEntryCode). Bộ đếm 'cash' bỏ.
--
-- Đặt bộ đếm = lớn nhất trong ba nguồn, để không bao giờ cấp lại số đã dùng:
--   số hiện tại của chính nó, số hiện tại của 'cash' cũ (chỉ với PT), và (số lớn nhất đã có trong sổ quỹ) + 1.

UPDATE spa_seq SET next = MAX(
  next,
  COALESCE((SELECT next FROM spa_seq WHERE name = 'cash'), 1),
  COALESCE((SELECT MAX(CAST(substr(code, 4) AS INTEGER)) FROM spa_cash_entry WHERE code LIKE 'PT-%'), 0) + 1
) WHERE name = 'cash_in';

UPDATE spa_seq SET next = MAX(
  next,
  COALESCE((SELECT MAX(CAST(substr(code, 4) AS INTEGER)) FROM spa_cash_entry WHERE code LIKE 'PC-%'), 0) + 1
) WHERE name = 'cash_out';

DELETE FROM spa_seq WHERE name = 'cash';
