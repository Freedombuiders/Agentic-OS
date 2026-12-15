# Định dạng dữ liệu Daily note — Hành Trình Chiến Binh

Lấy đúng từ code plugin `10x-os/src/ngay/` (26–27/09/2026). Plugin đọc YAML trong từng code block; trường thiếu = trống.

## Frontmatter (chỉ những ô Vòng Ngày dùng)

| Ô | Giá trị | Khi nào ghi |
|---|---|---|
| `mit` | `"<Mặt trận>: <việc>"` (ngoài mặt trận thì chỉ `"<việc>"` + `mit_ngoai_mat_tran: true`) | Hoàng chốt MIT |
| `mit_trang_thai` | `chua` · `dang` · `xong` · `hoan` · `huy` | Hoàng báo tiến độ |
| `lap_muon` | `true` | MIT chốt sau 12:00 |
| `mit_nhan` | `dot-pha` · `tang-truong` · `van-hanh` | Chủ Nhật, Hoàng gắn mức |
| `phut_duyet` | số phút | tối |
| `trang_thai_ngay` | `da-khep` | chỉ khi Hoàng đồng ý khép |

## ```` ```ngay-ke-hoach ````

```yaml
viec:
  - ten: Duyệt 3 listing InkSpire còn lại
    mat_tran: InkSpire Studios      # tên ngắn của mặt trận · "ngoai" = ngoài mặt trận
    loai: chinh                     # chinh | phu — tối đa 3 việc chính tính cả MIT
    trang_thai: chua                # chua | dang | xong | hoan | huy
    tu_ngay: 2026-09-27             # ngày việc xuất hiện lần đầu (việc mang sang giữ ngày cũ)
bo_qua:
  - <tên việc chờ duyệt Hoàng bảo bỏ qua hôm nay>
```
MIT **không** nằm trong `viec` (sống ở frontmatter).

## ```` ```ngay-review ````

```yaml
gia_tri:
  - gia_tri: Khách pilot rõ bước tiếp
    viec: Gửi đề xuất pilot cho chị Vân Anh
hoc_duoc:
  - aha: Agenda trước họp
    bai_hoc: Họp thiếu agenda thì kéo dài; từ mai gửi agenda trước.
capture:
  - noi_dung: Ý tưởng Agent viết offer cho khách AI-HUB
chuyen_sang:
  - viec: Duyệt listing InkSpire
    buoc_tiep: sửa mô tả listing 3
    han: 10:00
biet_on:
  - ai: Vợ đưa con đi học
    vi_sao: để tôi có buổi sáng làm việc sâu
quyet_dinh:
  - quyet_dinh: Ý tưởng Agent viết offer → để chờ tới nhìn lại tuần
    loi_ra: de-cho                  # tu-lam | giao | xay-he-thong | chat-loc | de-cho | luu-tru
khong_co_quyet_dinh: true           # chỉ khi Hoàng nói hôm nay không có quyết định
```

## ```` ```chi-so ```` (12 chỉ số Domino)

Giữ nguyên từng dòng, chỉ điền số sau dấu `:` — không xoá chú thích `# …`.
Khoá: `ngu` (giờ) · `can-nang` (kg) · `nuoc` (lít) · `chay` (km) · `gym` (buổi) · `the-thao` (phút) · `an` (bữa) · `sau` (giờ) · `gia-dinh` (phút) · `con` (phút) · `doc` (phút) · `tien` (triệu).

## ```` ```ngay-domino ````

```yaml
khong_do: true      # chỉ khi Hoàng nói hôm nay không đo
```

## ```` ```ngay-trieu-do ````

> **Cơ hội triệu đô** (ACR-012): Hoàng kể thấy ai đang đau vì việc gì → ghi `co_hoi` (không ghi vào `y_tuong` / `quan_sat`). Hỏi thêm tối đa 1 lượt: *Who 10X?* và 3 điểm 1–5 (a/b/c gợi ý mức). Hoàng không chấm thì bỏ khoá điểm — AI không tự chấm.

```yaml
co_hoi:         # 💰 cơ hội triệu đô (ACR-012) — thấy ai đang ĐAU vì việc gì
  - ten: Hệ marketing/sale cho BimSpeed
    boi_canh: AI coding làm addin Revit rất nhanh, sản phẩm tốt
    van_de: Có sản phẩm nhưng không có hệ bán → không ra lợi nhuận
    who: ""          # Who 10X — ai làm được thay Hoàng (để trống nếu chưa biết)
    dau: 4           # Pain Size 1–5 — SỐ, không để trong ngoặc kép
    kha_nang: 5      # Ability 1–5
                     # khop (Alignment 1–5): Hoàng chưa chấm → BỎ HẲN KHOÁ, không ghi 0
    nguon: quan sát 27/09
cau_hoi:        # câu hỏi triệu đô
  - noi_dung: Nếu chỉ giữ một kênh bán, giữ kênh nào?
    vi_sao: Chạm nút thắt phân tán kênh
    nguon: Buổi họp POD
y_tuong: []     # ý tưởng triệu đô
bai_hoc: []     # bài học triệu đô
quyet_dinh: []  # quyết định triệu đô
quan_sat: []    # quan sát triệu đô
nguoi_lien_he:
  - noi_dung: Anh Tú
    vi_sao: chốt lịch họp POD
    nguon: Zalo  # cách liên hệ
```

## ```` ```ngay-lich ````

```yaml
su_kien:
  - tu: "06:00"
    den: "07:00"
    ten: Chạy với Trọng ở Park City
    can_co: Chạy đủ 3 km
    trang_thai: chua-dien-ra   # chua-dien-ra | hoan-thanh | doi-lich | huy | khong-dien-ra
    thuc_te: Chạy 3,2 km       # sau sự kiện
    next: Đăng ký giải 5 km    # việc tiếp theo — sáng mai hiện ở chờ duyệt
    gcal: cho                  # sự kiện mới luôn "cho" — plugin tự đẩy Google khi đã kết nối
```

## ```` ```ngay-suc-khoe ````

```yaml
bua:
  - bua: trua                 # sang | trua | toi | phu — mỗi bữa một phần tử
    gio: "12:08"              # chỉ khi biết giờ
    mo_ta: 1 bát cơm trắng; 100 g cá rô phi; 1 đĩa rau muống
    muc_no: 3                 # 1–5
    co: chua-cay,beo          # tuỳ chọn
    bo_bua: true              # khi Hoàng bỏ bữa
do_uong:
  - loai: ca-phe              # ca-phe | tra | co-ga | bia-ruou | nuoc | khac
    sl: 1
trieu_chung: o-hoi,dau-hong   # o-hoi · o-chua · dau-thuong-vi · buon-non · dau-hong · ho-khan
khong_trieu_chung: true       # khi Hoàng nói không có triệu chứng
cang_thang: 3                 # 1–5
van_dong: Chạy 3,2 km
di_ngu: "22:00"
day: "05:00"
ngu_trua: 20
co_the:                       # 1 Chỉ số cơ thể (cân nặng vẫn ghi ở chi-so)
  mo: 20.4                    # % mỡ
  co: 55                      # kg cơ
  nuoc: 55                    # % nước cơ thể
  mo_noi_tang: 8
  xuong: 3
  tuoi_sinh_hoc: 30
  voc_dang: Cân đối
  nhip_tho: 16
  bmr: 1600                   # kcal năng lượng cơ bản
huyet_ap: 120/75
nhip_tim: 62                  # nhịp tim nghỉ
van_dong_so:                  # 3 Vận động (tạ · chạy · vận động khác ghi ở chi-so)
  boi: 30                     # phút
  pickleball: 60
  dap_xe: 20
  di_bo: 25
  tho_bung: 10
  so_buoc: 9500
giac_ngu:                     # 4 Giấc ngủ Huawei (tổng ngủ đêm ghi ở chi-so `ngu`, đơn vị giờ)
  sau: 92                     # phút
  nong: 240
  rem: 85
  thuc_giac: 2
  diem: 81                    # điểm giấc ngủ /100
ghi_chu_cs:                   # ghi chú từng chỉ số (khoá = tên dòng)
  ngu_sau: ngủ muộn vì làm việc
# ACR-016: chỉ ghi số Hoàng nói — trống ≠ 0; mục tiêu không ghi ở đây (sống trong Mục Tiêu Sức Khoẻ 2026)
```
Không ghi `mon` (bảng món + kcal) — plugin tự tra khi Hoàng bấm "Tính calo và đạm". Ảnh bữa ăn: Hoàng dán trên máy tính hoặc gửi Hermes.

## ```` ```ngay-thu ````

```yaml
thu: |-
  <nguyên văn Hoàng đọc — nhiều dòng>
```

## ```` ```ngay-lien-ket ````

```yaml
lien_ket:
  - <tên note đúng như tên file, không có [[ ]]>
```

## ```` ```tong-ket-tuan ```` (trong note tuần)

```yaml
mot_viec: <việc tạo khác biệt lớn nhất của tuần>
```
Các ô `nhan_xet_*` do plugin + Claude CLI ghi — không sửa tay.
