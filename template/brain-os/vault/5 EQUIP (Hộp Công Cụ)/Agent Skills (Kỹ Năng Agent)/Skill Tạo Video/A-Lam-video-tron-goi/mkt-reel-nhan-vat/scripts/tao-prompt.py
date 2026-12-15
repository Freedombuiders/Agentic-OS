"""Tạo 9 tệp prompt sửa miệng / mắt (khung chung + một dòng thay đổi) cho nhân vật của bạn.

Chạy:  python3 tao-prompt.py "<PERSONA>" <thư mục prompt> [--anh-that]
       --anh-that: người dẫn là ẢNH THẬT (ảnh chụp tách nền), không phải hoạt hình — prompt giữ ảnh chụp, da, tóc, ánh sáng
       vd  python3 tao-prompt.py "a calm, composed businessman" prompts
Ra: <thư mục prompt>/mieng-dong.md … mieng-luoi.md · mat-nham.md — dùng với ve-hang-loat.sh.
"""
import sys
from pathlib import Path

KHUNG = """Edit Image 1 with your image generation tool. Do not write code, do not read or create files, do not copy the image anywhere — just generate the edited image and stop.

Image 1 is a flat 2D cartoon character on a pure white background. Produce the SAME image, square 1024x1024, with IDENTICAL framing, size, position, pose, hands, clothes, colours, outline thickness and drawing style. Do not move, zoom, crop or re-centre anything. Keep the head, hair, face shape, jaw, chin, nose, ears and skin shading exactly the same, and keep the character's current EMOTION exactly as it is (same eyebrows, same cheeks).

{CHANGE}

The character is {PERSONA} — restrained and natural, never cartoonishly exaggerated; keep the mouth a normal relaxed width.

Pure white background, no text, no shadow on the background.
"""

GIU_MAT = " Keep the eyes exactly as they are."
DOI = {
    "mieng-dong": "Change ONLY the mouth: CLOSED — lips gently together, no teeth visible, no gap between the lips, shaped to match the current emotion." + GIU_MAT,
    "mieng-he": "Change ONLY the mouth: lips just slightly parted while speaking — a very small, narrow opening, only a thin sliver of the top teeth visible, shaped to match the current emotion." + GIU_MAT,
    "mieng-mo": "Change ONLY the mouth: moderately open while speaking a vowel calmly — a modest oval opening, the top teeth visible, a little dark space below, NO tongue visible, jaw only slightly lowered." + GIU_MAT,
    "mieng-tron": "Change ONLY the mouth: lips softly rounded for an 'o' sound — a small, gentle rounded opening, lips relaxed and only slightly forward, NOT puckered or kissy." + GIU_MAT,
    "mieng-rang": "Change ONLY the mouth: saying 'ee' — lips slightly apart in a gentle smile, upper and lower teeth together and visible, no dark gap, no tongue." + GIU_MAT,
    "mieng-chu": "Change ONLY the mouth: saying 'oo' — lips gently pushed forward into a small round opening, smaller than an 'o', no teeth visible." + GIU_MAT,
    "mieng-rang-moi": "Change ONLY the mouth: saying 'f' or 'v' — upper front teeth resting lightly on the lower lip, mouth only slightly open." + GIU_MAT,
    "mieng-luoi": "Change ONLY the mouth: saying 'l' or 'n' — mouth slightly open, upper teeth visible and the tip of the tongue just touching behind the upper teeth, small and subtle." + GIU_MAT,
    "mat-nham": "Change ONLY the eyes: BOTH eyes CLOSED in a natural blink — upper eyelids fully down, shown as soft curved lash lines in the outline colour; eyebrows unchanged. Keep the mouth exactly as it is.",
}

ANH_THAT = [
    ("Image 1 is a flat 2D cartoon character on a pure white background.",
     "Image 1 is a photorealistic photo of a woman (a cut-out on a pure white background). The result must stay a real photograph — same camera, same lighting, same skin texture, same hair strands; never illustrated, never smoothed or beautified."),
    ("colours, outline thickness and drawing style", "colours, lighting and photographic look"),
    ("never cartoonishly exaggerated", "never exaggerated"),
    ("shown as soft curved lash lines in the outline colour", "natural closed eyelids with real lashes"),
]

if __name__ == "__main__":
    that = "--anh-that" in sys.argv
    args = [a for a in sys.argv[1:] if a != "--anh-that"]
    persona, ra = args[0], Path(args[1]).expanduser()
    if that:
        for cu, moi in ANH_THAT:
            KHUNG = KHUNG.replace(cu, moi)
            DOI = {k: v.replace(cu, moi) for k, v in DOI.items()}
    ra.mkdir(parents=True, exist_ok=True)
    for ten, dong in DOI.items():
        (ra / f"{ten}.md").write_text(KHUNG.format(CHANGE=dong, PERSONA=persona))
        print("ghi", ra / f"{ten}.md")
