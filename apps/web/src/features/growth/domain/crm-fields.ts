// Tự sinh từ mảng trường của plugin 10X (main.js) — giữ nguyên nhãn/lựa chọn/hướng dẫn.
import type { FieldDef } from '../lib/fields'

export const LEAD_FIELDS: FieldDef[] = [
 {
  "key": "name",
  "label": "Tên lead",
  "type": "text",
  "required": true,
  "essential": true,
  "aliases": [
   "ten",
   "ho ten",
   "name"
  ]
 },
 {
  "key": "phone",
  "label": "Số điện thoại",
  "type": "text",
  "essential": true,
  "aliases": [
   "sdt",
   "dien thoai",
   "phone"
  ]
 },
 {
  "key": "email",
  "label": "Email",
  "type": "text",
  "aliases": [
   "email"
  ]
 },
 {
  "key": "area",
  "label": "Khu vực",
  "type": "text",
  "essential": true,
  "aliases": [
   "khu vuc",
   "dia chi",
   "tinh"
  ]
 },
 {
  "key": "campaignId",
  "label": "Chiến dịch",
  "type": "ref",
  "refKind": "campaign",
  "essential": true,
  "aliases": [
   "chien dich"
  ]
 },
 {
  "key": "channelId",
  "label": "Kênh",
  "type": "ref",
  "refKind": "channel",
  "essential": true,
  "aliases": [
   "kenh"
  ]
 },
 {
  "key": "contentId",
  "label": "Nội dung tạo ra lead",
  "type": "ref",
  "refKind": "content",
  "aliases": [
   "noi dung"
  ]
 },
 {
  "key": "whoHypothesisId",
  "label": "Giả thuyết WHO",
  "type": "ref",
  "refKind": "who"
 },
 {
  "key": "owner",
  "label": "Người phụ trách",
  "type": "text",
  "aliases": [
   "phu trach"
  ]
 },
 {
  "key": "notes",
  "label": "Ghi chú",
  "type": "longtext",
  "aliases": [
   "ghi chu"
  ]
 }
]

export const OFFER_FIELDS: FieldDef[] = [
 {
  "key": "context",
  "label": "Bối cảnh",
  "type": "longtext",
  "essential": true
 },
 {
  "key": "problem",
  "label": "Vấn đề",
  "type": "longtext",
  "essential": true
 },
 {
  "key": "goals",
  "label": "Mục tiêu",
  "type": "longtext",
  "essential": true
 },
 {
  "key": "scope",
  "label": "Phạm vi",
  "type": "longtext",
  "essential": true
 },
 {
  "key": "method",
  "label": "Phương pháp",
  "type": "longtext",
  "essential": true
 },
 {
  "key": "phases",
  "label": "Giai đoạn",
  "type": "longtext",
  "essential": true
 },
 {
  "key": "deliverables",
  "label": "Sản phẩm bàn giao",
  "type": "longtext",
  "essential": true
 },
 {
  "key": "acceptanceCriteria",
  "label": "Tiêu chuẩn nghiệm thu",
  "type": "longtext",
  "essential": true
 },
 {
  "key": "timeline",
  "label": "Tiến độ",
  "type": "longtext",
  "essential": true
 },
 {
  "key": "designFee",
  "label": "Phí tư vấn (do Tony Hoang quyết định)",
  "type": "money",
  "essential": true,
  "min": 0,
  "guide": {
   "meaning": "Phí tư vấn đề xuất cho khách. Plugin KHÔNG tự đặt phí.",
   "who": "Quản lý Tony Hoang.",
   "how": "Số VND.",
   "example": "65.000.000",
   "source": "Bảng giá / quyết định của quản lý.",
   "valid": "Số không âm.",
   "warn": "Không ghi chi phí phần mềm bên thứ ba hay cam kết pháp lý ở đây."
  }
 },
 {
  "key": "paymentTerms",
  "label": "Thanh toán",
  "type": "longtext",
  "essential": true
 },
 {
  "key": "inputConditions",
  "label": "Điều kiện đầu vào",
  "type": "longtext",
  "essential": true
 },
 {
  "key": "exclusions",
  "label": "Phạm vi loại trừ",
  "type": "longtext",
  "essential": true
 },
 {
  "key": "risks",
  "label": "Rủi ro",
  "type": "longtext",
  "essential": true
 },
 {
  "key": "nextStep",
  "label": "Bước tiếp theo",
  "type": "longtext",
  "essential": true
 }
]

