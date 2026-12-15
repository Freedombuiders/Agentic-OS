// Dán vào javascript_tool trên trang project Google Flow (flow.google.com/u/<n>/project/<id>).
// Bấm như tay: chuột phải thẻ video → Tải xuống → 720p (Kích thước gốc). File về ~/Downloads, tên do Flow đặt.
// CHI = null → tải hết; CHI = [5, 9] → chỉ các thẻ đó (số thứ tự từ 0, theo FLOW_DS bên dưới).
const CHI = null;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const timChu = t => [...document.querySelectorAll('button,[role=menuitem],div,span')]
  .filter(e => e.offsetParent && e.textContent.trim().startsWith(t))
  .sort((a, b) => a.textContent.length - b.textContent.length)[0];
const the = [...document.querySelectorAll('img[alt="Hình thu nhỏ của video đã tạo"]')];
window.FLOW_DS = the.map(e => { let p = e; for (let k = 0; k < 5; k++) { p = p.parentElement; if (p.innerText.trim()) break; } return p.innerText.replace(/play_circle\s*/g, '').trim(); });
window.FLOW_KQ = [];
(async () => {
  for (let i = 0; i < the.length; i++) {
    if (CHI && !CHI.includes(i)) continue;
    const e = the[i]; e.scrollIntoView({ inline: 'center' }); await sleep(300);
    const r = e.getBoundingClientRect();
    e.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.x + 20, clientY: r.y + 20, button: 2 }));
    await sleep(800);
    const tx = timChu('Tải xuống');
    if (tx) { (tx.closest('button,[role=menuitem]') || tx).click(); tx.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true })); }
    await sleep(800);
    const p = timChu('720p'); if (p) (p.closest('button,[role=menuitem]') || p).click();
    window.FLOW_KQ.push(i + ':' + (tx && p ? 'ok' : 'LOI') + ':' + FLOW_DS[i]);
    await sleep(3000);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  }
  window.FLOW_XONG = true;
})();
`Đang tải ${CHI ? CHI.length : the.length} video — đọc window.FLOW_KQ / FLOW_XONG sau ~${(CHI ? CHI.length : the.length) * 5} giây`;
