# Kiến trúc AIOS: tăng trưởng bằng video, chốt đơn bằng agent

Lõi AIOS là hệ thống tăng trưởng: làm video content, đăng đa kênh, đo kết quả. Khách quan tâm thì nhắn vào kênh chat;
agent (GenBot hoặc agent tự code bằng Vercel AI SDK) trả lời, chốt đơn và thu cọc. Kênh chat đi qua Pancake là chính,
Zalo cá nhân đã có sẵn, Rocket thêm sau qua cùng một adapter kênh. Sản phẩm, đơn và tồn kho vẫn nằm ở Pancake POS;
AIOS chỉ gọi API, không giữ bản sổ sách riêng.

Màu: tím là phần của AIOS, xanh là dịch vụ bên ngoài, cam là tiền.

## 1. Toàn bộ quy trình

```mermaid
flowchart TD
    classDef aios fill:#EEEDFE,stroke:#534AB7,color:#3C3489
    classDef ext fill:#E1F5EE,stroke:#0F6E56,color:#085041
    classDef money fill:#FAEEDA,stroke:#854F0B,color:#633806
    classDef staff fill:#F1EFE8,stroke:#5F5E5A,color:#444441

    subgraph G["1. Lõi tăng trưởng (AIOS)"]
        G1["Ý tưởng, kịch bản<br/>Brain, ngách, mẫu viral"]:::aios
        G2["Video Studio<br/>LumReels, Talking Head, Flow"]:::aios
        G3["Đăng đa kênh<br/>FB, TikTok, YouTube, Zalo"]:::aios
        G1 --> G2 --> G3
    end

    G3 --> K0(["Khách xem video, quảng cáo"]):::staff
    K0 --> K1["Khách nhắn tin hoặc bình luận"]:::staff

    subgraph C["2. Kênh chat (bên ngoài)"]
        C1["Pancake<br/>FB, IG, Zalo OA"]:::ext
        C2["Zalo cá nhân"]:::ext
        C3["Rocket<br/>(thêm sau)"]:::ext
    end

    K1 --> C1
    K1 --> C2
    K1 -.-> C3

    subgraph I["3. Hộp thư Chăm sóc (AIOS)"]
        I1["Adapter kênh<br/>webhook + quét bù 2 phút"]:::aios
        I2["Ghi tin, gắn nguồn<br/>bài, quảng cáo, video"]:::aios
        I3{"Lọc tin"}:::aios
        I1 --> I2 --> I3
    end

    C1 --> I1
    C2 --> I1
    C3 -.-> I1

    I3 -- "rác, khách từ chối" --> X0["Bỏ qua"]:::staff
    I3 -- "khiếu nại, đòi hoàn,<br/>chuyện riêng" --> H0["Chuyển nhân viên<br/>gắn thẻ, báo"]:::staff
    I3 -- "tin cần trả lời" --> A0

    subgraph A["4. Agent chốt đơn (đổi được)"]
        A0{"Chọn agent<br/>theo kênh, page"}:::aios
        A1["GenBot<br/>có sẵn, chạy trên máy"]:::aios
        A2["Agent Vercel AI SDK<br/>tự code, gọi tool"]:::aios
        A0 --> A1
        A0 --> A2
    end

    subgraph T["5. Công cụ của agent"]
        T1["Sản phẩm, Brain<br/>giá, ảnh, chính sách"]:::aios
        T2["Pancake POS API<br/>tồn kho, tạo đơn, ghi cọc"]:::ext
        T3["Tạo QR cọc<br/>mã riêng mỗi khách"]:::money
    end

    A1 <--> T1
    A2 <--> T1
    A1 <--> T2
    A2 <--> T2
    A2 --> T3
    A1 --> T3

    A1 --> R0
    A2 --> R0
    R0{"Kết quả lượt"}:::aios
    R0 -- "trả lời" --> S0["Gửi qua kênh<br/>giờ nghỉ, hạn mức"]:::aios
    R0 -- "không chắc" --> D0["Lưu nháp<br/>nhân viên duyệt"]:::staff
    R0 -- "handoff" --> H0
    S0 --> C1
    S0 --> C2
    D0 --> S0

    subgraph P["6. Cọc và xác nhận"]
        P1["Khách quét QR<br/>chuyển 300k"]:::money
        P2["Báo tiền về<br/>SePay, Casso hoặc QR của POS"]:::money
        P3{"Khớp mã<br/>và số tiền"}:::aios
        P4["Ghi cọc vào đơn POS<br/>nhắn khách xác nhận"]:::aios
        P5["Lệch tiền, thiếu mã<br/>Hộp ca cho nhân viên"]:::staff
        P1 --> P2 --> P3
        P3 -- "khớp" --> P4
        P3 -- "lệch" --> P5
    end

    T3 --> P1
    P4 --> T2
    P4 --> S0

    T2 --> O1["Nhân viên đóng gói, giao<br/>trên Pancake POS"]:::staff

    subgraph M["7. Đo và vòng lặp"]
        M1["Gắn đơn với hội thoại<br/>và video gốc"]:::aios
        M2["Báo cáo: video nào<br/>ra tin, ra cọc, ra đơn"]:::aios
        M1 --> M2
    end

    O1 --> M1
    I2 --> M1
    M2 -.->|làm thêm video thắng| G1
```

## 2. Một lượt chốt cọc

```mermaid
sequenceDiagram
    autonumber
    actor K as Khách
    participant PC as Pancake chat
    participant CS as Hộp thư Chăm sóc
    participant AG as Agent (GenBot / AI SDK)
    participant POS as Pancake POS
    participant BK as Báo số dư (SePay/Casso)

    K->>PC: "Mẫu này còn size M không?"
    PC->>CS: webhook có tin mới
    CS->>PC: đọc lại hội thoại bằng token
    CS->>AG: lượt mới (tin, lịch sử, nguồn video)
    AG->>POS: tra tồn kho, giá
    POS-->>AG: còn 3, giá 450k
    AG-->>CS: trả lời + gợi ý cọc
    CS->>PC: gửi tin
    PC->>K: "Còn size M ạ, chị cọc 300k để giữ hàng nhé"
    K->>PC: "Ok chị cọc"
    PC->>CS: webhook
    CS->>AG: lượt mới
    AG->>POS: tạo đơn nháp
    AG-->>CS: QR 300k, nội dung CB7K2Q
    CS->>PC: gửi ảnh QR
    K->>BK: chuyển khoản 300k "CB7K2Q"
    BK->>CS: webhook tiền về
    CS->>CS: khớp mã và số tiền
    alt khớp
        CS->>POS: ghi cọc 300k vào đơn
        CS->>PC: "Đã nhận cọc 300k, shop giữ hàng cho chị"
    else lệch hoặc không có mã
        CS->>CS: mở ca cho nhân viên
    end
```

## 3. Phần đã có và phần cần làm

| Phần | Trạng thái |
|---|---|
| Video Studio, marketing đa kênh, đăng bài | Đã có |
| Kênh Pancake trong Chăm sóc (webhook, quét bù, gửi) | Đã có (`apps/server/src/pancake/`) |
| Kênh Zalo cá nhân | Đã có |
| GenBot trả lời, nháp, chuyển người | Đã có (`apps/server/src/care/bot.ts`) |
| Chọn agent theo page: GenBot hoặc agent Vercel AI SDK | Cần làm |
| Tool cho agent: tra tồn, tạo đơn, ghi cọc qua Pancake POS API | Cần làm |
| QR cọc mã riêng, nhận báo tiền về, tự khớp | Cần làm |
| Gắn hội thoại và đơn với video gốc, báo cáo video ra đơn | Cần làm |
| Adapter Rocket | Sau này |
