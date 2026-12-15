#!/usr/bin/env python3
"""Kiểm một Daily note Hành Trình Chiến Binh sau khi AI ghi.

Dùng:  python3 kiem-note.py "<đường dẫn Daily note hoặc note tuần>"
In OK nếu mọi khối đọc được; ngược lại in từng lỗi và thoát mã 1.

Kiểm: frontmatter đọc được · mỗi khối chỉ có một bản · YAML trong khối hợp lệ ·
giá trị enum đúng · tối đa 3 việc chính (tính cả MIT) · điểm cơ hội 1–5.
"""
import re
import sys

import yaml

ENUM = {
    ("ngay-ke-hoach", "viec", "trang_thai"): {"chua", "dang", "xong", "hoan", "huy"},
    ("ngay-ke-hoach", "viec", "loai"): {"chinh", "phu"},
    ("ngay-review", "quyet_dinh", "loi_ra"): {"tu-lam", "giao", "xay-he-thong", "chat-loc", "de-cho", "luu-tru"},
    ("ngay-lich", "su_kien", "trang_thai"): {"chua-dien-ra", "hoan-thanh", "doi-lich", "huy", "khong-dien-ra"},
    ("ngay-suc-khoe", "bua", "bua"): {"sang", "trua", "toi", "phu"},
    ("ngay-suc-khoe", "do_uong", "loai"): {"ca-phe", "tra", "co-ga", "bia-ruou", "nuoc", "khac"},
}
FM_ENUM = {
    "mit_trang_thai": {"chua", "dang", "xong", "hoan", "huy"},
    "mit_nhan": {"dot-pha", "tang-truong", "van-hanh"},
    "trang_thai_ngay": {"da-khep"},
}
KHOI_YAML = ["ngay-ke-hoach", "ngay-review", "ngay-domino", "ngay-trieu-do", "ngay-lich",
             "ngay-suc-khoe", "ngay-thu", "ngay-lien-ket", "tong-ket-tuan"]


def main(duong: str) -> int:
    nd = open(duong, encoding="utf-8").read()
    loi = []

    m = re.match(r"^---\n([\s\S]*?)\n---\n", nd)
    fm = {}
    if not m:
        loi.append("Không có frontmatter.")
    else:
        try:
            fm = yaml.safe_load(m.group(1)) or {}
        except yaml.YAMLError as e:
            loi.append(f"Frontmatter hỏng: {e}")
    for k, hop in FM_ENUM.items():
        if k in fm and fm[k] not in hop:
            loi.append(f"frontmatter {k}: '{fm[k]}' không hợp lệ ({' · '.join(sorted(hop))})")

    for ten in KHOI_YAML:
        mo = re.findall(r"^[ \t]*```+[ \t]*" + re.escape(ten) + r"[ \t]*$", nd, flags=re.M)
        if len(mo) > 1:
            loi.append(f"Có {len(mo)} khối {ten} — chỉ được một.")
        k = re.search(r"^[ \t]*```+[ \t]*" + re.escape(ten) + r"[ \t]*\n([\s\S]*?)^[ \t]*```+[ \t]*$", nd, flags=re.M)
        if not k or not k.group(1).strip():
            continue
        try:
            d = yaml.safe_load(k.group(1))
        except yaml.YAMLError as e:
            loi.append(f"Khối {ten}: YAML hỏng — {e}")
            continue
        if not isinstance(d, dict):
            loi.append(f"Khối {ten}: phải là bảng khoá: giá trị.")
            continue
        for (khoi, ds, truong), hop in ENUM.items():
            if khoi != ten:
                continue
            for i, pt in enumerate(d.get(ds) or []):
                if isinstance(pt, dict) and truong in pt and pt[truong] not in hop:
                    loi.append(f"{ten}.{ds}[{i}].{truong}: '{pt[truong]}' không hợp lệ")
        if ten == "ngay-ke-hoach":
            chinh = sum(1 for v in d.get("viec") or [] if (v or {}).get("loai", "chinh") == "chinh")
            if chinh + (1 if fm.get("mit") else 0) > 3:
                loi.append(f"Kế hoạch có {chinh} việc chính + MIT > 3 (DR4).")
        if ten == "ngay-trieu-do":
            for i, c in enumerate(d.get("co_hoi") or []):
                c = c if isinstance(c, dict) else {}
                thieu = [t for t in ("ten", "van_de") if not c.get(t)]
                if thieu:
                    loi.append(f"Cơ hội [{i}] thiếu: {', '.join(thieu)} (ACR-012).")
                for t in ("dau", "kha_nang", "khop"):
                    if t in c and not (isinstance(c[t], int) and not isinstance(c[t], bool) and 1 <= c[t] <= 5):
                        loi.append(f"Cơ hội [{i}].{t}: '{c[t]}' phải là số 1–5 — chưa chấm thì bỏ khoá, không ghi 0.")
        if ten == "ngay-suc-khoe":
            loai = [b.get("bua") for b in d.get("bua") or [] if isinstance(b, dict)]
            trung = {x for x in loai if loai.count(x) > 1}
            if trung:
                loi.append(f"Sức khoẻ: bữa bị trùng {', '.join(trung)} — mỗi bữa một phần tử.")

    if loi:
        print("LỖI:")
        for x in loi:
            print(" -", x)
        return 1
    print("OK")
    return 0


if __name__ == "__main__":
    if len(sys.argv) != 2:
        print(__doc__)
        sys.exit(2)
    sys.exit(main(sys.argv[1]))
