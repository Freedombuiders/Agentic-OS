// web-safety.js — logic phòng thủ injection cho web tools, TÁCH KHỎI Obsidian để unit-test bằng node.
// Spec/test: verify.js (chạy `node verify.js`). KHÔNG thêm dependency vào file này.

// Trung hoà nội dung web KHÔNG tin cậy: phá MỌI cặp "$$" (chèn zero-width) → regex harness ($$<TOKEN>)
// không bao giờ match. Kể cả model nhại lại nội dung này, token cũng trơ, không thực thi được.
function neutralizeUntrusted(text) {
    return String(text == null ? "" : text).replace(/\$\$/g, "$​$");
}

// SSRF guard: trả về CHUỖI lý do nếu URL bị chặn, null nếu an toàn để fetch.
// Chặn: protocol khác http/https, localhost, IP loopback/private/link-local (gồm cloud-metadata 169.254).
function ssrfBlocked(url) {
    let u;
    try { u = new URL(String(url || "").trim()); } catch (e) { return "URL không hợp lệ"; }
    if (!/^https?:$/.test(u.protocol)) return "chỉ cho phép http/https";
    const h = u.hostname.toLowerCase().replace(/^\[|\]$/g, "");  // bỏ [] của IPv6
    if (h === "localhost" || h.endsWith(".local") || h.endsWith(".internal") || h.endsWith(".localhost")) return "chặn host nội bộ";
    if (/^127\./.test(h) || h === "0.0.0.0") return "chặn loopback";
    if (/^10\./.test(h) || /^192\.168\./.test(h) || /^172\.(1[6-9]|2\d|3[01])\./.test(h)) return "chặn IP private";
    if (/^169\.254\./.test(h)) return "chặn link-local/metadata";
    if (h === "::1" || h.startsWith("fc") || h.startsWith("fd") || h.startsWith("fe80")) return "chặn IPv6 nội bộ";
    return null;
}

module.exports = { neutralizeUntrusted, ssrfBlocked };
