// Lenxy SMP — 5 bất biến ở 04-business-rules.md mục 9, viết thành hàm kiểm chạy được trên
// toàn bộ dữ liệu. Dùng trong test (money.test.ts) và gọi lại được sau mỗi lần di trú hoặc
// mỗi đêm. Bất biến nào phụ thuộc bảng của lát cắt khác thì bỏ qua khi bảng chưa tồn tại,
// để lát cắt bán hàng tự kiểm được phần của mình.

export interface SpaInvariantViolation {
  /** 1..5 theo đúng số thứ tự trong tài liệu. */
  rule: 1 | 2 | 3 | 4 | 5;
  entity: string;
  entityId: string;
  message: string;
}

export interface SpaInvariantReport {
  violations: SpaInvariantViolation[];
  /** Bất biến bị bỏ qua vì bảng của lát cắt khác chưa có. */
  skipped: { rule: 3 | 4; reason: string }[];
}
