---
pie-dashboard: parsed
---

%% Dashboard do plugin Pie Dashboard quản lý — mở bằng lệnh "Mở file này dạng dashboard". Khối JSON dưới đây là nguồn sự thật của dashboard. %%

```json
{
  "version": 33,
  "dashboard": {
    "id": "dljyt3pu",
    "name": "Trung tâm điều hành",
    "widgets": [
      {
        "id": "wlp4bz31",
        "type": "banner",
        "x": 0,
        "y": 0,
        "w": 12,
        "h": 2,
        "config": {
          "bannerStyle": "hero",
          "eyebrow": "AI OS · Automation · Second Brain",
          "title": "Trung tâm điều hành",
          "meta": [
            {
              "label": "Dự án",
              "value": "live"
            },
            {
              "label": "Việc mở",
              "value": "live"
            },
            {
              "label": "Tri thức",
              "value": "live"
            }
          ]
        }
      },
      {
        "id": "wsy0rru2",
        "type": "collection",
        "x": 0,
        "y": 2,
        "w": 12,
        "h": 4,
        "config": {
          "title": "Dự án đang chạy",
          "collectionId": "tpl_dieuhanh_projects",
          "statusProp": "status",
          "coverProp": "cover",
          "view": "gallery",
          "limit": 12
        }
      },
      {
        "id": "w5kyiu23",
        "type": "link-list",
        "x": 0,
        "y": 6,
        "w": 3,
        "h": 2,
        "config": {
          "linkStyle": "quick-action",
          "label": "Việc mới",
          "sub": "Thêm vào Kanban",
          "icon": "check-circle",
          "hue": "blue"
        }
      },
      {
        "id": "w2n6kiw4",
        "type": "link-list",
        "x": 3,
        "y": 6,
        "w": 3,
        "h": 2,
        "config": {
          "linkStyle": "quick-action",
          "label": "Ghi chú mới",
          "sub": "Ingest vào vault",
          "icon": "pencil",
          "hue": "green"
        }
      },
      {
        "id": "w2e1jst5",
        "type": "link-list",
        "x": 6,
        "y": 6,
        "w": 3,
        "h": 2,
        "config": {
          "linkStyle": "quick-action",
          "label": "Ý tưởng content",
          "sub": "Kho ý tưởng",
          "icon": "sparkles",
          "hue": "amber"
        }
      },
      {
        "id": "w0ok3i36",
        "type": "link-list",
        "x": 9,
        "y": 6,
        "w": 3,
        "h": 2,
        "config": {
          "linkStyle": "quick-action",
          "label": "Mở dự án",
          "sub": "Thư mục dự án",
          "icon": "folder",
          "hue": "slate"
        }
      },
      {
        "id": "wsgkqmi7",
        "type": "radar",
        "x": 0,
        "y": 8,
        "w": 6,
        "h": 4,
        "config": {
          "axes": [
            "Điều hành",
            "Kinh doanh",
            "Học",
            "Sức khoẻ",
            "Gia đình",
            "Content"
          ],
          "values": [
            85,
            72,
            55,
            45,
            62,
            80
          ]
        }
      },
      {
        "id": "wbnfvfi8",
        "type": "collection",
        "x": 6,
        "y": 8,
        "w": 6,
        "h": 4,
        "config": {
          "title": "Việc cần làm",
          "collectionId": "tpl_dieuhanh_open_tasks",
          "view": "list",
          "limit": 12
        }
      },
      {
        "id": "wldvbqp9",
        "type": "pomodoro",
        "x": 0,
        "y": 12,
        "w": 3,
        "h": 4,
        "config": {
          "time": "25:00"
        }
      },
      {
        "id": "wmchh7da",
        "type": "collection",
        "x": 3,
        "y": 12,
        "w": 9,
        "h": 4,
        "config": {
          "title": "Task Manager",
          "collectionId": "tpl_dieuhanh_open_tasks",
          "statusProp": "status",
          "view": "table",
          "limit": 12
        }
      },
      {
        "id": "wu6lthhb",
        "type": "kpi",
        "x": 0,
        "y": 16,
        "w": 3,
        "h": 2,
        "config": {
          "label": "Số dự án",
          "dataMode": "count",
          "collectionId": "tpl_dieuhanh_projects",
          "accent": "blue"
        }
      },
      {
        "id": "wp702zjc",
        "type": "kpi",
        "x": 3,
        "y": 16,
        "w": 3,
        "h": 2,
        "config": {
          "label": "Việc đang mở",
          "dataMode": "count",
          "collectionId": "tpl_dieuhanh_open_tasks",
          "accent": "amber"
        }
      },
      {
        "id": "wnx26lkd",
        "type": "kpi",
        "x": 6,
        "y": 16,
        "w": 3,
        "h": 2,
        "config": {
          "label": "Concept",
          "dataMode": "count",
          "collectionId": "tpl_dieuhanh_concepts",
          "accent": "green"
        }
      },
      {
        "id": "wghnafoe",
        "type": "kpi",
        "x": 9,
        "y": 16,
        "w": 3,
        "h": 2,
        "config": {
          "label": "Framework",
          "dataMode": "count",
          "collectionId": "tpl_dieuhanh_frameworks",
          "accent": "blue"
        }
      },
      {
        "id": "wlwgh5xf",
        "type": "list",
        "x": 0,
        "y": 18,
        "w": 6,
        "h": 3,
        "config": {
          "title": "Nhắc & sự kiện",
          "items": [
            {
              "when": "09:00",
              "text": "Họp vận hành đội AI agent"
            },
            {
              "when": "14:30",
              "text": "Demo Pie Dashboard"
            },
            {
              "when": "17:00",
              "text": "Chốt ngân sách ads Q3"
            }
          ]
        }
      },
      {
        "id": "w4bkhdxg",
        "type": "markdown",
        "x": 6,
        "y": 18,
        "w": 6,
        "h": 3,
        "config": {
          "content": "**Ghi chú nhanh**\n\n- \n- "
        }
      },
      {
        "id": "w3k28wxh",
        "type": "timetable",
        "x": 0,
        "y": 21,
        "w": 12,
        "h": 4,
        "config": {
          "title": "Lịch tuần",
          "days": [
            "Hai",
            "Ba",
            "Tư",
            "Năm",
            "Sáu"
          ],
          "cellColors": {
            "Điều hành": "blue",
            "Học": "green",
            "Content": "amber",
            "Marketing": "amber",
            "Sale": "green",
            "Dự án": "blue"
          },
          "collectionId": "c_26151z"
        }
      },
      {
        "id": "wr2nq1ji",
        "type": "calendar",
        "x": 0,
        "y": 25,
        "w": 12,
        "h": 4,
        "config": {}
      }
    ],
    "locked": false,
    "role": "editor"
  },
  "collections": [
    {
      "id": "tpl_dieuhanh_projects",
      "name": "Dự án",
      "source": {
        "kind": "property",
        "property": "subtype",
        "equals": "project"
      },
      "entityType": "Project"
    },
    {
      "id": "tpl_dieuhanh_open_tasks",
      "name": "Việc đang mở",
      "source": {
        "kind": "task",
        "status": "open"
      },
      "entityType": "Task"
    },
    {
      "id": "tpl_dieuhanh_concepts",
      "name": "Concept",
      "source": {
        "kind": "property",
        "property": "type",
        "equals": "concept"
      },
      "entityType": "Concept"
    },
    {
      "id": "tpl_dieuhanh_frameworks",
      "name": "Framework",
      "source": {
        "kind": "property",
        "property": "type",
        "equals": "framework"
      },
      "entityType": "Framework"
    },
    {
      "id": "c_26151z",
      "name": "Lịch tuần",
      "entityType": "mdtable",
      "source": {
        "kind": "mdtable",
        "file": "5 EQUIP (Hộp Công Cụ)/Pie Dashboard (Bảng Điều Khiển)/Bảng dữ liệu/Lịch tuần.md",
        "raw": true
      }
    }
  ],
  "views": []
}
```
