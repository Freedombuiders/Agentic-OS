// Lấy 3 bài mới nhất của một Page đã nối trong AI Studio (để có postId dạng pageId_postId sau khi đăng reel).
//   cd ~/Github/freedom_os && npx tsx ~/.claude/skills/reel-visual-codes/scripts/lay-bai-moi.mts <pageId>
// Chỉ đọc Graph API, không đăng gì.
import os from 'node:os';
import path from 'node:path';

const root = process.env.FREEDOM_OS ?? path.join(os.homedir(), 'Github/freedom_os');
const { initDatabase, getFbCommentPage } = await import(path.join(root, 'src/db.js'));
const { graphAsPage } = await import(path.join(root, 'src/fbstudio/composio.js'));
const { targetFor } = await import(path.join(root, 'src/fbstudio/comments/common.js'));
initDatabase();
const pageId = process.argv[2] ?? '';
const page = getFbCommentPage(pageId);
if (!page) throw new Error(`Page ${pageId} chưa nối trong AI Studio (fb comments)`);
const r = await graphAsPage(page.id, { method: 'GET', path: `/${page.id}/posts`, query: { limit: 3, fields: 'id,created_time,message,permalink_url' } }, targetFor(page));
console.log(JSON.stringify(r.data, null, 1).slice(0, 2500));
