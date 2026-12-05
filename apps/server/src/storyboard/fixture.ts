// Dữ liệu thử: clip C1 tập 01 Sơn Toàn Cầu (storyboard.json) đổi sang StoryboardDoc.
export const C1_DOC = {
  "style": "",
  "locations": [
    {
      "id": "room_old",
      "name": "OLD ROOM",
      "description": "a half-renovated old Saigon townhouse living room: worn off-white walls with yellow water stains, bubbling and peeling paint patches, black mildew along the bottom of the wall, a folding aluminium ladder, plain paint buckets, rollers and a tray on a dusty tiled floor, warm late-afternoon sunlight through a side window"
    }
  ],
  "cast": [
    {
      "key": "Oanh",
      "name": "Chị Oanh",
      "castId": null,
      "flowAsset": "asset:Chị Oanh",
      "image": "/tmp/oanh.png",
      "look": "Vietnamese woman about 30, long dark-brown layered hair, warm smile.",
      "outfit": "a navy-blue short-sleeve polo shirt with a small logo on the left chest, dark trousers, white sneakers, long hair loose",
      "voice": "a young Southern Vietnamese (Saigon) businesswoman, confident and professional yet warm and charming, sweet smiling voice, very clear diction, speaking briskly and continuously with no pauses"
    },
    {
      "key": "Tu",
      "name": "Chú Tư",
      "castId": null,
      "flowAsset": "asset:Chú Tư",
      "image": "/tmp/tu.png",
      "look": "Vietnamese house painter about 48, tanned, thin moustache.",
      "outfit": "a yellow hard hat, a faded grey short-sleeve work shirt and dark work trousers lightly splattered with white paint",
      "voice": "a Southern Vietnamese working man, relaxed, slightly husky, quick and casual, a bit stubborn"
    }
  ],
  "clips": [
    {
      "id": "C1",
      "duration": 15,
      "title": "Mở đầu",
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
          "say": "Sơn đón Tết mà lăn đè lên tường cũ phồng rộp",
          "frame": "medium two-shot",
          "where": "room_old",
          "action": "Chị Oanh, still holding the roller handle, points at the blistered wall and talks fast to him; Chú Tư beside her.",
          "insert": false,
          "cut": "hard"
        },
        {
          "who": "Oanh",
          "say": "là ra Giêng bong cả mảng!",
          "frame": "close-up",
          "where": "room_old",
          "action": "a big sheet of fresh white paint lifts off the old wall and peels away in one large flake, falling to the floor.",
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
          "say": "Lớp sơn cũ phồng rộp phải cạo sạch,",
          "frame": "extreme close-up",
          "where": "room_old",
          "action": "a steel scraper slides under a paint blister and one big flake peels off in a single piece, bare wall underneath.",
          "insert": true,
          "cut": "hard"
        },
        {
          "who": "Oanh",
          "say": "rêu mốc chân tường chà rửa thật kỹ,",
          "frame": "close-up",
          "where": "room_old",
          "action": "a stiff brush scrubs black mildew off the bottom of the wall, dirty foam running down.",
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
      "overlays": []
    }
  ]
} as const;
