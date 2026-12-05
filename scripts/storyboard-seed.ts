// Nạp việc mẫu Storyboard Video: tập 01 Sơn Toàn Cầu "Sơn đón Tết" (04/12/2026) → việc is_template=1 (id sb_000000000001).
// Chạy: npm run storyboard:seed   (chạy lại được: ghi đè việc mẫu, không đụng việc khác)
// Nguồn: bản làm tay trong tony-brain (lap_storyboard.py, dung_phim_v4.py); lời, cảnh, cách sửa nhúng sẵn ở đây.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb } from '../apps/server/src/db.js';
import { omniCredits, storyboardDocSchema } from '../packages/shared/src/storyboard.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EP = '/Users/tonyhoang/Developer/GitHub/tony-brain/_ASSETS/Videos/Chi Oanh Son Toan Cau 01 son don Tet 2026-12-04';
const FLOW = path.join(ROOT, 'data/flow/out/SonToanCau-01-v3');
const JOB = 'sb_000000000001';
const TITLE = 'Mẫu: Sơn Toàn Cầu tập 01 · Sơn đón Tết';

const LOC = {
  "room_old": "a half-renovated old Saigon townhouse living room: worn off-white walls with yellow water stains, bubbling and peeling paint patches, black mildew along the bottom of the wall, a folding aluminium ladder, plain paint buckets, rollers and a tray on a dusty tiled floor, warm late-afternoon sunlight through a side window",
  "room_new": "the SAME townhouse living room after the job: walls freshly painted a smooth warm cream colour, clean floor, bright daylight",
  "shop": "a tidy paint shop: shelves of plain unbranded paint buckets, a colour fan deck on the counter, bright clean light"
};

const CLIPS = [
  {
    "id": "C1",
    "duration": 15,
    "title": "Mở đầu + Luật 1",
    "shots": [
      {
        "who": "Oanh",
        "say": "Khoan chú Tư!",
        "frame": "close-up",
        "where": "room_old",
        "action": "Chú Tư's roller presses white paint onto a bubbling, peeling patch of wall; Chị Oanh's hand darts in and grabs the roller handle, stopping it.",
        "insert": false,
        "cut": "hard"
      },
      {
        "who": "Oanh",
        "say": "Sơn đón Tết mà lăn đè thẳng lên tường cũ phồng rộp thế này",
        "frame": "medium two-shot",
        "where": "room_old",
        "action": "Chị Oanh, still holding the roller handle, points at the blistered wall and talks fast to him; Chú Tư beside her.",
        "insert": false,
        "cut": "hard"
      },
      {
        "who": "Oanh",
        "say": "là ra Giêng bong cả mảng!",
        "frame": "close-up, no faces",
        "where": "room_old",
        "action": "INSERT: a big sheet of fresh white paint lifts off the old wall and peels away in one large flake, falling to the floor.",
        "insert": true,
        "cut": "hard"
      },
      {
        "who": "Tu",
        "say": "Sơn hai lớp cho dày là che hết mà cô!",
        "frame": "medium close-up",
        "where": "room_old",
        "action": "Chú Tư shrugs with the roller in hand and answers with a stubborn grin.",
        "insert": false,
        "cut": "hard"
      },
      {
        "who": "Oanh",
        "say": "Lớp sơn cũ phồng rộp phải cạo sạch tận gốc,",
        "frame": "extreme close-up, no faces",
        "where": "room_old",
        "action": "INSERT: a steel scraper slides under a paint blister and one big flake peels off in a single piece, bare wall underneath.",
        "insert": true,
        "cut": "hard"
      },
      {
        "who": "Oanh",
        "say": "rêu mốc chân tường chà rửa thật kỹ,",
        "frame": "close-up, no faces",
        "where": "room_old",
        "action": "INSERT: a stiff brush scrubs black mildew off the bottom of the wall, dirty foam running down.",
        "insert": true,
        "cut": "hard"
      },
      {
        "who": "Oanh",
        "say": "rồi đợi tường khô hẳn",
        "frame": "close-up",
        "where": "room_old",
        "action": "Chị Oanh lays her palm flat on the bare scraped wall to feel if it is dry, then looks at the lens and nods.",
        "insert": false,
        "cut": "hard"
      },
      {
        "who": "Oanh",
        "say": "mới được lăn lớp đầu tiên.",
        "frame": "medium shot",
        "where": "room_old",
        "action": "Chị Oanh hands the roller back to Chú Tư; he rolls the first long white stroke up the clean, dry wall.",
        "insert": false,
        "cut": "hard"
      }
    ],
    "overlays": [
      {
        "at": 0,
        "text": "ĐỪNG SƠN ĐÈ\nLÊN TƯỜNG CŨ"
      },
      {
        "at": 8.0,
        "text": "1. CẠO SẠCH, CHÀ MỐC\nĐỢI TƯỜNG KHÔ"
      }
    ]
  },
  {
    "id": "C2",
    "duration": 15,
    "title": "Luật 2 + Luật 3",
    "shots": [
      {
        "who": "Tu",
        "say": "Ố vàng này sơn đè là che được mà!",
        "frame": "low-angle medium shot",
        "where": "room_old",
        "action": "Chú Tư points up at a big yellow-brown water stain in the corner where the wall meets the ceiling, talking.",
        "insert": false,
        "cut": "hard"
      },
      {
        "who": "Oanh",
        "say": "Ố vàng là nước đang thấm từ trên xuống!",
        "frame": "close-up, no faces",
        "where": "room_old",
        "action": "INSERT: water seeps out of a hairline crack in the ceiling corner and runs down through the yellow stain; one drop forms and falls.",
        "insert": true,
        "cut": "hard"
      },
      {
        "who": "Oanh",
        "say": "Chưa xử lý chống thấm mà sơn đè",
        "frame": "close-up, no faces",
        "where": "room_old",
        "action": "INSERT: a roller paints white straight over the yellow stain and it disappears under the fresh paint.",
        "insert": true,
        "cut": "hard"
      },
      {
        "who": "Oanh",
        "say": "thì chưa tới Tết đã ố lại.",
        "frame": "close-up, no faces",
        "where": "room_old",
        "action": "INSERT: the same freshly painted spot, the yellow stain slowly bleeds back through the white paint (time-lapse).",
        "insert": true,
        "cut": "hard"
      },
      {
        "who": "Oanh",
        "say": "Tường cũ bắt buộc phải có sơn lót.",
        "frame": "low medium shot",
        "where": "room_old",
        "action": "Chị Oanh and Chú Tư squat side by side next to an open bucket of white primer; she taps the bucket and holds up one finger.",
        "insert": false,
        "cut": "hard"
      },
      {
        "who": "Oanh",
        "say": "Bỏ lót là sơn phủ ăn không đều,",
        "frame": "close-up, no faces",
        "where": "room_old",
        "action": "INSERT: a roller of cream paint on an unprimed old wall leaves a blotchy, uneven coat with old patches showing through.",
        "insert": true,
        "cut": "hard"
      },
      {
        "who": "Oanh",
        "say": "mau phai, mau bong,",
        "frame": "extreme close-up, no faces",
        "where": "room_old",
        "action": "INSERT: a finger rubs a faded, chalky painted wall; powder comes off and a flake of paint drops.",
        "insert": true,
        "cut": "hard"
      },
      {
        "who": "Oanh",
        "say": "tốn tiền sơn lại.",
        "frame": "medium close-up",
        "where": "room_old",
        "action": "Chú Tư scratches his head under the hard hat and winces; Chị Oanh smiles knowingly at the lens.",
        "insert": false,
        "cut": "hard"
      }
    ],
    "overlays": [
      {
        "at": 0,
        "text": "2. Ố VÀNG = NƯỚC THẤM\nCHỐNG THẤM TRƯỚC"
      },
      {
        "at": 8.7,
        "text": "3. KHÔNG BỎ SƠN LÓT"
      }
    ]
  },
  {
    "id": "C3",
    "duration": 15,
    "title": "Luật 4 + Luật 5",
    "shots": [
      {
        "who": "Oanh",
        "say": "Mua sơn nhớ coi tem chống giả",
        "frame": "extreme close-up",
        "where": "room_old",
        "action": "INSERT: Chị Oanh's fingertip taps a small silver hologram sticker on a plain unbranded white paint bucket; it glints as the bucket turns.",
        "insert": true,
        "cut": "hard"
      },
      {
        "who": "Oanh",
        "say": "với hạn dùng trên thùng.",
        "frame": "extreme close-up, no faces",
        "where": "room_old",
        "action": "INSERT: her fingertip slides along a printed date line on the bucket label (text unreadable).",
        "insert": true,
        "cut": "hard"
      },
      {
        "who": "Oanh",
        "say": "Thùng nào rẻ bất thường",
        "frame": "medium close-up",
        "where": "room_old",
        "action": "Chị Oanh raises an eyebrow and wags a finger in warning at Chú Tư, who scratches his head.",
        "insert": false,
        "cut": "hard"
      },
      {
        "who": "Oanh",
        "say": "là coi chừng hàng pha nước nha chú.",
        "frame": "close-up, no faces",
        "where": "room_old",
        "action": "INSERT: a stir stick lifts out of an open bucket and the paint runs off it thin and watery like milk.",
        "insert": true,
        "cut": "whip"
      },
      {
        "who": "Oanh",
        "say": "Nhớ đúng một lót hai phủ.",
        "frame": "wide shot",
        "where": "room_new",
        "action": "FAST WHIP PAN lands in the same room now freshly painted cream; both stand in the middle, she holds up one finger, then two.",
        "insert": false,
        "cut": "hard"
      },
      {
        "who": "Oanh",
        "say": "Lớp trước khô đủ thời gian ghi trên thùng mới lăn lớp sau,",
        "frame": "close-up, no faces",
        "where": "room_new",
        "action": "INSERT: a roller lays a smooth warm cream finish coat over a white primed wall, even coverage.",
        "insert": true,
        "cut": "hard"
      },
      {
        "who": "Oanh",
        "say": "trời mưa tường còn ẩm",
        "frame": "close-up, no faces",
        "where": "room_new",
        "action": "INSERT: rain streams down the side window; beads of moisture on the wall beside it.",
        "insert": true,
        "cut": "hard"
      },
      {
        "who": "Oanh",
        "say": "là tuyệt đối chưa sơn.",
        "frame": "medium shot",
        "where": "room_new",
        "action": "Chị Oanh crosses her forearms in a firm X sign with a confident smile; Chú Tư folds his arms and nods.",
        "insert": false,
        "cut": "hard"
      }
    ],
    "overlays": [
      {
        "at": 0,
        "text": "4. SOI TEM CHÍNH HÃNG\nVÀ HẠN DÙNG"
      },
      {
        "at": 6.9,
        "text": "5. 1 LÓT 2 PHỦ\nTƯỜNG KHÔ MỚI SƠN"
      }
    ]
  },
  {
    "id": "C4",
    "duration": 7,
    "title": "Kêu gọi",
    "shots": [
      {
        "who": "Oanh",
        "say": "Lưu lại gửi thợ liền nha!",
        "frame": "medium close-up",
        "where": "shop",
        "action": "Chị Oanh smiles and talks straight into the lens at the counter.",
        "insert": false,
        "cut": "hard"
      },
      {
        "who": "Oanh",
        "say": "Chụp ảnh tường gửi Zalo Sơn Toàn Cầu,",
        "frame": "close-up, no faces",
        "where": "room_old",
        "action": "INSERT: a hand holds up a phone and photographs a stained old wall (phone screen not readable).",
        "insert": true,
        "cut": "hard"
      },
      {
        "who": "Oanh",
        "say": "Oanh tính số thùng với phối màu ba đê miễn phí.",
        "frame": "medium close-up",
        "where": "shop",
        "action": "Chị Oanh fans open a colour fan deck toward the lens and smiles; Chú Tư, slightly out of focus behind her, gives a thumbs-up.",
        "insert": false,
        "cut": "hard"
      }
    ],
    "overlays": [
      {
        "at": 0,
        "text": "GỬI ẢNH TƯỜNG QUA ZALO\nTÍNH SỐ THÙNG + PHỐI MÀU 3D"
      }
    ]
  }
];

// Mỗi clip: tờ storyboard, clip Flow đã tạo, cách sửa lúc dựng, nhận xét của bot.
const META: Record<string, { sheet: string; video: string; verdict: 'ok' | 'fix'; note: string; fixes: object }> = {
  C1: { sheet: 'C1.png', video: 'scene-01.mp4', verdict: 'fix', fixes: { endAfter: 'hẳn', cover: { from: 0, to: 0.79, takeFrom: 3.2, zoom: 1.2 }, crops: [] },
    note: 'Khung 0-0,79 s Flow vẽ lại tờ storyboard: che bằng khung giây 3,2 phóng 120% (tiếng giữ nguyên). Lời 57 âm tiết nhưng Flow hết giờ sau "hẳn": dừng ở đó, bỏ "được lăn lớp đầu tiên". 8 cú cắt thật bám kế hoạch.' },
  C2: { sheet: 'C2.png', video: 'scene-02.mp4', verdict: 'ok', fixes: { endAfter: null, cover: null, crops: [] },
    note: 'Lời đủ 57 âm tiết, cú cắt khớp kế hoạch, không lỗi hình. Không cần sửa.' },
  C3: { sheet: 'C3.png', video: 'scene-05.mp4', verdict: 'fix', fixes: { endAfter: null, cover: null, crops: [{ from: 1.79, to: 3.29, keep: 0.76 }, { from: 4.62, to: 7.1, keep: 0.88 }] },
    note: 'Flow vẽ ô chữ kiểu storyboard ở đáy khung 1,79-3,29 s và 4,62-7,1 s: phóng phần trên (keep 0,76 và 0,88) cho ô ra ngoài.' },
  C4: { sheet: 'C4.png', video: 'scene-06.mp4', verdict: 'ok', fixes: { endAfter: null, cover: null, crops: [] },
    note: 'Clip kêu gọi 7 s, đủ lời, không lỗi hình. Không cần sửa.' },
};

const CAST = [
  {
    key: 'Oanh', name: 'Chị Oanh', castId: 'ch_962c9dfa114d', flowAsset: 'asset:Chị Oanh',
    image: path.join(ROOT, 'data/cast/ch_962c9dfa114d-mx8lo88u.png'),
    look: 'Vietnamese woman about 30, long dark-brown layered hair worn loose, warm smile',
    outfit: 'navy-blue short-sleeve polo shirt with a small logo on the left chest, dark trousers, white sneakers',
    voice: 'a young Southern Vietnamese (Saigon) businesswoman, confident and professional yet warm and charming, sweet smiling voice, very clear diction, speaking briskly and continuously with no pauses',
  },
  {
    key: 'Tu', name: 'Chú Tư', castId: 'ch_55d9b45e8990', flowAsset: 'asset:Chú Tư',
    image: path.join(ROOT, 'data/cast/ch_55d9b45e8990-mx8lqk68.png'),
    look: 'Vietnamese house painter about 48, tanned, thin moustache',
    outfit: 'yellow hard hat, faded grey short-sleeve work shirt and dark work trousers lightly splattered with white paint',
    voice: 'a Southern Vietnamese working man, relaxed, slightly husky, quick and casual, a bit stubborn',
  },
];

const LOCATIONS = [
  { id: 'room_old', name: 'OLD ROOM', description: LOC.room_old },
  { id: 'room_new', name: 'NEW ROOM', description: LOC.room_new },
  { id: 'shop', name: 'SHOP', description: LOC.shop },
];

const brief = {
  title: TITLE, brand: 'son-toan-cau',
  topic: 'Sơn lại nhà đón Tết đừng sơn đè lên tường cũ: 5 điều dặn thợ',
  pillar: 'Bệnh của tường', length: '3x15+7', castIds: ['ch_962c9dfa114d', 'ch_55d9b45e8990'],
  modelVideo: { id: null, title: 'Tiến Nga: Giai đoạn sơn bả không dặn kỹ thợ 5 điều này', url: '', file: 'output/fb-showroomtiennga2/20261127_1156966590592879.mp4' },
  notes: 'Việc mẫu: tập 01 làm tay ngày 04/12/2026. Học cấu trúc (hook chặn sai lầm, 5 luật, cảnh minh hoạ, kêu gọi), không chép lời.',
  templateJobId: null,
};

function copy(from: string, to: string): boolean {
  if (!fs.existsSync(from)) { console.warn('Thiếu file, bỏ qua:', from); return false; }
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(from, to);
  return true;
}

const doc = storyboardDocSchema.parse({ style: '', locations: LOCATIONS, cast: CAST, clips: CLIPS });
const db = openDb(); // openDb đã áp migration còn thiếu (kể cả 046_storyboard.sql)
const now = new Date().toISOString();
const dir = path.join(ROOT, 'data/storyboard', JOB);
const finalFile = path.join(dir, 'final.mp4');
const hasFinal = copy(path.join(EP, 'son-toan-cau-01-v4-chua-phu-de.mp4'), finalFile);

db.transaction(() => {
  db.prepare('DELETE FROM storyboard_jobs WHERE id=?').run(JOB); // clips xoá theo ON DELETE CASCADE
  db.prepare(
    `INSERT INTO storyboard_jobs (id, title, brief_json, step, doc_json, is_template, script_approved_at, storyboard_approved_at, final_file, captions_text, created_at, updated_at)
     VALUES (?,?,?,?,?,1,?,?,?, '', ?, ?)`,
  ).run(JOB, TITLE, JSON.stringify(brief), 'done', JSON.stringify(doc), now, now, hasFinal ? finalFile : null, now, now);
  for (const c of doc.clips) {
    const m = META[c.id];
    const sheet = path.join(dir, 'sheets', c.id + '.png');
    const hasSheet = copy(path.join(EP, 'storyboard', m.sheet), sheet);
    const video = path.join(FLOW, m.video);
    db.prepare(
      `INSERT INTO storyboard_clips (job_id, clip_id, sheet_status, sheet_file, approved_at, gen_status, video_file, credits, verdict, bot_note, fixes_json, updated_at)
       VALUES (?,?,?,?,?, 'done', ?, ?, ?, ?, ?, ?)`,
    ).run(JOB, c.id, hasSheet ? 'done' : 'none', hasSheet ? sheet : null, now, fs.existsSync(video) ? video : null, omniCredits(c.duration), m.verdict, m.note, JSON.stringify(m.fixes), now);
  }
})();

const kn = path.join(ROOT, 'data/storyboard/kinh-nghiem.md');
if (!fs.existsSync(kn)) copy(path.join(ROOT, 'apps/server/src/storyboard/skill/kinh-nghiem.md'), kn);
db.close();
console.log('Đã nạp việc mẫu', JOB, '·', doc.clips.length, 'clip ·', dir);
