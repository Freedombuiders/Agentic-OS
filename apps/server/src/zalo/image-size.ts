// Đọc chiều rộng/cao của ảnh từ phần đầu file (PNG, JPEG, GIF, WebP), không cần thư viện ngoài.
// zca-js gửi width/height này cho Zalo khi gửi ảnh; thiếu thì ảnh có thể hiện sai tỉ lệ trên máy khách.

export function imageSize(b: Buffer): { width: number; height: number } | null {
  try {
    // PNG: chữ ký 8 byte, rồi khối IHDR (rộng, cao 4 byte big-endian).
    if (b.length >= 24 && b.readUInt32BE(0) === 0x89504e47 && b.toString('ascii', 12, 16) === 'IHDR') {
      return ok(b.readUInt32BE(16), b.readUInt32BE(20));
    }
    // GIF: "GIF87a"/"GIF89a", rộng/cao 2 byte little-endian.
    if (b.length >= 10 && b.toString('ascii', 0, 3) === 'GIF') return ok(b.readUInt16LE(6), b.readUInt16LE(8));
    // WebP: "RIFF....WEBP" + VP8 / VP8L / VP8X.
    if (b.length >= 30 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') {
      const kind = b.toString('ascii', 12, 16);
      if (kind === 'VP8 ') return ok(b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff);
      if (kind === 'VP8L') {
        const bits = b.readUInt32LE(21);
        return ok((bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1);
      }
      if (kind === 'VP8X') return ok(1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3));
      return null;
    }
    // JPEG: duyệt các đoạn tới SOF0..SOF15 (trừ DHT C4, JPG C8, DAC CC).
    if (b.length >= 4 && b[0] === 0xff && b[1] === 0xd8) {
      let i = 2;
      while (i + 9 < b.length) {
        if (b[i] !== 0xff) { i++; continue }
        const marker = b[i + 1]!;
        if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) { i += 2; continue }
        const len = b.readUInt16BE(i + 2);
        if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
          return ok(b.readUInt16BE(i + 7), b.readUInt16BE(i + 5));
        }
        i += 2 + len;
      }
    }
  } catch {
    /* file hỏng: coi như không biết kích thước */
  }
  return null;
}

const ok = (width: number, height: number) => (width > 0 && height > 0 && width < 100_000 && height < 100_000 ? { width, height } : null);
