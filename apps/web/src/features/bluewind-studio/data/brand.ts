// Sự thật thương hiệu — nguồn: playbook của khách + bluewind.vn. Không thêm điều chưa xác nhận.

export const BRAND = {
  name: "BLUEWIND",
  company: "Công ty TNHH sản xuất thương mại và dịch vụ Bluewind",
  taxCode: "0108124917",
  address: "B06-L16 An Vượng Villa, KĐT Dương Nội, Hà Đông, Hà Nội",
  hotline: "0868.456.394",
  email: "bluewindcontact@gmail.com",
  hours: "8:30–21:30",
  tagline: "Everyday Footwear",
  taglineVi: "Giày thời trang ứng dụng cho mỗi ngày",
  territory: "Tôn dáng",
  hook: "Mang vào là thấy dáng khác.",
  promise: ["Cao hơn", "Gọn chân hơn", "Êm cả ngày"],
  positioning:
    "Thương hiệu giày nữ thời trang ứng dụng, nổi bật với thiết kế tôn dáng, gọn chân và êm để đi cả ngày.",
  system: "FitLift 3/4/5 cm — hệ thiết kế, tiêu chuẩn nội bộ tuỳ dòng (không truyền thông là “công nghệ độc quyền”).",
  service:
    "Fit Guarantee: tư vấn size theo từng model, hỗ trợ đổi size lần đầu trong 7 ngày, lưu size khách đã mua cho lần sau.",
  audience: "Nữ 25–35 tuổi (German Trainer: 22–35), ưu tiên thời trang ứng dụng, dễ phối.",
  insight:
    "Khách không chỉ tìm giày “đẹp”: họ muốn cả outfit trông tốt hơn — cao hơn, chân gọn hơn, tỷ lệ cân đối hơn — mà vẫn đủ thoải mái để đi thường xuyên.",
  pain: "Muốn trông cao và chân thon hơn nhưng không muốn đi cao gót cả ngày.",
  tone:
    "Nữ tính, hiện đại, tinh tế, năng động; tránh quá sporty hoặc quá teen. Màu ưu tiên: trắng ngà, kem, be, hồng nhạt, bạc. Ưu tiên góc toàn thân hoặc từ đầu gối xuống.",
  lines: ["Sneaker", "Loafer", "Mary Jane", "Sandal"],
  lookbook: ["Đi học", "Công sở thanh lịch", "Hẹn hò cuối tuần", "Xách balo lên đường"],
  channels: {
    facebook: "facebook.com/bluewind.vn",
    tiktok: "@bluewind.official",
    shopee: "shopee.vn/bluewind.official",
    web: "bluewind.vn",
  },
};

export const PILLARS = [
  { id: "ton-dang", name: "Tôn dáng", color: "#C7808E", desc: "Chứng minh hiệu ứng tôn dáng bằng hình: Before/After, so sánh, góc toàn thân." },
  { id: "phoi-do", name: "Phối đồ", color: "#A5806F", desc: "Một đôi — nhiều outfit: váy, jeans, quần suông, đi làm, đi chơi, du lịch." },
  { id: "em-ca-ngay", name: "Êm cả ngày", color: "#3F8A59", desc: "Wear-test, đi làm 8 giờ, đi bộ, du lịch, phản hồi thực tế." },
  { id: "fit-size", name: "Fit & Size", color: "#C2862A", desc: "Cách chọn size, form từng model, chân bè / mu cao ở mức thực tế, Fit Guarantee." },
  { id: "transformation", name: "Transformation", color: "#B77F8A", desc: "Cùng một bộ đồ trước/sau khi đổi giày, reaction, makeover." },
] as const;
export type PillarId = (typeof PILLARS)[number]["id"];
export const pillarOf = (id: PillarId) => PILLARS.find((p) => p.id === id)!;

export const HARD_RULES = [
  { id: "R1", rule: "Không gọi sản phẩm là “giày độn đế”.", why: "Độ cao đế chỉ là công cụ tạo hiệu ứng tôn dáng, không phải định vị.", block: ["giày độn đế", "độn đế"] },
  { id: "R2", rule: "Không overclaim: “fit mọi bàn chân”, “không đau chân”, “êm nhất”, “công nghệ độc quyền”.", why: "Chỉ nói điều chứng minh được.", block: ["fit mọi bàn chân", "không đau chân", "êm nhất", "công nghệ độc quyền"] },
  { id: "R3", rule: "Không body-shaming: không tạo mặc cảm chiều cao, cân nặng, hình thể.", why: "Thông điệp là tôn dáng để mặc đẹp và tự tin hơn.", block: ["lùn", "chân ngắn", "béo", "chân xấu"] },
  { id: "R4", rule: "Before/After cùng outfit, cùng góc máy, cùng tư thế — chỉ đổi giày. Không kéo chân.", why: "Bằng chứng phải trung thực.", block: [] },
  { id: "R5", rule: "Không bịa giá, khuyến mãi, thành phần, chứng nhận.", why: "Sự thật sản phẩm chỉ lấy từ nhãn và tài liệu sản phẩm.", block: ["giảm 50%", "freeship toàn quốc", "chứng nhận"] },
  { id: "R6", rule: "Không hứa bảo hành bong đế.", why: "Chính sách bảo hành bong đế chưa được xác nhận.", block: ["bảo hành bong đế", "bảo hành trọn đời"] },
  { id: "R7", rule: "Không dùng “êm — nhẹ — đẹp” làm thông điệp chính đứng độc lập.", why: "Đó là bằng chứng hỗ trợ cho promise “cao hơn — gọn chân hơn — êm cả ngày”.", block: [] },
];

export const HERO = {
  name: "Giày German Trainer nữ retro",
  price: 699000,
  sizes: [35, 36, 37, 38, 39, 40],
  colors: [
    { id: "be", name: "Be", hex: "#E6D9CF", desc: "Trắng ngà phối da lộn xám-be ở mũi chữ T và gót — thanh lịch, hợp đi làm." },
    { id: "hong", name: "Hồng", hex: "#E7BEC5", desc: "Hồng phấn phối da lộn hồng đậm hơn ở mũi và gót — nữ tính." },
  ],
  specs: [
    ["Form", "Cổ thấp, mũi tròn chữ T, dây trắng dẹt, sao đục lỗ bên thân, logo BN trên lưỡi gà và ở gót"],
    ["Chất liệu", "Mũ da lộn · Lót microfiber · Lót đế EVA · Đế cao su dán keo, mặt đế gum caramel núm tròn"],
    ["Số đo đế", "Đế khoảng 4 cm, tôn dáng khoảng 3 cm — luôn viết và nói “khoảng”"],
    ["Đóng gói", "Full hộp, giấy nến, gói hút ẩm"],
    ["Phải nói thật", "Da lộn kỵ nước: tránh mưa lớn, không ngâm nước, không sấy nóng. Không hứa bảo hành bong đế."],
  ] as [string, string][],
  lockBe:
    "Bluewind German Trainer women's retro sneaker, BEIGE colorway: off-white smooth upper, light grey-beige suede T-shaped toe overlay and suede heel panel, perforated star made of small holes on the side panel, white flat laces, low collar, round toe, BN logo on the suede tongue label and on the heel tab, caramel gum rubber outsole with round studs, glued rubber sole, EVA insole, microfiber lining. Use the provided real product photo as the exact first frame and the only product reference. Preserve the shoe 100% identical: same color, suede texture, perforated star, BN logos, laces and gum outsole in every frame. Do not redesign the shoe.",
  lockHong:
    "Bluewind German Trainer women's retro sneaker, PINK colorway: pastel pink smooth upper, dusty pink suede T-shaped toe overlay and suede heel panel, perforated star made of small holes on the side panel, white flat laces, low collar, round toe, BN logo on the suede tongue label and on the heel tab, caramel gum rubber outsole with round studs, glued rubber sole, EVA insole, microfiber lining. Use the provided real product photo as the exact first frame and the only product reference. Preserve the shoe 100% identical: same color, suede texture, perforated star, BN logos, laces and gum outsole in every frame. Do not redesign the shoe.",
};

export const PHOTOS = [
  { src: "/media/product/anh-1.jpg", cap: "Ảnh 1 · Be · 3/4 phía trước, đủ đôi — ảnh hero, packshot K1, K2, K3, K7, K9" },
  { src: "/media/product/anh-2.jpg", cap: "Ảnh 2 · Be · Ngang hông — form gọn, cổ thấp, sao đục lỗ" },
  { src: "/media/product/anh-3.jpg", cap: "Ảnh 3 · Be · Từ trên xuống — dây trắng, lưỡi gà logo BN" },
  { src: "/media/product/anh-4.jpg", cap: "Ảnh 4 · Be · Cận gót sau, logo BN" },
  { src: "/media/product/anh-5.jpg", cap: "Ảnh 5 · Be · Đế gum + thân 3/4 — cảnh đế bám sàn K1, K7" },
  { src: "/media/product/anh-6.jpg", cap: "Ảnh 6 · Be · Macro lưỡi gà & dây — không để AI vẽ lại" },
  { src: "/media/product/anh-7.jpg", cap: "Ảnh 7 · Hồng · Collage đủ các góc — khoá chính K4, K5, K6, K8, K10" },
  { src: "/media/product/anh-8.jpg", cap: "Ảnh 8 · Hồng · Collage vuông — đối chiếu chi tiết" },
  { src: "/media/product/anh-10.jpg", cap: "Ảnh 10 · Hồng · Lifestyle — first frame K5, K10" },
];

export const PROMPT_BLOCKS = [
  { n: 1, name: "Hành động & góc máy", changes: true, desc: "Cảnh quay gì, máy đứng đâu, di chuyển thế nào." },
  { n: 2, name: "PRODUCT LOCK", changes: false, desc: "Khối mô tả sản phẩm nguyên văn, chỉ đổi Be/Hồng." },
  { n: 3, name: "First frame", changes: false, desc: "Ảnh thật làm khung đầu, nguồn tham chiếu duy nhất." },
  { n: 4, name: "Định dạng & tông", changes: false, desc: "Dọc 9:16, photorealistic, sáng mềm, trắng ngà / kem / hồng nhạt." },
  { n: 5, name: "Cấm chữ trên hình", changes: false, desc: "No text, no captions, no subtitles, no extra logos, no watermark." },
  { n: 6, name: "Khoá tỷ lệ cơ thể", changes: false, desc: "Không kéo chân; Before/After giữ outfit, góc, tư thế." },
  { n: 7, name: "Voice + thoại", changes: true, desc: "Kiểu voice đã chốt + thoại nguyên văn, có “saying exactly”." },
];

export const PLAYBOOK_STEPS = [
  { n: 1, name: "Brief", full: "Brief & concept", out: "Concept + kiểu voice chốt" },
  { n: 2, name: "Kịch bản", full: "Viết kịch bản 40–60s", out: "5 cảnh, thoại theo mốc giây" },
  { n: 3, name: "Prompt", full: "Full prompt từng cảnh", out: "5 prompt 7 khối / video" },
  { n: 4, name: "Render đoạn", full: "Tạo video từng đoạn ~10s", out: "5 clip thô 9:16" },
  { n: 5, name: "Sửa lỗi", full: "Xử lý lỗi thường gặp", out: "Clip sạch lỗi" },
  { n: 6, name: "Nối final", full: "Cắt đuôi thừa & nối", out: "1 file 40–60s" },
  { n: 7, name: "QC", full: "QC 3 lớp trên file final", out: "Đạt checklist" },
  { n: 8, name: "Giao", full: "Giao bản hoàn thiện", out: "Final + phụ đề dựng" },
];

export const QC_CHECKLIST = [
  { layer: "Kỹ thuật", items: ["Thời lượng 40–60 giây", "720×1280 dọc 9:16", "Có tiếng, H.264/AAC"] },
  { layer: "Hình ảnh", items: ["Cùng khuôn mặt, tóc, trang phục xuyên suốt", "Giày đúng ảnh thật: da lộn, sao đục lỗ, logo BN, đế gum", "Không phụ đề/chữ cháy sẵn trong hình"] },
  { layer: "Âm thanh & chuyển động", items: ["Thoại đúng nguyên văn, đúng người nói", "volumedetect ~−17 dB, đỉnh < 0 dB", "freezedetect: không đứng hình ≥ 0,8s"] },
];

export const PERSONAS = [
  { name: "Linh · 27 · nhân viên văn phòng", h: "1m55", need: "Đi làm 8 tiếng, muốn trông cao và thanh lịch mà không cao gót.", trigger: "Wear-test “đi làm cả ngày”, Before/After cạnh thước đo.", share: 42 },
  { name: "Mai · 23 · sinh viên năm cuối", h: "1m53", need: "Một đôi phối được váy, jeans, quần suông; giá dưới 700k.", trigger: "“1 đôi — 3 outfit”, trend POV/GRWM.", share: 31 },
  { name: "Hà · 32 · mẹ bỉm đi làm lại", h: "1m58", need: "Êm, dễ vệ sinh, mua tặng hoặc mua cho mình sau sinh.", trigger: "Unboxing “5 câu hỏi”, chăm sóc da lộn, Fit Guarantee.", share: 27 },
];

export const FAQ_SIZE = [
  { q: "Chân mình dài 23,5 cm thì đi size nào?", a: "Đo chiều dài bàn chân buổi chiều, đối chiếu bảng size từng model. Chưa chắc, nhắn shop để được tư vấn theo model và hỗ trợ đổi size lần đầu trong 7 ngày (Fit Guarantee)." },
  { q: "Chân bè / mu cao có đi được không?", a: "Form German Trainer mũi tròn, dây buộc nên chỉnh được độ ôm ở mức thực tế. Shop tư vấn theo số đo cụ thể, không hứa “fit mọi bàn chân”." },
  { q: "Đế cao bao nhiêu?", a: "Đế khoảng 4 cm, tôn dáng khoảng 3 cm (luôn nói “khoảng”)." },
  { q: "Đi mưa được không?", a: "Da lộn kỵ nước: tránh mưa lớn, không ngâm nước, không sấy nóng. Lỡ ướt thì thấm khô tự nhiên, chải lại bằng bàn chải da lộn." },
  { q: "Có bảo hành bong đế không?", a: "Chính sách này chưa được xác nhận — agent không hứa, chuyển câu hỏi cho nhân viên." },
];
