// Hằng số Bước 2 (khảo sát/phỏng vấn) — sinh từ bundle plugin, giữ nguyên nhãn.
export interface SurveyQuestion {
  id: string
  text: string
  type: 'longtext' | 'text' | 'multi' | 'single' | 'number' | 'scale' | 'date'
  options?: string[]
  help?: string
  category?: string
  scaleMin?: number
  scaleMax?: number
  showIf?: { questionId: string; oneOf?: string[]; equals?: string; includes?: string; notEmpty?: boolean }
}
export interface SurveySection { id: string; title: string; questions: SurveyQuestion[] }
export interface InterviewScript { id: string; title: string; minutes: number; main: string; probes: string[] }

export const SURVEY_TEMPLATE_NAME = "Khảo sát khách hàng chủ doanh nghiệp SME"

export const SURVEY_SECTIONS_DEFAULT: SurveySection[] = [
  {
    "id": "A",
    "title": "A. Bối cảnh",
    "questions": [
      {
        "id": "A1",
        "text": "Vì sao doanh nghiệp quyết định đầu tư công nghệ, AI?",
        "type": "longtext",
        "category": "trigger"
      },
      {
        "id": "A2",
        "text": "Hệ thống cho ai sử dụng?",
        "type": "multi",
        "options": [
          "Chủ doanh nghiệp",
          "Đội bán hàng",
          "Nhiều bộ phận cùng dùng",
          "Cộng tác viên, đại lý",
          "Khác"
        ]
      },
      {
        "id": "A3",
        "text": "Doanh nghiệp đặt ở đâu? (tỉnh/huyện, tỉnh lẻ hay thành phố)",
        "type": "text"
      },
      {
        "id": "A4",
        "text": "Đã có quy trình chưa?",
        "type": "single",
        "options": [
          "Đã có quy trình, dữ liệu rõ ràng",
          "Có quy trình nhưng còn rời rạc",
          "Chưa có quy trình, dữ liệu"
        ]
      },
      {
        "id": "A4b",
        "text": "Quy trình đang rối ở đâu?",
        "type": "text",
        "showIf": {
          "questionId": "A4",
          "equals": "Có quy trình nhưng còn rời rạc"
        }
      },
      {
        "id": "A5",
        "text": "Doanh nghiệp có mấy phòng ban?",
        "type": "single",
        "options": [
          "1 phòng ban",
          "2 phòng ban",
          "Chưa quyết"
        ]
      },
      {
        "id": "A6",
        "text": "Có bao nhiêu nhân sự sẽ dùng hệ thống?",
        "type": "number"
      },
      {
        "id": "A7",
        "text": "Thời điểm dự kiến triển khai?",
        "type": "single",
        "options": [
          "Dưới 3 tháng",
          "3–6 tháng",
          "6–12 tháng",
          "Trên 12 tháng",
          "Chưa xác định"
        ]
      },
      {
        "id": "A8",
        "text": "Ngân sách đầu tư công nghệ – AI dự kiến (VND) — không phải phí tư vấn",
        "type": "number",
        "help": "Ngân sách đầu tư của doanh nghiệp. Không bao giờ được tính là doanh thu Tony Hoang."
      }
    ]
  },
  {
    "id": "B",
    "title": "B. Sự kiện kích hoạt",
    "questions": [
      {
        "id": "B1",
        "text": "Điều gì khiến doanh nghiệp bắt đầu tìm giải pháp?",
        "type": "longtext",
        "category": "trigger"
      },
      {
        "id": "B2",
        "text": "Vì sao cần thực hiện vào thời điểm đó?",
        "type": "longtext",
        "category": "trigger"
      },
      {
        "id": "B3",
        "text": "Nếu tiếp tục trì hoãn thì ảnh hưởng gì?",
        "type": "longtext",
        "category": "pain"
      }
    ]
  },
  {
    "id": "C",
    "title": "C. Nỗi đau",
    "questions": [
      {
        "id": "C1",
        "text": "Khó khăn lớn nhất khi chuẩn bị đầu tư công nghệ, AI là gì?",
        "type": "longtext",
        "category": "pain"
      },
      {
        "id": "C2",
        "text": "Đã thử bao nhiêu công cụ / giải pháp?",
        "type": "number"
      },
      {
        "id": "C3",
        "text": "Điều gì khiến chưa lựa chọn được?",
        "type": "longtext",
        "category": "obstacle"
      },
      {
        "id": "C4",
        "text": "Có khó khăn thống nhất giữa các thành viên ban lãnh đạo không?",
        "type": "single",
        "options": [
          "Có",
          "Không",
          "Một phần"
        ]
      },
      {
        "id": "C4b",
        "text": "Khó khăn thống nhất đó là gì?",
        "type": "longtext",
        "showIf": {
          "questionId": "C4",
          "oneOf": [
            "Có",
            "Một phần"
          ]
        },
        "category": "decision-process"
      },
      {
        "id": "C5",
        "text": "Điều gì khiến chủ doanh nghiệp lo ngại nhất?",
        "type": "longtext",
        "category": "pain"
      }
    ]
  },
  {
    "id": "D",
    "title": "D. Giải pháp từng thử",
    "questions": [
      {
        "id": "D1",
        "text": "Doanh nghiệp đã thử những cách nào?",
        "type": "multi",
        "options": [
          "Tự sắp xếp quy trình",
          "Tự tìm công cụ trên Internet",
          "Hỏi doanh nghiệp quen đã làm",
          "Hỏi chuyên gia công nghệ",
          "Làm việc với đơn vị tư vấn khác",
          "Mua phần mềm rồi nhưng chưa phù hợp",
          "Phương án khác"
        ],
        "category": "previous-solution"
      },
      {
        "id": "D-tu-bo-tri-ketqua",
        "text": "[Tự sắp xếp quy trình] Kết quả nhận được là gì?",
        "type": "longtext",
        "showIf": {
          "questionId": "D1",
          "includes": "Tự sắp xếp quy trình"
        },
        "category": "previous-solution"
      },
      {
        "id": "D-tu-bo-tri-thoigian",
        "text": "[Tự sắp xếp quy trình] Mất bao lâu?",
        "type": "text",
        "showIf": {
          "questionId": "D1",
          "includes": "Tự sắp xếp quy trình"
        }
      },
      {
        "id": "D-tu-bo-tri-chiphi",
        "text": "[Tự sắp xếp quy trình] Chi phí bỏ ra (nếu có, VND)?",
        "type": "number",
        "showIf": {
          "questionId": "D1",
          "includes": "Tự sắp xếp quy trình"
        }
      },
      {
        "id": "D-tu-bo-tri-lydo",
        "text": "[Tự sắp xếp quy trình] Vì sao cách này chưa giải quyết được vấn đề?",
        "type": "longtext",
        "showIf": {
          "questionId": "D1",
          "includes": "Tự sắp xếp quy trình"
        },
        "category": "obstacle"
      },
      {
        "id": "D-internet-ketqua",
        "text": "[Tự tìm công cụ trên Internet] Kết quả nhận được là gì?",
        "type": "longtext",
        "showIf": {
          "questionId": "D1",
          "includes": "Tự tìm công cụ trên Internet"
        },
        "category": "previous-solution"
      },
      {
        "id": "D-internet-thoigian",
        "text": "[Tự tìm công cụ trên Internet] Mất bao lâu?",
        "type": "text",
        "showIf": {
          "questionId": "D1",
          "includes": "Tự tìm công cụ trên Internet"
        }
      },
      {
        "id": "D-internet-chiphi",
        "text": "[Tự tìm công cụ trên Internet] Chi phí bỏ ra (nếu có, VND)?",
        "type": "number",
        "showIf": {
          "questionId": "D1",
          "includes": "Tự tìm công cụ trên Internet"
        }
      },
      {
        "id": "D-internet-lydo",
        "text": "[Tự tìm công cụ trên Internet] Vì sao cách này chưa giải quyết được vấn đề?",
        "type": "longtext",
        "showIf": {
          "questionId": "D1",
          "includes": "Tự tìm công cụ trên Internet"
        },
        "category": "obstacle"
      },
      {
        "id": "D-nguoi-quen-ketqua",
        "text": "[Hỏi doanh nghiệp quen đã làm] Kết quả nhận được là gì?",
        "type": "longtext",
        "showIf": {
          "questionId": "D1",
          "includes": "Hỏi doanh nghiệp quen đã làm"
        },
        "category": "previous-solution"
      },
      {
        "id": "D-nguoi-quen-thoigian",
        "text": "[Hỏi doanh nghiệp quen đã làm] Mất bao lâu?",
        "type": "text",
        "showIf": {
          "questionId": "D1",
          "includes": "Hỏi doanh nghiệp quen đã làm"
        }
      },
      {
        "id": "D-nguoi-quen-chiphi",
        "text": "[Hỏi doanh nghiệp quen đã làm] Chi phí bỏ ra (nếu có, VND)?",
        "type": "number",
        "showIf": {
          "questionId": "D1",
          "includes": "Hỏi doanh nghiệp quen đã làm"
        }
      },
      {
        "id": "D-nguoi-quen-lydo",
        "text": "[Hỏi doanh nghiệp quen đã làm] Vì sao cách này chưa giải quyết được vấn đề?",
        "type": "longtext",
        "showIf": {
          "questionId": "D1",
          "includes": "Hỏi doanh nghiệp quen đã làm"
        },
        "category": "obstacle"
      },
      {
        "id": "D-ktsu-ketqua",
        "text": "[Hỏi chuyên gia công nghệ] Kết quả nhận được là gì?",
        "type": "longtext",
        "showIf": {
          "questionId": "D1",
          "includes": "Hỏi chuyên gia công nghệ"
        },
        "category": "previous-solution"
      },
      {
        "id": "D-ktsu-thoigian",
        "text": "[Hỏi chuyên gia công nghệ] Mất bao lâu?",
        "type": "text",
        "showIf": {
          "questionId": "D1",
          "includes": "Hỏi chuyên gia công nghệ"
        }
      },
      {
        "id": "D-ktsu-chiphi",
        "text": "[Hỏi chuyên gia công nghệ] Chi phí bỏ ra (nếu có, VND)?",
        "type": "number",
        "showIf": {
          "questionId": "D1",
          "includes": "Hỏi chuyên gia công nghệ"
        }
      },
      {
        "id": "D-ktsu-lydo",
        "text": "[Hỏi chuyên gia công nghệ] Vì sao cách này chưa giải quyết được vấn đề?",
        "type": "longtext",
        "showIf": {
          "questionId": "D1",
          "includes": "Hỏi chuyên gia công nghệ"
        },
        "category": "obstacle"
      },
      {
        "id": "D-don-vi-khac-ketqua",
        "text": "[Làm việc với đơn vị tư vấn khác] Kết quả nhận được là gì?",
        "type": "longtext",
        "showIf": {
          "questionId": "D1",
          "includes": "Làm việc với đơn vị tư vấn khác"
        },
        "category": "previous-solution"
      },
      {
        "id": "D-don-vi-khac-thoigian",
        "text": "[Làm việc với đơn vị tư vấn khác] Mất bao lâu?",
        "type": "text",
        "showIf": {
          "questionId": "D1",
          "includes": "Làm việc với đơn vị tư vấn khác"
        }
      },
      {
        "id": "D-don-vi-khac-chiphi",
        "text": "[Làm việc với đơn vị tư vấn khác] Chi phí bỏ ra (nếu có, VND)?",
        "type": "number",
        "showIf": {
          "questionId": "D1",
          "includes": "Làm việc với đơn vị tư vấn khác"
        }
      },
      {
        "id": "D-don-vi-khac-lydo",
        "text": "[Làm việc với đơn vị tư vấn khác] Vì sao cách này chưa giải quyết được vấn đề?",
        "type": "longtext",
        "showIf": {
          "questionId": "D1",
          "includes": "Làm việc với đơn vị tư vấn khác"
        },
        "category": "obstacle"
      },
      {
        "id": "D-thue-roi-ketqua",
        "text": "[Mua phần mềm rồi nhưng chưa phù hợp] Kết quả nhận được là gì?",
        "type": "longtext",
        "showIf": {
          "questionId": "D1",
          "includes": "Mua phần mềm rồi nhưng chưa phù hợp"
        },
        "category": "previous-solution"
      },
      {
        "id": "D-thue-roi-thoigian",
        "text": "[Mua phần mềm rồi nhưng chưa phù hợp] Mất bao lâu?",
        "type": "text",
        "showIf": {
          "questionId": "D1",
          "includes": "Mua phần mềm rồi nhưng chưa phù hợp"
        }
      },
      {
        "id": "D-thue-roi-chiphi",
        "text": "[Mua phần mềm rồi nhưng chưa phù hợp] Chi phí bỏ ra (nếu có, VND)?",
        "type": "number",
        "showIf": {
          "questionId": "D1",
          "includes": "Mua phần mềm rồi nhưng chưa phù hợp"
        }
      },
      {
        "id": "D-thue-roi-lydo",
        "text": "[Mua phần mềm rồi nhưng chưa phù hợp] Vì sao cách này chưa giải quyết được vấn đề?",
        "type": "longtext",
        "showIf": {
          "questionId": "D1",
          "includes": "Mua phần mềm rồi nhưng chưa phù hợp"
        },
        "category": "obstacle"
      },
      {
        "id": "D-khac-mota",
        "text": "[Phương án khác] Đó là cách gì?",
        "type": "text",
        "showIf": {
          "questionId": "D1",
          "includes": "Phương án khác"
        }
      },
      {
        "id": "D-khac-ketqua",
        "text": "[Phương án khác] Kết quả nhận được là gì?",
        "type": "longtext",
        "showIf": {
          "questionId": "D1",
          "includes": "Phương án khác"
        },
        "category": "previous-solution"
      },
      {
        "id": "D-khac-thoigian",
        "text": "[Phương án khác] Mất bao lâu?",
        "type": "text",
        "showIf": {
          "questionId": "D1",
          "includes": "Phương án khác"
        }
      },
      {
        "id": "D-khac-chiphi",
        "text": "[Phương án khác] Chi phí bỏ ra (nếu có, VND)?",
        "type": "number",
        "showIf": {
          "questionId": "D1",
          "includes": "Phương án khác"
        }
      },
      {
        "id": "D-khac-lydo",
        "text": "[Phương án khác] Vì sao cách này chưa giải quyết được vấn đề?",
        "type": "longtext",
        "showIf": {
          "questionId": "D1",
          "includes": "Phương án khác"
        },
        "category": "obstacle"
      }
    ]
  },
  {
    "id": "E",
    "title": "E. Hành trình lựa chọn Tony Hoang",
    "questions": [
      {
        "id": "E1",
        "text": "Khách biết Tony Hoang từ đâu?",
        "type": "single",
        "options": [
          "Facebook",
          "YouTube",
          "TikTok",
          "Google",
          "Người quen giới thiệu",
          "Sự kiện / hội thảo",
          "Khác"
        ]
      },
      {
        "id": "E2",
        "text": "Đã so sánh bao nhiêu đơn vị?",
        "type": "number"
      },
      {
        "id": "E3",
        "text": "Những tiêu chí dùng để đánh giá?",
        "type": "longtext",
        "category": "buying-criteria"
      },
      {
        "id": "E4",
        "text": "Ai tham gia quyết định?",
        "type": "text",
        "category": "decision-process"
      },
      {
        "id": "E5",
        "text": "Điều gì khiến khách quyết định ký hợp đồng?",
        "type": "longtext",
        "category": "perceived-value"
      }
    ]
  },
  {
    "id": "F",
    "title": "F. Trải nghiệm",
    "questions": [
      {
        "id": "F1",
        "text": "Kết quả nhận được",
        "type": "longtext",
        "category": "desired-outcome"
      },
      {
        "id": "F2",
        "text": "Điều hài lòng nhất",
        "type": "longtext",
        "category": "perceived-value"
      },
      {
        "id": "F3",
        "text": "Điều chưa hài lòng",
        "type": "longtext",
        "category": "satisfaction"
      },
      {
        "id": "F4",
        "text": "Mức độ phù hợp của phương án (1–10)",
        "type": "scale",
        "scaleMin": 1,
        "scaleMax": 10,
        "category": "satisfaction"
      },
      {
        "id": "F5",
        "text": "Khả năng giới thiệu Tony Hoang (0–10)",
        "type": "scale",
        "scaleMin": 0,
        "scaleMax": 10,
        "category": "referral-signal"
      },
      {
        "id": "F6",
        "text": "Góp ý cải thiện",
        "type": "longtext"
      }
    ]
  },
  {
    "id": "G",
    "title": "G. Bằng chứng",
    "questions": [
      {
        "id": "G1",
        "text": "Câu nói nguyên văn đáng giá nhất (ghi đúng từng chữ)",
        "type": "longtext"
      },
      {
        "id": "G2",
        "text": "Link tài liệu",
        "type": "text"
      },
      {
        "id": "G3",
        "text": "Hình ảnh hoặc tệp liên quan (đường dẫn trong vault)",
        "type": "text"
      },
      {
        "id": "G4",
        "text": "Nguồn xác minh",
        "type": "text"
      },
      {
        "id": "G5",
        "text": "Người xác minh",
        "type": "text"
      },
      {
        "id": "G6",
        "text": "Ngày khảo sát",
        "type": "date"
      }
    ]
  }
]

export const INTERVIEW_PARTS: InterviewScript[] = [
  {
    "id": "p1",
    "title": "Phần 1 · Bối cảnh trước khi mua",
    "minutes": 5,
    "main": "Hãy kể về hoàn cảnh doanh nghiệp khoảng ba tháng trước khi anh/chị quyết định tìm một giải pháp tăng trưởng bằng công nghệ, AI.",
    "probes": [
      "Doanh nghiệp đang ở giai đoạn nào?",
      "Ai là người đưa ra ý tưởng?",
      "Đã có quy trình, dữ liệu chưa?",
      "Khi ấy đã có những yêu cầu gì?",
      "Điều gì đang thay đổi?"
    ]
  },
  {
    "id": "p2",
    "title": "Phần 2 · Vấn đề và mong muốn",
    "minutes": 10,
    "main": "Vấn đề nào khiến anh/chị bận tâm nhất khi điều hành doanh nghiệp? Vì sao?",
    "probes": [
      "Khó khăn xuất hiện từ khi nào?",
      "Đã thử cách gì?",
      "Điều gì chưa được giải quyết?",
      "Vấn đề gây mất thời gian hoặc phát sinh chi phí như thế nào?",
      "Nếu không giải quyết, điều gì có thể xảy ra?"
    ]
  },
  {
    "id": "p3",
    "title": "Phần 3 · Truy ngược hành trình mua",
    "minutes": 15,
    "main": "Anh/chị đã tìm hiểu và lựa chọn đơn vị tư vấn như thế nào, từ lúc bắt đầu đến khi quyết định làm việc với Tony Hoang?",
    "probes": [
      "Tìm ở đâu?",
      "Xem những nguồn nào?",
      "Đã gặp đơn vị nào?",
      "So sánh những yếu tố gì?",
      "Ai tham gia quyết định?",
      "Có sự kiện nào khiến quyết định thay đổi?",
      "Vì sao chọn Tony Hoang?"
    ]
  },
  {
    "id": "p4",
    "title": "Phần 4 · Kết quả và trải nghiệm",
    "minutes": 10,
    "main": "Điều gì thay đổi tích cực nhất sau khi anh/chị làm việc với Tony Hoang?",
    "probes": [
      "Trước và sau khác nhau thế nào?",
      "Điều nào giá trị nhất?",
      "Điều gì vẫn còn khó khăn?",
      "Phương án đáp ứng nhu cầu doanh nghiệp tới mức nào?",
      "Có điều gì Tony Hoang nên cải thiện?"
    ]
  },
  {
    "id": "p5",
    "title": "Phần 5 · Tổng kết",
    "minutes": 5,
    "main": "Nếu giới thiệu Tony Hoang cho người quen có hoàn cảnh tương tự, anh/chị sẽ nói gì?",
    "probes": [
      "Ai là người phù hợp nhất?",
      "Họ nên chuẩn bị gì?",
      "Điều gì sẽ giúp họ ra quyết định tự tin hơn?"
    ]
  }
]

export const INTERVIEW_PAIN_TAGS: string[] = [
  "Xem nhiều công cụ không chọn được",
  "Sợ thay đổi khi đang triển khai",
  "Ban lãnh đạo không thống nhất",
  "Lo phát sinh chi phí",
  "Không hiểu công nghệ",
  "Công cụ khó với nhân sự lớn tuổi",
  "Thiếu thời gian",
  "Sợ bị 'làm cho có'"
]

export const INTERVIEW_BEHAVIOR_TAGS: string[] = [
  "Tự tìm công cụ trên mạng",
  "Hỏi người quen",
  "So sánh nhiều đơn vị",
  "Xem video thực tế",
  "Đến xem doanh nghiệp đã làm",
  "Tham gia nhóm Facebook",
  "Tự vẽ quy trình"
]

export const INTERVIEW_TRIGGER_TAGS: string[] = [
  "Chủ quá tải, cần người đỡ việc",
  "Vừa mở thêm chi nhánh",
  "Đội ngũ lớn, cần chia quyền rõ",
  "Có ngân sách đầu tư",
  "Hệ thống cũ quá tải",
  "Chuẩn bị chuyển giao cho con",
  "Biến cố (nhân sự chủ chốt nghỉ, mất khách lớn)"
]

export const EVIDENCE_CATEGORIES: Record<string, string> = {
  "trigger": "Sự kiện kích hoạt (Trigger)",
  "pain": "Nỗi đau (Pain)",
  "desired-outcome": "Kết quả mong muốn (Desired Outcome)",
  "obstacle": "Trở ngại (Obstacle)",
  "previous-solution": "Giải pháp từng thử (Previous Solution)",
  "buying-criteria": "Tiêu chí mua (Buying Criteria)",
  "decision-process": "Quy trình quyết định (Decision Process)",
  "perceived-value": "Giá trị cảm nhận (Perceived Value)",
  "satisfaction": "Mức hài lòng (Satisfaction)",
  "referral-signal": "Tín hiệu giới thiệu (Referral Signal)"
}

export const EVIDENCE_AUTHORS: Record<string, string> = {
  "khach-noi-nguyen-van": "Khách nói nguyên văn",
  "nhan-vien-nhan-dinh": "Nhận định của nhân viên",
  "ai-de-xuat": "AI đề xuất (đã duyệt)"
}

export const EVIDENCE_SOURCE_TYPES: Record<string, string> = {
  "survey": "Phiếu khảo sát",
  "interview": "Phỏng vấn",
  "contract": "Hợp đồng",
  "document": "Tài liệu",
  "observation": "Quan sát",
  "consultation": "Tư vấn"
}

export const EVIDENCE_VERIFICATION: Record<string, string> = {
  "chua-xac-minh": "Chưa xác minh",
  "can-xac-minh": "Cần xác minh",
  "da-xac-minh": "Đã xác minh"
}

