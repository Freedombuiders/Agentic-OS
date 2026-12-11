// Lenxy SMP — cầu nối từ đơn hàng sang thẻ liệu trình.
//
// VÌ SAO FILE NÀY CHỈ CÒN LÀ CẦU NỐI:
// Lúc lát cắt bán hàng được viết, lát cắt "Thẻ & liệu trình" chưa có, nên file này từng
// chứa một bản phát hành thẻ riêng. Nay bảng và quy tắc thẻ đã có chủ ở modules/spa/card,
// và ở đó mới là bản có thẩm quyền: nó ghi audit, đặt `paid` theo trạng thái đơn, chặn đơn
// nháp/đã huỷ, và đếm thẻ theo TỪNG DÒNG nên mua hai gói giống nhau trong một đơn vẫn ra
// hai thẻ. Bản cũ ở đây đếm theo package_id nên chỉ ra một thẻ — khách trả tiền hai gói mà
// chỉ nhận một. Vì vậy file này nay uỷ quyền hoàn toàn, không còn logic phát hành riêng.

export interface IssueCardsResult {
  /** 'skipped' = bảng thẻ chưa có; 'none' = đơn không có dòng gói; 'issued' = đã phát hành. */
  outcome: 'skipped' | 'none' | 'issued';
  cardIds: string[];
  reason?: string;
}
