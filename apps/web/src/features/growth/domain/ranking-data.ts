// Hằng số Bước 3 (xếp hạng Top 20%) — sinh từ bundle plugin.
export interface Criterion { key: string; label: string; weight: number; required: boolean; autoRule: string; description: string }

export const DEFAULT_CRITERIA: Criterion[] = [
  {
    "key": "economic",
    "label": "Đóng góp kinh tế",
    "weight": 30,
    "required": true,
    "autoRule": "economic-minmax",
    "description": "Đóng góp sau thu hút, quy về 0–10 theo min–max trong nhóm đủ điều kiện."
  },
  {
    "key": "on-time-payment",
    "label": "Thanh toán đúng hạn",
    "weight": 15,
    "required": true,
    "autoRule": "on-time-payment",
    "description": "Từ lịch thanh toán (kỳ trả ≤ hạn); không có lịch thì theo số lần trễ: 0→10, 1→6, 2→3, ≥3→0."
  },
  {
    "key": "satisfaction",
    "label": "Kết quả và sự hài lòng",
    "weight": 15,
    "required": true,
    "autoRule": "satisfaction",
    "description": "Điểm hài lòng 0–10 trung bình các hợp đồng."
  },
  {
    "key": "referral",
    "label": "Khả năng giới thiệu",
    "weight": 20,
    "required": false,
    "autoRule": "referral",
    "description": "Giới thiệu đã xác minh: 0→0, 1→5, 2→8, ≥3→10. Có thể chấm tay nếu có tín hiệu giới thiệu rõ."
  },
  {
    "key": "ease-of-service",
    "label": "Mức độ thuận lợi phục vụ",
    "weight": 10,
    "required": false,
    "autoRule": "manual",
    "description": "Chấm tay 0–10: số lần đổi ý, mức phối hợp, khiếu nại."
  },
  {
    "key": "positioning-fit",
    "label": "Phù hợp định vị Tony Hoang",
    "weight": 10,
    "required": false,
    "autoRule": "manual",
    "description": "Chấm tay 0–10: chủ SME / doanh nghiệp vừa ngành mãi xanh, cần tinh gọn và tăng trưởng bằng AI, coi trọng phương pháp."
  }
]

export const MISSING_DATA_RULES: Record<string, string> = {
  "loai-khoi-xep-hang": "Loại khách thiếu tiêu chí bắt buộc khỏi xếp hạng (khuyến nghị)",
  "tinh-lai-trong-so": "Tính trên các tiêu chí có dữ liệu, chia lại trọng số (cần xác nhận)",
  "coi-thieu-la-0-da-xac-nhan": "Coi tiêu chí thiếu là 0 điểm (người dùng đã xác nhận)"
}

export const TIE_RULES: Record<string, string> = {
  "lay-het-dong-diem": "Lấy hết các khách đồng điểm tại ranh giới (nhóm có thể lớn hơn TopCount)",
  "cat-dung-so-luong": "Cắt đúng TopCount — đồng điểm xếp theo đóng góp sau thu hút, rồi theo mã khách"
}

export const REVENUE_BASIS: Record<string, string> = {
  "recognized": "Doanh thu ghi nhận",
  "collected": "Tiền thực thu",
  "signed-net": "Phí đã ký sau giảm trừ & hoàn"
}

