// Lenxy SMP — cầu nối từ đơn hàng sang thẻ liệu trình.
//
// VÌ SAO FILE NÀY CHỈ CÒN LÀ CẦU NỐI:
// Lúc lát cắt bán hàng được viết, lát cắt "Thẻ & liệu trình" chưa có, nên file này từng
// chứa một bản phát hành thẻ riêng. Nay bảng và quy tắc thẻ đã có chủ ở modules/spa/card,
// và ở đó mới là bản có thẩm quyền: nó ghi audit, đặt `paid` theo trạng thái đơn, chặn đơn
// nháp/đã huỷ, và đếm thẻ theo TỪNG DÒNG nên mua hai gói giống nhau trong một đơn vẫn ra
// hai thẻ. Bản cũ ở đây đếm theo package_id nên chỉ ra một thẻ — khách trả tiền hai gói mà
// chỉ nhận một. Vì vậy file này nay uỷ quyền hoàn toàn, không còn logic phát hành riêng.
import type Database from 'better-sqlite3';
import { issueCardsForOrder as issueFromCardSlice } from '../card/repo.js';

export interface IssueCardsResult {
  /** 'skipped' = bảng thẻ chưa có; 'none' = đơn không có dòng gói; 'issued' = đã phát hành. */
  outcome: 'skipped' | 'none' | 'issued';
  cardIds: string[];
  reason?: string;
}

/** Bảng đã tồn tại chưa? Dùng cho mọi chỗ phụ thuộc vào lát cắt chạy sau. */
export function tableExists(db: Database.Database, name: string): boolean {
  const row = db.prepare("SELECT 1 AS ok FROM sqlite_master WHERE type = 'table' AND name = ?").get(name) as
    | { ok: number }
    | undefined;
  return !!row;
}

/**
 * Phát hành thẻ liệu trình cho mọi dòng kind = 'goi_lieu_trinh' của một đơn.
 * Gọi trong cùng transaction với lệnh ghi đơn; an toàn khi gọi lại (bản ở lát thẻ tự chống trùng).
 *
 * Lưu ý về hành vi: nếu đơn CÓ dòng gói nhưng không gắn khách hàng, bản ở lát thẻ ném lỗi 409
 * và cả lệnh ghi đơn bị cuộn lại. Đó là chủ ý: thẻ luôn thuộc về một khách, nên thà không bán
 * được đơn còn hơn thu tiền của khách rồi lặng lẽ không phát hành thẻ.
 */
export function issueCardsForOrder(
  db: Database.Database,
  orderId: string,
  actorId: string,
  log: (msg: string) => void = () => {},
): IssueCardsResult {
  if (!tableExists(db, 'spa_card') || !tableExists(db, 'spa_card_item') || !tableExists(db, 'spa_package')) {
    const reason = 'Bảng spa_card chưa tồn tại (migration 064 chưa chạy) — bỏ qua phát hành thẻ.';
    log(`[spa.order] ${reason} đơn=${orderId}`);
    return { outcome: 'skipped', cardIds: [], reason };
  }
  const cards = issueFromCardSlice(db as never, orderId, actorId);
  return { outcome: cards.length ? 'issued' : 'none', cardIds: cards.map((c) => c.id) };
}
