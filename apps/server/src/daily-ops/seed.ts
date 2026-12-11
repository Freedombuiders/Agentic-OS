// Cấu hình ban đầu của Daily Ops cho đội Freedom Builders (bộ máy 07/12/2026). Chỉ nạp một lần khi bảng dops_staff còn trống;
// sau đó quản trị sửa ở màn Daily Ops › Nhân sự. Nguồn: trang "Bộ máy Freedom 2027" và các xác nhận của anh Thắng ngày 07/12.
// Người chưa xác nhận từng phần (Trọng, Hoàng, Nương, Giang, Nguyễn Linh, Thảo Linh, Doan, Cường) dùng phương án đề xuất, chờ chốt.
import type { DopsStaffConfig } from '@aios/shared';

export interface DopsSeedStaff {
  id: string;
  name: string;
  title: string;
  team: string;
  isManager: boolean;
  sort: number;
  config: Omit<DopsStaffConfig, 'email'> & { email?: string };
}

export const DOPS_SEED: DopsSeedStaff[] = [
  {
    "id": "trieu",
    "name": "Thầy Tony Triệu",
    "title": "CEO · kiêm Giám đốc kinh doanh",
    "team": "Ban điều hành",
    "isManager": true,
    "config": {
      "tasks": [
        "Xem pipeline với Thảo Linh: giá, chính sách, deal lớn",
        "Tư vấn, chốt khách từ mạng lưới",
        "Đối tác, hiệp hội: gặp, gọi, theo dõi hợp tác"
      ],
      "metrics": [
        {
          "key": "gap_goi",
          "label": "Cuộc gặp, gọi khách hoặc đối tác",
          "unit": "cuộc",
          "cadence": "daily",
          "agg": "sum",
          "target": null,
          "lowerIsBetter": false
        },
        {
          "key": "dn_ky",
          "label": "Doanh nghiệp ký mới toàn công ty (cộng dồn tháng)",
          "unit": "DN",
          "cadence": "periodic",
          "agg": "latest",
          "target": 8,
          "lowerIsBetter": false
        },
        {
          "key": "dn_mang_luoi",
          "label": "Doanh nghiệp từ mạng lưới (cộng dồn tháng)",
          "unit": "DN",
          "cadence": "periodic",
          "agg": "latest",
          "target": 3,
          "lowerIsBetter": false
        }
      ],
      "kpis": [
        {
          "label": "Doanh nghiệp ký mới toàn công ty",
          "target": "8",
          "weight": 30,
          "critical": true
        },
        {
          "label": "Doanh nghiệp từ nguồn ấm, đối tác, mạng lưới",
          "target": "3",
          "weight": 20,
          "critical": true
        },
        {
          "label": "Tỷ lệ gói 5K và 500TR trong tổng hợp đồng",
          "target": "≥ 40%",
          "weight": 20,
          "critical": false
        },
        {
          "label": "Tỷ lệ tư vấn → chốt (buổi mình tư vấn)",
          "target": "≥ 30%",
          "weight": 10,
          "critical": false
        },
        {
          "label": "Mục tiêu và ngân sách tháng sau chốt trước ngày 25",
          "target": "1",
          "weight": 10,
          "critical": false
        },
        {
          "label": "Buổi Live/Week mình đứng lớp",
          "target": "1",
          "weight": 5,
          "critical": false
        },
        {
          "label": "R&D: insight khách hàng đưa vào buổi R&D tháng",
          "target": "2",
          "weight": 5,
          "critical": false
        }
      ]
    },
    "sort": 10
  },
  {
    "id": "thang",
    "name": "Thầy Thắng",
    "title": "CMO",
    "team": "Marketing",
    "isManager": true,
    "config": {
      "tasks": [
        "Duyệt nội dung, creative của Thư, Quỳnh, Nguyệt trước 12h",
        "Xem số hôm qua (đăng ký, lead, đơn 999k), xử lý lệch",
        "Live/Week, tư vấn khi có lịch",
        "Gỡ điểm nghẽn đội marketing, giao việc cho Giang"
      ],
      "metrics": [
        {
          "key": "duyet",
          "label": "Nội dung, creative đã duyệt",
          "unit": "mục",
          "cadence": "daily",
          "agg": "sum",
          "target": null,
          "lowerIsBetter": false
        },
        {
          "key": "dang_ky",
          "label": "Đăng ký Live/Week toàn phòng (cộng dồn tháng)",
          "unit": "đăng ký",
          "cadence": "periodic",
          "agg": "latest",
          "target": 296,
          "lowerIsBetter": false
        },
        {
          "key": "don_999k",
          "label": "Đơn 999k toàn phòng (cộng dồn tháng)",
          "unit": "đơn",
          "cadence": "periodic",
          "agg": "latest",
          "target": 100,
          "lowerIsBetter": false
        }
      ],
      "kpis": [
        {
          "label": "Đăng ký Live/Week toàn phòng marketing",
          "target": "296",
          "weight": 25,
          "critical": true
        },
        {
          "label": "Đơn gói Agentic OS cơ bản 999k",
          "target": "100",
          "weight": 20,
          "critical": false
        },
        {
          "label": "Người dự Live/Week → đặt lịch tư vấn",
          "target": "≥ 15%",
          "weight": 15,
          "critical": false
        },
        {
          "label": "Chi phí marketing mỗi cuộc tư vấn đúng người",
          "target": "chốt sau 2 tuần đo",
          "weight": 15,
          "critical": false
        },
        {
          "label": "Buổi Live/Week mình đứng lớp",
          "target": "2",
          "weight": 10,
          "critical": false
        },
        {
          "label": "Nhân sự marketing đạt từ 90 điểm",
          "target": "≥ 2/3",
          "weight": 10,
          "critical": false
        },
        {
          "label": "R&D: insight từ người xem, học viên",
          "target": "2",
          "weight": 5,
          "critical": false
        }
      ]
    },
    "sort": 20
  },
  {
    "id": "trong",
    "name": "Thầy Đỗ Trọng",
    "title": "CAIO · Giám đốc AI",
    "team": "Ban điều hành",
    "isManager": false,
    "config": {
      "tasks": [
        "Đóng gói framework, SOP, phiếu chẩn đoán (khối giờ cố định)",
        "Follow đơn B2B, upsale; hỗ trợ tư vấn cùng Thảo Linh",
        "Nhận yêu cầu riêng của khách, chuyển CTO, phản hồi khách trong 2 ngày",
        "Dẫn buổi Bộ Não khi có lịch"
      ],
      "metrics": [
        {
          "key": "dang_follow",
          "label": "Đơn B2B, upsale đang follow",
          "unit": "đơn",
          "cadence": "daily",
          "agg": "latest",
          "target": null,
          "lowerIsBetter": false
        },
        {
          "key": "b2b_chot",
          "label": "Đơn B2B, upsale đã chốt (cộng dồn tháng)",
          "unit": "hợp đồng",
          "cadence": "periodic",
          "agg": "latest",
          "target": 2,
          "lowerIsBetter": false
        },
        {
          "key": "framework",
          "label": "Bộ framework đã xong (cộng dồn tháng)",
          "unit": "bộ",
          "cadence": "periodic",
          "agg": "latest",
          "target": 2,
          "lowerIsBetter": false
        }
      ],
      "kpis": [
        {
          "label": "Đơn B2B và upsale mình hỗ trợ được chốt",
          "target": "2",
          "weight": 30,
          "critical": true
        },
        {
          "label": "Framework, quy trình đóng gói xong",
          "target": "2",
          "weight": 20,
          "critical": true
        },
        {
          "label": "Khách nâng gói mình follow",
          "target": "1",
          "weight": 15,
          "critical": false
        },
        {
          "label": "Yêu cầu khách chuyển CTO, phản hồi trong 2 ngày",
          "target": "≥ 90%",
          "weight": 15,
          "critical": false
        },
        {
          "label": "Cấu trúc Bộ Não chuẩn hoàn thiện đúng mốc",
          "target": "đúng mốc",
          "weight": 10,
          "critical": false
        },
        {
          "label": "R&D: vấn đề khách hàng có giải pháp đề xuất",
          "target": "2",
          "weight": 10,
          "critical": false
        }
      ]
    },
    "sort": 30
  },
  {
    "id": "hoang",
    "name": "Thầy Tony Hoàng",
    "title": "CTO",
    "team": "Công nghệ",
    "isManager": false,
    "config": {
      "tasks": [
        "Xử lý sự cố chặn khách cùng Cường, xong trong 1 ngày",
        "Phát triển sản phẩm: Founder OS, Bộ Khởi Động, GenBot",
        "Nhận yêu cầu sản phẩm từ thầy Trọng, ước lượng, trả đúng hạn",
        "Dẫn buổi Agent và kết nối khi có lịch"
      ],
      "metrics": [
        {
          "key": "su_co_mo",
          "label": "Sự cố kỹ thuật còn mở",
          "unit": "sự cố",
          "cadence": "daily",
          "agg": "latest",
          "target": null,
          "lowerIsBetter": true
        },
        {
          "key": "cap_nhat",
          "label": "Bản cập nhật đã gửi cộng đồng, khách (cộng dồn tháng)",
          "unit": "bản",
          "cadence": "periodic",
          "agg": "latest",
          "target": 2,
          "lowerIsBetter": false
        }
      ],
      "kpis": [
        {
          "label": "Khách còn chạy hệ thống ở ngày 30",
          "target": "≥ 70%",
          "weight": 25,
          "critical": true
        },
        {
          "label": "Khách chuyển giao kiểm máy 8/8 trước buổi 1",
          "target": "100%",
          "weight": 20,
          "critical": true
        },
        {
          "label": "Founder OS chạy được trên Windows, đúng mốc",
          "target": "đúng mốc",
          "weight": 20,
          "critical": false
        },
        {
          "label": "Sự cố chặn khách xử lý trong 1 ngày làm việc",
          "target": "≥ 90%",
          "weight": 15,
          "critical": false
        },
        {
          "label": "Yêu cầu sản phẩm từ thầy Trọng xong đúng hạn",
          "target": "≥ 90%",
          "weight": 10,
          "critical": false
        },
        {
          "label": "Bản cập nhật skill, công nghệ gửi cộng đồng và khách",
          "target": "2",
          "weight": 10,
          "critical": false
        }
      ]
    },
    "sort": 40
  },
  {
    "id": "nuong",
    "name": "Chị Ngô Nương",
    "title": "COO · Giám đốc vận hành",
    "team": "Vận hành",
    "isManager": true,
    "config": {
      "tasks": [
        "Xếp lịch buổi đồng hành, Zoom 5K, coaching 500TR",
        "Nhận hợp đồng mới, giao core leader trong 24 giờ",
        "Kiểm bảng tiến độ 44 thẻ của mọi khách",
        "Gỡ nghẽn giao hàng của Giang, Doan, Cường"
      ],
      "metrics": [
        {
          "key": "khach_dang_giao",
          "label": "Khách đang chuyển giao",
          "unit": "khách",
          "cadence": "daily",
          "agg": "latest",
          "target": null,
          "lowerIsBetter": false
        },
        {
          "key": "ban_giao_dung_han",
          "label": "Khách bàn giao đúng hạn (cộng dồn tháng)",
          "unit": "khách",
          "cadence": "periodic",
          "agg": "latest",
          "target": null,
          "lowerIsBetter": false
        },
        {
          "key": "khach_tre_cong",
          "label": "Khách đang trễ cổng nghiệm thu",
          "unit": "khách",
          "cadence": "periodic",
          "agg": "latest",
          "target": null,
          "lowerIsBetter": true
        }
      ],
      "kpis": [
        {
          "label": "Khách bàn giao đúng hạn theo lộ trình gói",
          "target": "≥ 90%",
          "weight": 20,
          "critical": true
        },
        {
          "label": "Khách tự chạy được 1 quy trình sau 30 ngày",
          "target": "≥ 70%",
          "weight": 15,
          "critical": false
        },
        {
          "label": "Giờ triển khai thực tế vượt kế hoạch",
          "target": "≤ 20%",
          "weight": 15,
          "critical": false
        },
        {
          "label": "Lịch buổi, Zoom 5K, coaching 500TR xếp xong trước tuần 1",
          "target": "100%",
          "weight": 15,
          "critical": false
        },
        {
          "label": "Bảng tiến độ 44 thẻ cập nhật đúng hạn mọi khách",
          "target": "100%",
          "weight": 10,
          "critical": false
        },
        {
          "label": "Quy trình, mẫu biểu giao hàng hoàn thiện đúng mốc",
          "target": "đúng mốc",
          "weight": 15,
          "critical": false
        },
        {
          "label": "Họp vận hành tuần với Giang, Doan, Cường",
          "target": "4/4",
          "weight": 10,
          "critical": false
        }
      ]
    },
    "sort": 50
  },
  {
    "id": "thaolinh",
    "name": "Thảo Linh",
    "title": "Trưởng phòng kinh doanh",
    "team": "Kinh doanh",
    "isManager": true,
    "config": {
      "tasks": [
        "Lọc lead mới theo nhóm A/B/C",
        "Gọi nhóm A trong 4 giờ, đặt lịch tư vấn",
        "Chủ trì buổi tư vấn chốt cùng các thầy",
        "Cập nhật pipeline, báo cáo CEO",
        "Kích hoạt Pro, quyền lợi cho khách mới trong 24 giờ"
      ],
      "metrics": [
        {
          "key": "tu_van",
          "label": "Cuộc tư vấn 1:1 đã diễn ra",
          "unit": "cuộc",
          "cadence": "daily",
          "agg": "sum",
          "target": 25,
          "lowerIsBetter": false
        },
        {
          "key": "hop_dong",
          "label": "Hợp đồng chuyển giao đã ký (cộng dồn tháng)",
          "unit": "hợp đồng",
          "cadence": "periodic",
          "agg": "latest",
          "target": 8,
          "lowerIsBetter": false
        },
        {
          "key": "goi_4h",
          "label": "Lead nhóm A gọi trong 4 giờ (tỷ lệ tháng)",
          "unit": "%",
          "cadence": "periodic",
          "agg": "latest",
          "target": 90,
          "lowerIsBetter": false
        }
      ],
      "kpis": [
        {
          "label": "Hợp đồng chuyển giao toàn phòng (2K, 5K, 500TR)",
          "target": "8",
          "weight": 25,
          "critical": true
        },
        {
          "label": "Cuộc tư vấn 1:1 đúng người đã diễn ra",
          "target": "25",
          "weight": 15,
          "critical": true
        },
        {
          "label": "Tỷ lệ tư vấn → chốt toàn phòng",
          "target": "≥ 30%",
          "weight": 15,
          "critical": false
        },
        {
          "label": "Lead nhóm A được gọi trong 4 giờ làm việc",
          "target": "≥ 90%",
          "weight": 10,
          "critical": false
        },
        {
          "label": "Tỷ lệ có mặt trên lịch tư vấn đã đặt",
          "target": "≥ 75%",
          "weight": 10,
          "critical": false
        },
        {
          "label": "Kịch bản tư vấn 45 phút, phiếu chẩn đoán cập nhật hằng tháng (cùng thầy Trọng)",
          "target": "1",
          "weight": 5,
          "critical": false
        },
        {
          "label": "Pipeline cập nhật hằng ngày, báo cáo tuần cho CEO",
          "target": "4/4",
          "weight": 10,
          "critical": false
        },
        {
          "label": "Kích hoạt Pro, quyền lợi cho khách mới trong 24 giờ",
          "target": "100%",
          "weight": 10,
          "critical": false
        }
      ]
    },
    "sort": 60
  },
  {
    "id": "nlinh",
    "name": "Anh Nguyễn Linh",
    "title": "Huấn luyện viên · B2B và đối tác",
    "team": "Vận hành",
    "isManager": false,
    "config": {
      "tasks": [
        "Làm việc với đối tác, hiệp hội, doanh nghiệp",
        "Chuẩn bị, dẫn buổi đào tạo B2B khi có lịch",
        "Nhập lead sau buổi vào sheet trong 24 giờ",
        "Chuyển lead nhóm A cho Thảo Linh"
      ],
      "metrics": [
        {
          "key": "lien_he",
          "label": "Đối tác, doanh nghiệp đã liên hệ",
          "unit": "lượt",
          "cadence": "daily",
          "agg": "sum",
          "target": null,
          "lowerIsBetter": false
        },
        {
          "key": "lead_a",
          "label": "Lead nhóm A mang về (cộng dồn tháng)",
          "unit": "lead",
          "cadence": "periodic",
          "agg": "latest",
          "target": 8,
          "lowerIsBetter": false
        },
        {
          "key": "buoi_b2b",
          "label": "Buổi chia sẻ, đào tạo B2B (cộng dồn tháng)",
          "unit": "buổi",
          "cadence": "periodic",
          "agg": "latest",
          "target": 2,
          "lowerIsBetter": false
        }
      ],
      "kpis": [
        {
          "label": "Lead nhóm A từ đối tác và buổi đào tạo B2B",
          "target": "8",
          "weight": 25,
          "critical": true
        },
        {
          "label": "Hợp đồng từ nguồn mình mang về",
          "target": "1",
          "weight": 15,
          "critical": false
        },
        {
          "label": "Điểm hài lòng sau buổi đào tạo",
          "target": "≥ 9/10",
          "weight": 10,
          "critical": false
        },
        {
          "label": "Buổi chia sẻ, đào tạo tại doanh nghiệp, hiệp hội",
          "target": "2",
          "weight": 20,
          "critical": false
        },
        {
          "label": "Ngày đào tạo trực tiếp gói 500TR đúng lịch",
          "target": "100%",
          "weight": 15,
          "critical": false
        },
        {
          "label": "Lead sau buổi nhập sheet trong 24 giờ",
          "target": "100%",
          "weight": 15,
          "critical": false
        }
      ]
    },
    "sort": 70
  },
  {
    "id": "giang",
    "name": "Anh Giang",
    "title": "Huấn luyện viên · Marketing và Kinh doanh · Core leader",
    "team": "Vận hành",
    "isManager": false,
    "config": {
      "tasks": [
        "Core leader: biên bản 5 dòng trong 2 giờ, tick thẻ kết quả có bằng chứng",
        "Nhắc khách chưa đạt ngưỡng dùng, kèm 15 phút",
        "Việc marketing thầy Thắng giao",
        "Gọi, chăm lead theo phân công của Thảo Linh"
      ],
      "metrics": [
        {
          "key": "the_tick",
          "label": "Thẻ kết quả đã tick",
          "unit": "thẻ",
          "cadence": "daily",
          "agg": "sum",
          "target": null,
          "lowerIsBetter": false
        },
        {
          "key": "qua_cong",
          "label": "Khách qua cổng nghiệm thu đúng hạn (cộng dồn tháng)",
          "unit": "khách",
          "cadence": "periodic",
          "agg": "latest",
          "target": null,
          "lowerIsBetter": false
        },
        {
          "key": "chot_nho",
          "label": "Đơn Pro, 999k hoặc lịch tư vấn do mình chốt (cộng dồn tháng)",
          "unit": "đơn",
          "cadence": "periodic",
          "agg": "latest",
          "target": null,
          "lowerIsBetter": false
        }
      ],
      "kpis": [
        {
          "label": "Khách mình phụ trách qua cổng nghiệm thu đúng hạn",
          "target": "≥ 90%",
          "weight": 20,
          "critical": true
        },
        {
          "label": "Thẻ kết quả tick đúng hạn, có bằng chứng",
          "target": "≥ 90%",
          "weight": 15,
          "critical": false
        },
        {
          "label": "Biên bản 5 dòng gửi trong 2 giờ sau buổi",
          "target": "≥ 95%",
          "weight": 10,
          "critical": false
        },
        {
          "label": "Việc marketing thầy Thắng giao xong đúng hạn",
          "target": "≥ 90%",
          "weight": 10,
          "critical": false
        },
        {
          "label": "Đơn Pro, 999k hoặc lịch tư vấn do mình chốt (theo Thảo Linh)",
          "target": "chốt sau 2 tuần đo",
          "weight": 15,
          "critical": false
        },
        {
          "label": "Khách mình phụ trách tự chạy sau 30 ngày",
          "target": "≥ 70%",
          "weight": 10,
          "critical": false
        },
        {
          "label": "R&D: insight từ khách đang giao hàng ghi vào sổ R&D",
          "target": "4",
          "weight": 10,
          "critical": false
        },
        {
          "label": "Mẫu biểu, checklist nghiệm thu của bộ máy giải pháp đúng mốc",
          "target": "đúng mốc",
          "weight": 10,
          "critical": false
        }
      ]
    },
    "sort": 80
  },
  {
    "id": "doan",
    "name": "Doan",
    "title": "Support học viên · Cộng đồng · Điều phối",
    "team": "Vận hành",
    "isManager": false,
    "config": {
      "tasks": [
        "Onboarding học viên, khách mới trong 24 giờ",
        "Trả lời câu hỏi học viên trong ngày",
        "Nhắc lịch Zalo/ZNS, gọi xác nhận sự kiện, host Zoom",
        "Hoạt động cộng đồng, bản tin nội bộ",
        "Phần sale cùng Thảo Linh"
      ],
      "metrics": [
        {
          "key": "tra_loi",
          "label": "Câu hỏi học viên đã trả lời",
          "unit": "câu",
          "cadence": "daily",
          "agg": "sum",
          "target": null,
          "lowerIsBetter": false
        },
        {
          "key": "ty_le_du",
          "label": "Đăng ký → tham dự Live/Week (tỷ lệ gần nhất)",
          "unit": "%",
          "cadence": "periodic",
          "agg": "latest",
          "target": 50,
          "lowerIsBetter": false
        },
        {
          "key": "chot_cung",
          "label": "Đơn 999k, Pro chốt cùng Thảo Linh (cộng dồn tháng)",
          "unit": "đơn",
          "cadence": "periodic",
          "agg": "latest",
          "target": null,
          "lowerIsBetter": false
        }
      ],
      "kpis": [
        {
          "label": "Học viên, khách mới được onboarding trong 24 giờ",
          "target": "100%",
          "weight": 15,
          "critical": false
        },
        {
          "label": "Câu hỏi học viên trả lời trong ngày làm việc",
          "target": "≥ 95%",
          "weight": 15,
          "critical": false
        },
        {
          "label": "Sự kiện được nhắc lịch Zalo/ZNS và gọi xác nhận đủ",
          "target": "100%",
          "weight": 15,
          "critical": false
        },
        {
          "label": "Hoạt động cộng đồng, bản tin nội bộ đúng lịch tuần",
          "target": "≥ 95%",
          "weight": 15,
          "critical": false
        },
        {
          "label": "Tỷ lệ đăng ký → tham dự Live/Week",
          "target": "≥ 50%",
          "weight": 25,
          "critical": true
        },
        {
          "label": "Đơn 999k, Pro chốt cùng Thảo Linh",
          "target": "chốt sau 2 tuần đo",
          "weight": 15,
          "critical": false
        }
      ]
    },
    "sort": 90
  },
  // Trường Phạm vào đội 10/12/2026: kèm Doan và Thảo Linh trước, nhận phần support khi Doan chuyển sang sale.
  {
    "id": "truong",
    "name": "Trường Phạm",
    "title": "Support kỹ thuật · Hỗ trợ học viên",
    "team": "Vận hành",
    "isManager": false,
    "config": {
      "tasks": [
        "Hỗ trợ kỹ thuật học viên: cài đặt, tài khoản, lỗi công cụ",
        "Trả lời câu hỏi học viên trong ngày (đang kèm cùng Doan)",
        "Onboarding học viên, khách mới cùng Doan",
        "Kích hoạt Pro, quyền lợi khách mới cùng Thảo Linh",
        "Ghi lỗi, câu hỏi hay gặp thành hướng dẫn"
      ],
      "metrics": [
        {
          "key": "ho_tro",
          "label": "Ca hỗ trợ kỹ thuật học viên đã xử lý",
          "unit": "ca",
          "cadence": "daily",
          "agg": "sum",
          "target": null,
          "lowerIsBetter": false
        },
        {
          "key": "ton",
          "label": "Ca hỗ trợ còn tồn (lần đo gần nhất)",
          "unit": "ca",
          "cadence": "periodic",
          "agg": "latest",
          "target": 0,
          "lowerIsBetter": true
        },
        {
          "key": "huong_dan",
          "label": "Hướng dẫn xử lý lỗi đã viết (cộng dồn tháng)",
          "unit": "bài",
          "cadence": "periodic",
          "agg": "latest",
          "target": null,
          "lowerIsBetter": false
        }
      ],
      "kpis": [
        {
          "label": "Ca hỗ trợ kỹ thuật xử lý xong trong ngày làm việc",
          "target": "≥ 90%",
          "weight": 30,
          "critical": true
        },
        {
          "label": "Câu hỏi học viên trả lời trong ngày làm việc",
          "target": "≥ 95%",
          "weight": 25,
          "critical": false
        },
        {
          "label": "Học viên, khách mới onboarding và kích hoạt Pro trong 24 giờ",
          "target": "100%",
          "weight": 20,
          "critical": false
        },
        {
          "label": "Hướng dẫn lỗi hay gặp viết thành bài",
          "target": "chốt sau 2 tuần đo",
          "weight": 10,
          "critical": false
        },
        {
          "label": "Nhận bàn giao support từ Doan (Doan chuyển sang sale)",
          "target": "xong trong tháng",
          "weight": 15,
          "critical": false
        }
      ]
    },
    "sort": 95
  },
  {
    "id": "cuong",
    "name": "Cường",
    "title": "Kỹ thuật vận hành · 50% công nghệ, 50% support",
    "team": "Vận hành",
    "isManager": false,
    "config": {
      "tasks": [
        "Kiểm máy, cài đặt, tạo bot cho khách chuyển giao theo lịch",
        "Support kỹ thuật học viên 999k, Pro",
        "Kiểm form, sheet lead, link UTM",
        "Cập nhật công nghệ cho cộng đồng"
      ],
      "metrics": [
        {
          "key": "ho_tro",
          "label": "Yêu cầu hỗ trợ đã xử lý",
          "unit": "yêu cầu",
          "cadence": "daily",
          "agg": "sum",
          "target": null,
          "lowerIsBetter": false
        },
        {
          "key": "ton_48h",
          "label": "Yêu cầu tồn quá 48 giờ",
          "unit": "yêu cầu",
          "cadence": "periodic",
          "agg": "latest",
          "target": 0,
          "lowerIsBetter": true
        },
        {
          "key": "ban_tin",
          "label": "Bản tin cập nhật công nghệ (cộng dồn tháng)",
          "unit": "bản",
          "cadence": "periodic",
          "agg": "latest",
          "target": 4,
          "lowerIsBetter": false
        }
      ],
      "kpis": [
        {
          "label": "Kiểm máy 8 mục xong trước buổi 1",
          "target": "100%",
          "weight": 20,
          "critical": true
        },
        {
          "label": "Cài đặt, tạo bot, nối kênh đúng lịch giai đoạn",
          "target": "100%",
          "weight": 15,
          "critical": false
        },
        {
          "label": "Sự cố của khách chuyển giao xử lý trong 1 ngày",
          "target": "≥ 90%",
          "weight": 15,
          "critical": false
        },
        {
          "label": "Yêu cầu hỗ trợ học viên xử lý trong 1 ngày làm việc",
          "target": "≥ 90%",
          "weight": 15,
          "critical": true
        },
        {
          "label": "Form, sheet lead, link UTM chạy đúng",
          "target": "100%",
          "weight": 10,
          "critical": false
        },
        {
          "label": "Bản tin cập nhật công nghệ cho cộng đồng",
          "target": "4",
          "weight": 10,
          "critical": false
        },
        {
          "label": "Hộp bàn giao đủ món, có sao lưu",
          "target": "100%",
          "weight": 5,
          "critical": false
        },
        {
          "label": "Học viên 999k cài xong, chạy được trong 7 ngày",
          "target": "≥ 80%",
          "weight": 10,
          "critical": false
        }
      ]
    },
    "sort": 100
  },
  {
    "id": "thu",
    "name": "Anh Thư",
    "title": "Content · cầm 5 kênh",
    "team": "Marketing",
    "isManager": false,
    "config": {
      "tasks": [
        "Đăng đúng lịch 5 kênh, kiểm link UTM trước khi đăng",
        "Trả lời inbox, bình luận, dẫn về form trong 2 giờ",
        "Soạn nội dung, kịch bản cho lịch ngày mai",
        "Quay, viết case study khi có lịch"
      ],
      "metrics": [
        {
          "key": "bai_dang",
          "label": "Số bài đã đăng",
          "unit": "bài",
          "cadence": "daily",
          "agg": "sum",
          "target": 80,
          "lowerIsBetter": false
        },
        {
          "key": "dang_ky_utm",
          "label": "Đăng ký Live/Week từ UTM kênh mình (cộng dồn tháng)",
          "unit": "đăng ký",
          "cadence": "periodic",
          "agg": "latest",
          "target": 59,
          "lowerIsBetter": false
        },
        {
          "key": "don_utm",
          "label": "Đơn 999k từ kênh mình (cộng dồn tháng)",
          "unit": "đơn",
          "cadence": "periodic",
          "agg": "latest",
          "target": 15,
          "lowerIsBetter": false
        },
        {
          "key": "lead_inbox",
          "label": "Lead từ inbox, bình luận về form (cộng dồn tháng)",
          "unit": "lead",
          "cadence": "periodic",
          "agg": "latest",
          "target": null,
          "lowerIsBetter": false
        }
      ],
      "kpis": [
        {
          "label": "Đăng ký Live/Week từ 5 kênh mình (link UTM)",
          "target": "59",
          "weight": 35,
          "critical": true
        },
        {
          "label": "Đơn 999k từ 5 kênh mình",
          "target": "15",
          "weight": 20,
          "critical": false
        },
        {
          "label": "Lead từ inbox, bình luận về form",
          "target": "chốt sau 2 tuần đo",
          "weight": 15,
          "critical": false
        },
        {
          "label": "Bài thắng (vượt mức nền của kênh)",
          "target": "4",
          "weight": 10,
          "critical": false
        },
        {
          "label": "Bài đăng đúng lịch",
          "target": "80",
          "weight": 10,
          "critical": false
        },
        {
          "label": "Case study khách",
          "target": "2",
          "weight": 10,
          "critical": false
        }
      ]
    },
    "sort": 110
  },
  {
    "id": "quynh",
    "name": "Quỳnh",
    "title": "Content creator · cầm 5 kênh",
    "team": "Marketing",
    "isManager": false,
    "config": {
      "tasks": [
        "Đăng đúng lịch 5 kênh, kiểm link UTM trước khi đăng",
        "Trả lời inbox, bình luận, dẫn về form trong 2 giờ",
        "Dựng, biên tập video từ buổi quay",
        "Giữ lịch quay với 3 thầy, chốt trước đầu tuần"
      ],
      "metrics": [
        {
          "key": "bai_dang",
          "label": "Số bài đã đăng",
          "unit": "bài",
          "cadence": "daily",
          "agg": "sum",
          "target": 60,
          "lowerIsBetter": false
        },
        {
          "key": "dang_ky_utm",
          "label": "Đăng ký Live/Week từ UTM kênh mình (cộng dồn tháng)",
          "unit": "đăng ký",
          "cadence": "periodic",
          "agg": "latest",
          "target": 59,
          "lowerIsBetter": false
        },
        {
          "key": "don_utm",
          "label": "Đơn 999k từ kênh mình (cộng dồn tháng)",
          "unit": "đơn",
          "cadence": "periodic",
          "agg": "latest",
          "target": 15,
          "lowerIsBetter": false
        },
        {
          "key": "lead_inbox",
          "label": "Lead từ inbox, bình luận về form (cộng dồn tháng)",
          "unit": "lead",
          "cadence": "periodic",
          "agg": "latest",
          "target": null,
          "lowerIsBetter": false
        }
      ],
      "kpis": [
        {
          "label": "Đăng ký Live/Week từ 5 kênh mình (link UTM)",
          "target": "59",
          "weight": 35,
          "critical": true
        },
        {
          "label": "Đơn 999k từ 5 kênh mình",
          "target": "15",
          "weight": 20,
          "critical": false
        },
        {
          "label": "Lead từ inbox, bình luận về form",
          "target": "chốt sau 2 tuần đo",
          "weight": 15,
          "critical": false
        },
        {
          "label": "Bài thắng (vượt mức nền của kênh)",
          "target": "4",
          "weight": 10,
          "critical": false
        },
        {
          "label": "Bài đăng đúng lịch",
          "target": "60 (tháng đầu), 80 từ tháng sau",
          "weight": 10,
          "critical": false
        },
        {
          "label": "Lịch quay 3 thầy chốt trước đầu tuần",
          "target": "4/4 tuần",
          "weight": 10,
          "critical": false
        }
      ]
    },
    "sort": 120
  },
  {
    "id": "nguyet",
    "name": "Nguyệt",
    "title": "Ads performance · Content ads",
    "team": "Marketing",
    "isManager": false,
    "config": {
      "tasks": [
        "Trước 10h kiểm chiến dịch: chi tiêu, tốc độ chi, chi phí mỗi đăng ký",
        "Tắt creative thua, tăng creative thắng theo số",
        "Làm content ads, creative mới",
        "Kiểm lead vào sheet đủ 8 trường trong ngày"
      ],
      "metrics": [
        {
          "key": "chi_tieu",
          "label": "Chi tiêu quảng cáo hôm nay",
          "unit": "nghìn đ",
          "cadence": "daily",
          "agg": "sum",
          "target": null,
          "lowerIsBetter": false
        },
        {
          "key": "dang_ky_ads",
          "label": "Đăng ký Live/Week từ quảng cáo (cộng dồn tháng)",
          "unit": "đăng ký",
          "cadence": "periodic",
          "agg": "latest",
          "target": 178,
          "lowerIsBetter": false
        },
        {
          "key": "don_ads",
          "label": "Đơn 999k từ quảng cáo (cộng dồn tháng)",
          "unit": "đơn",
          "cadence": "periodic",
          "agg": "latest",
          "target": 70,
          "lowerIsBetter": false
        },
        {
          "key": "creative_thang",
          "label": "Creative thắng được scale (cộng dồn tháng)",
          "unit": "creative",
          "cadence": "periodic",
          "agg": "latest",
          "target": 4,
          "lowerIsBetter": false
        }
      ],
      "kpis": [
        {
          "label": "Đăng ký Live/Week từ quảng cáo",
          "target": "178",
          "weight": 30,
          "critical": true
        },
        {
          "label": "Đơn 999k từ quảng cáo",
          "target": "70",
          "weight": 20,
          "critical": false
        },
        {
          "label": "Chi phí mỗi đăng ký",
          "target": "chốt sau 2 tuần đo",
          "weight": 15,
          "critical": false
        },
        {
          "label": "Lead vào sheet đủ 8 trường trong ngày",
          "target": "100%",
          "weight": 15,
          "critical": true
        },
        {
          "label": "Creative thắng được scale",
          "target": "4",
          "weight": 10,
          "critical": false
        },
        {
          "label": "Tỷ lệ lead nhóm A trong lead quảng cáo",
          "target": "chốt sau 2 tuần đo",
          "weight": 10,
          "critical": false
        }
      ]
    },
    "sort": 130
  }
];
