// Dữ liệu demo cho Mission Control: CRM (công ty, khách, cơ hội, hợp đồng, đợt thu), sổ thu chi,
// lượt chạy bot và tác vụ agent. Mọi dòng đều đánh dấu để `clearDemo` gỡ sạch:
//   - bảng crm_* : external_id bắt đầu bằng "DEMO-"
//   - kt_transactions: dedupe_key bắt đầu bằng "DEMO-"
//   - agent_tasks: id bắt đầu bằng "demo-"
//   - bot_runs: id ghi lại trong settings 'demo.seed'
//   - kt_settings: chỉ tạo khi chưa có, ghi lại để gỡ
import type { AiosDb } from '../db.js';
import { settingsOf, settingRow } from '../pg/settings.js';
import { corePgOf } from '../pg/core.js';
import { listBots } from '../bots/store.js';
import { seqEach } from '../lib/seq.js';

type Db = AiosDb;

const p2 = (n: number) => String(n).padStart(2, '0');
const day = (d: Date) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
const stamp = (d: Date) => `${day(d)} ${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}`;
const ago = (n: number, h = 10, m = 0) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  d.setHours(h, m, 0, 0);
  return d;
};

/** PRNG cố định để mỗi lần seed ra cùng một bộ số. */
function rng(seed: number) {
  let s = seed >>> 0;
  const next = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int: (a: number, b: number) => a + Math.floor(next() * (b - a + 1)),
    pick: <T>(xs: readonly T[]): T => xs[Math.floor(next() * xs.length)]!,
    /** Làm tròn tiền về bội số 1 triệu. */
    money: (a: number, b: number) => Math.round((a + next() * (b - a)) / 1e6) * 1e6,
  };
}

const COMPANIES = [
  ['Công ty TNHH Nội thất Mộc Phát', 'Nội thất'],
  ['Spa Hương Sen', 'Làm đẹp'],
  ['Học viện Tiếng Anh Sunrise', 'Giáo dục'],
  ['Nha khoa Kim Dental', 'Y tế'],
  ['BĐS Thịnh Vượng Land', 'Bất động sản'],
  ['Mỹ phẩm Hana Beauty', 'Mỹ phẩm'],
  ['Thời trang Lụa Việt', 'Thời trang'],
  ['Cà phê Rang Xay Đất Đỏ', 'F&B'],
  ['Logistics Nhanh Express', 'Vận tải'],
  ['Phòng khám Đông y Tâm An', 'Y tế'],
  ['Gym & Yoga FitZone', 'Thể thao'],
  ['Du lịch Biển Xanh Travel', 'Du lịch'],
  ['Kế toán Minh Bạch', 'Dịch vụ'],
  ['Điện máy Gia Hưng', 'Bán lẻ'],
  ['Trung tâm Kỹ năng Kids Up', 'Giáo dục'],
  ['Xây dựng An Khang', 'Xây dựng'],
  ['Thực phẩm Sạch Nông Trại Xanh', 'F&B'],
  ['Agency Quảng cáo Bứt Phá', 'Marketing'],
  ['Phần mềm Sao Mai Tech', 'Công nghệ'],
  ['Khách sạn Hoàng Gia Đà Nẵng', 'Du lịch'],
] as const;

const FIRST = ['Anh', 'Bảo', 'Châu', 'Dũng', 'Giang', 'Hà', 'Hải', 'Hiếu', 'Hoa', 'Huy', 'Khánh', 'Lan', 'Linh', 'Long', 'Mai', 'Minh', 'Nam', 'Ngọc', 'Phúc', 'Phương', 'Quân', 'Quỳnh', 'Sơn', 'Tâm', 'Thảo', 'Thắng', 'Trang', 'Trung', 'Tuấn', 'Vy'];
const LAST = ['Nguyễn', 'Trần', 'Lê', 'Phạm', 'Hoàng', 'Vũ', 'Đặng', 'Bùi', 'Đỗ', 'Ngô'];
const MID = ['Văn', 'Thị', 'Minh', 'Đức', 'Thu', 'Hoàng', 'Ngọc', 'Quốc'];
const POSITIONS = ['Giám đốc', 'Chủ doanh nghiệp', 'Trưởng phòng Marketing', 'Trưởng phòng Kinh doanh', 'Quản lý vận hành'];
const SOURCES = ['Facebook', 'Zalo', 'TikTok', 'Website', 'Giới thiệu', 'Sự kiện', 'Quảng cáo'];
const PRODUCTS = [
  { name: 'Founder Agentic OS — Gói triển khai', min: 60e6, max: 180e6 },
  { name: 'Agent CSKH Zalo (12 tháng)', min: 36e6, max: 96e6 },
  { name: 'Video Studio AI — Gói nội dung', min: 25e6, max: 80e6 },
  { name: 'Coaching 10X Founder', min: 40e6, max: 120e6 },
  { name: 'Đào tạo AI cho đội ngũ', min: 50e6, max: 150e6 },
] as const;
const HUMANS = ['Hoàng', 'Linh Sales', 'Quân Sales'];

const KEY = 'demo.seed';

interface SeedLog {
  botRunIds: number[];
  createdKtSettings: boolean;
  at: string;
}

export async function isSeeded(db: Db): Promise<boolean> {
  return !!await db.prepare("SELECT 1 FROM crm_deals WHERE external_id LIKE 'DEMO-%' LIMIT 1").get();
}

export async function clearDemo(db: Db): Promise<{ removed: Record<string, number> }> {
  const removed: Record<string, number> = {};
  const log = readLog(db);
  // bot_runs ở Postgres: xoá trước, ngoài transaction SQLite.
  if (log?.botRunIds.length) {
    const pg = await corePgOf(db);
    const r = await pg.deleteFrom('bot_runs').where('id', 'in', log.botRunIds).executeTakeFirst();
    removed.bot_runs = Number(r.numDeletedRows);
  }
  await db.transaction(async () => {
        const run = async (label: string, sql: string, ...a: unknown[]) => {
          removed[label] = (await db.prepare(sql).run(...a)).changes;
        };
        await run('kt_transactions', "DELETE FROM kt_transactions WHERE dedupe_key LIKE 'DEMO-%'");
        await run('crm_tasks', "DELETE FROM crm_tasks WHERE notes = '[demo]'");
        await run('crm_activities', "DELETE FROM crm_activities WHERE external_id LIKE 'DEMO-%'");
        await run('crm_contracts', "DELETE FROM crm_contracts WHERE external_id LIKE 'DEMO-%'"); // đợt thu xoá theo (CASCADE)
        await run('crm_deals', "DELETE FROM crm_deals WHERE external_id LIKE 'DEMO-%'");
        await run('crm_contacts', "DELETE FROM crm_contacts WHERE external_id LIKE 'DEMO-%'");
        await run('crm_companies', "DELETE FROM crm_companies WHERE external_id LIKE 'DEMO-%'");
        await run('agent_tasks', "DELETE FROM agent_tasks WHERE id LIKE 'demo-%'");
        if (log?.createdKtSettings) await run('kt_settings', 'DELETE FROM kt_settings WHERE id = 1');
        void settingsOf(db).set(KEY, null);
      })();
  return { removed };
}

function readLog(db: Db): SeedLog | null {
  const r = settingRow(db, KEY);
  try {
    return r ? (JSON.parse(r.value) as SeedLog) : null;
  } catch {
    return null;
  }
}

export async function seedDemo(db: Db): Promise<Record<string, number>> {
  if (await isSeeded(db)) await clearDemo(db);
  const r = rng(20261203);
  const counts: Record<string, number> = {};
  const inc = (k: string, n = 1) => (counts[k] = (counts[k] ?? 0) + n);

  const bots = listBots(db);
  const runs: { bot_id: string; at: string; day: string; ok: number; error: string | null; chars: number }[] = [];
  // Bot bán hàng/chăm sóc đứng tên một phần cơ hội để đo doanh số do agent mang về.
  const salesBots = bots.filter((b) => /cskh|ban-hang|cham-soc|ceo|sale/i.test(b.name)).map((b) => b.name);
  const owners = [...HUMANS, ...(salesBots.length ? salesBots : ['Agent CSKH'])];
  const agentOwners = owners.filter((o) => !HUMANS.includes(o));

  const log: SeedLog = { botRunIds: [], createdKtSettings: false, at: new Date().toISOString() };

  await db.transaction(async () => {
        // ---- công ty + người liên hệ ----
        const insCo = db.prepare(`INSERT INTO crm_companies (name, industry, size, phone, owner, external_id, created_at, updated_at)
      VALUES (?,?,?,?,?,?,?,?)`);
        const insCt = db.prepare(`INSERT INTO crm_contacts (name, phone, phone_norm, email, company_id, position, lifecycle, source, owner, external_id, created_at, updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`);
        const contacts: { id: number; companyId: number; coName: string; name: string; source: string }[] = [];
        (await seqEach(COMPANIES, async ([name, industry], i) => {
          const created = ago(r.int(20, 360)).toISOString();
          const co = await insCo.run(name, industry, r.pick(['1-10', '11-50', '51-200']), `028${r.int(1000000, 9999999)}`, r.pick(owners), `DEMO-CO-${i}`, created, created);
          inc('crm_companies');
          const n = r.int(1, 3);
          for (let j = 0; j < n; j++) {
            const nm = `${r.pick(LAST)} ${r.pick(MID)} ${r.pick(FIRST)}`;
            const phone = `09${r.int(10000000, 99999999)}`;
            const source = r.pick(SOURCES);
            // Khách mới rải đều 30 ngày gần đây để chỉ số "khách mới" có số.
            const cAt = (j === 0 ? ago(r.int(25, 360)) : ago(r.int(0, 45), r.int(8, 20))).toISOString();
            const ct = await insCt.run(nm, phone, phone, `${nm.split(' ').pop()!.toLowerCase()}${r.int(10, 99)}@gmail.com`.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd'),
                      co.lastInsertRowid, r.pick(POSITIONS), 'tiem-nang', source, r.pick(owners), `DEMO-CT-${i}-${j}`, cAt, cAt);
            contacts.push({ id: Number(ct.lastInsertRowid), companyId: Number(co.lastInsertRowid), coName: name, name: nm, source });
            inc('crm_contacts');
          }
        }));
        // Lead lẻ (chưa có công ty) — nhiều khách mới trong 7 ngày.
        for (let i = 0; i < 18; i++) {
          const nm = `${r.pick(LAST)} ${r.pick(MID)} ${r.pick(FIRST)}`;
          const phone = `03${r.int(10000000, 99999999)}`;
          const cAt = ago(r.int(0, 20), r.int(8, 21), r.int(0, 59)).toISOString();
          const ct = await insCt.run(nm, phone, phone, '', null, '', 'lead', r.pick(SOURCES), r.pick(owners), `DEMO-LEAD-${i}`, cAt, cAt);
          contacts.push({ id: Number(ct.lastInsertRowid), companyId: 0, coName: '', name: nm, source: 'Zalo' });
          inc('crm_contacts');
        }

        // ---- cơ hội bán ----
        const insDeal = db.prepare(`INSERT INTO crm_deals (title, contact_id, company_id, stage, value_vnd, expected_close, product, source, owner, lost_reason, closed_at, position, external_id, created_at, updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
        const insK = db.prepare(`INSERT INTO crm_contracts (code, title, contact_id, company_id, deal_id, seller, signed_at, start_at, end_at, value_vnd, status, external_id, created_at, updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
        const insPay = db.prepare('INSERT INTO crm_payments (contract_id, label, due_date, amount_vnd, paid_at, paid_vnd) VALUES (?,?,?,?,?,?)');
        const insTx = db.prepare(`INSERT INTO kt_transactions (date, direction, amount_vnd, category, counterparty, description, source, crm_payment_id, dedupe_key)
      VALUES (?,?,?,?,?,?,'tay',?,?)`);
        const insAct = db.prepare('INSERT INTO crm_activities (type, body, at, by, contact_id, company_id, deal_id, external_id) VALUES (?,?,?,?,?,?,?,?)');
        const withCo = contacts.filter((c) => c.companyId);

        const deal = async (i: number, stage: string, ageDays: number, closedAgo: number | null, owner: string, mult = 1) => {
          const c = r.pick(withCo);
          const p = r.pick(PRODUCTS);
          const value = Math.round((r.money(p.min, p.max) * mult) / 1e6) * 1e6;
          const created = ago(ageDays, r.int(8, 18)).toISOString();
          const closed = closedAgo == null ? null : ago(closedAgo, r.int(9, 18), r.int(0, 59));
          const expect = closedAgo == null ? day(ago(-r.int(5, 45))) : day(closed!);
          const res = await insDeal.run(`${p.name.split(' — ')[0]} · ${c.coName.split(' ').slice(-3).join(' ')}`,
                  c.id, c.companyId, stage, value, expect, p.name, c.source, owner,
                  stage === 'thua' ? r.pick(['Giá cao hơn ngân sách', 'Chọn đối thủ', 'Chưa đến thời điểm']) : '',
                  closed?.toISOString() ?? null, i, `DEMO-DL-${i}`, created, (closed ?? new Date()).toISOString());
          inc('crm_deals');
          const id = Number(res.lastInsertRowid);
          await insAct.run('he-thong', `Tạo cơ hội "${p.name}".`, created, owner, c.id, c.companyId, id, `DEMO-ACT-${i}-a`);
          if (stage !== 'moi') await insAct.run(r.pick(['goi', 'tin-nhan', 'gap-mat']), r.pick(['Đã gọi tư vấn, khách quan tâm gói triển khai.', 'Gửi demo Mission Control qua Zalo.', 'Hẹn họp online trình bày giải pháp.', 'Khách hỏi chi tiết lộ trình 30 ngày.']),
                  ago(Math.max(0, ageDays - r.int(1, 5)), r.int(9, 17)).toISOString(), owner, c.id, c.companyId, id, `DEMO-ACT-${i}-b`);
          inc('crm_activities', stage !== 'moi' ? 2 : 1);
          return { id, value, c, p, closed };
        };

        let i = 0;
        // Thắng: rải 12 tháng, giá trị tăng dần để biểu đồ doanh thu đi lên; dày hơn ở 30 ngày gần đây.
        const wonPlan: number[] = [];
        for (let m = 11; m >= 1; m--) for (let k = 0; k < 2 + Math.floor((11 - m) / 3); k++) wonPlan.push(m * 30 + r.int(-12, 12));
        wonPlan.push(32, 31, 27, 22, 18, 13, 9, 6, 4, 2, 1, 0);
        let kCode = 1;
        for (const closedAgo of wonPlan) {
          const owner = r.next() < 0.42 ? r.pick(agentOwners) : r.pick(HUMANS);
          const growth = 0.75 + (360 - Math.min(360, closedAgo)) / 360 * 0.9;
          const d = await deal(i++, 'thang', closedAgo + r.int(10, 40), closedAgo, owner, growth);
          const signed = d.closed!;
          const k = await insK.run(`HD-${signed.getFullYear()}-${String(kCode).padStart(4, '0')}`, d.p.name, d.c.id, d.c.companyId, d.id, 'Freedom Builders',
                  day(signed), day(signed), day(ago(closedAgo - 365)), d.value, closedAgo > 120 ? 'hoan-thanh' : 'dang-thuc-hien', `DEMO-K-${kCode}`, signed.toISOString(), signed.toISOString());
          kCode++;
          inc('crm_contracts');
          const kid = Number(k.lastInsertRowid);
          const first = Math.round((d.value * 0.5) / 1e6) * 1e6;
          const parts = [
            { label: 'Đặt cọc 50%', due: signed, amt: first },
            { label: 'Thanh toán còn lại', due: new Date(signed.getTime() + 30 * 864e5), amt: d.value - first },
          ];
          (await seqEach(parts, async (pt, j) => {
            const dueStr = day(pt.due);
            const past = pt.due.getTime() <= Date.now();
            // Phần lớn đã thu; vài đợt quá hạn chưa thu để có công nợ.
            const paid = j === 0 ? true : past && !(closedAgo < 60 && r.next() < 0.45);
            const paidAt = paid ? (j === 0 ? dueStr : day(new Date(Math.min(Date.now(), pt.due.getTime() + r.int(0, 6) * 864e5)))) : null;
            const pay = await insPay.run(kid, pt.label, dueStr, pt.amt, paidAt, paid ? pt.amt : null);
            inc('crm_payments');
            if (paidAt) {
              await insTx.run(paidAt, 'thu', pt.amt, 'doanh-thu', d.c.coName, `Thu ${pt.label.toLowerCase()} HĐ ${kid}`, Number(pay.lastInsertRowid), `DEMO-TX-P${pay.lastInsertRowid}`);
              inc('kt_transactions');
            }
          }));
        }
        // Đang mở: phễu đầy, nhiều tiền ở giai đoạn cuối.
        const openPlan: [string, number][] = [['moi', 9], ['da-lien-he', 8], ['tu-van', 7], ['bao-gia', 6], ['dam-phan', 5]];
        for (const [stage, n] of openPlan) for (let k = 0; k < n; k++) await deal(i++, stage, r.int(0, 40), null, r.next() < 0.45 ? r.pick(agentOwners) : r.pick(HUMANS), stage === 'dam-phan' ? 1.3 : 1);
        // Thua: vài cái, trong đó 2 cái gần đây.
        for (const closedAgo of [3, 11, 25, 48, 95, 160]) await deal(i++, 'thua', closedAgo + r.int(10, 30), closedAgo, r.pick(owners));

        // ---- việc cần làm ----
        const insTask = db.prepare("INSERT INTO crm_tasks (title, due_at, owner, notes, contact_id) VALUES (?,?,?, '[demo]', ?)");
        const taskPlan: [string, number][] = [['Gọi lại chốt báo giá', -2], ['Gửi hợp đồng bản ký', -1], ['Demo Mission Control cho khách', 0], ['Nhắc thanh toán đợt 2', 0], ['Follow-up sau hội thảo', 0], ['Gửi case study ngành Spa', 2], ['Họp kick-off triển khai', 3], ['Hẹn cà phê với đối tác giới thiệu', 5], ['Gửi đề xuất gói năm', 6]];
        for (const [title, d] of taskPlan) {
          await insTask.run(title, day(ago(-d)), r.pick(owners), r.pick(contacts).id);
          inc('crm_tasks');
        }

        // ---- chi phí 12 tháng + số dư đầu kỳ ----
        for (let m = 12; m >= 0; m--) {
          const base = ago(m * 30);
          const g = 1 + (12 - m) * 0.06;
          const costs: [string, number, string][] = [
            ['luong', Math.round((95e6 * g) / 1e6) * 1e6, 'Lương nhân sự'],
            ['quang-cao', r.money(22e6, 48e6), 'Facebook Ads'],
            ['cong-cu', r.money(7e6, 12e6), 'Claude, GenBot, Composio'],
            ['thue-van-phong', 15e6, 'Thuê văn phòng'],
            ['gia-von', r.money(10e6, 30e6), 'Đối tác triển khai'],
          ];
          (await seqEach(costs, async ([cat, amt, desc], j) => {
            const d = new Date(base);
            d.setDate(Math.min(28, 3 + j * 5));
            if (d.getTime() > Date.now()) return;
            await insTx.run(day(d), 'chi', amt, cat, desc, `${desc} tháng ${d.getMonth() + 1}`, null, `DEMO-TX-C${m}-${j}`);
            inc('kt_transactions');
          }));
        }
        if (!await db.prepare('SELECT 1 FROM kt_settings WHERE id = 1').get()) {
          await db.prepare('INSERT INTO kt_settings (id, json) VALUES (1, ?)').run(JSON.stringify({ entityName: 'Freedom Builders', openingCashVnd: 420e6, openingDate: day(ago(400)), safeCashVnd: 200e6 }));
          log.createdKtSettings = true;
        }

        // ---- lượt chạy bot 60 ngày (đủ để so kỳ 30 ngày với kỳ trước) ----
        const today = day(new Date());
        const ERR = ['GenBot timeout sau 120s', 'Hết hạn mức model', 'Zalo từ chối gửi tin'];
        bots.forEach((b, bi) => {
          // Mỗi bot một nhịp: bot CSKH chạy nhiều, bot video ít nhưng ra nhiều chữ.
          const heavy = /cskh|cham-soc|ban-hang/i.test(b.name);
          const video = /video|clone/i.test(b.name);
          const perDay = heavy ? [14, 26] : video ? [2, 6] : [4, 11];
          const okRate = 0.9 + ((bi * 37) % 9) / 100;
          for (let dAgo = 60; dAgo >= 0; dAgo--) {
            const date = ago(dAgo);
            const weekend = date.getDay() === 0 || date.getDay() === 6;
            let n = r.int(perDay[0]!, perDay[1]!);
            n = Math.round(n * (weekend ? 0.55 : 1) * (0.7 + (60 - dAgo) / 140));
            if (day(date) === today) n = Math.min(n, 5); // không ăn hết hạn mức hôm nay
            for (let k = 0; k < n; k++) {
              const at = ago(dAgo, r.int(7, 22), r.int(0, 59));
              if (at.getTime() > Date.now()) continue;
              const ok = r.next() < okRate;
              runs.push({ bot_id: b.id, at: stamp(at), day: day(at), ok: ok ? 1 : 0, error: ok ? null : r.pick(ERR), chars: ok ? (video ? r.int(1200, 3200) : r.int(180, 900)) : 0 });
            }
          }
        });
        counts.bot_runs = runs.length;

        // ---- tác vụ giao cho agent ----
        const insTaskA = db.prepare(`INSERT INTO agent_tasks (id, kind, subject_id, bot_id, genbot_bot_id, bot_name, thread, status, note, error, message, created_at, updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`);
        const KINDS: Record<string, string[]> = {
          video: ['studio-video', 'dream-clone'],
          care: ['care-reply', 'crm-followup', 'kt-reminder'],
          other: ['content-idea', 'research'],
        };
        (await seqEach(bots, async (b) => {
          const kinds = /video|clone/i.test(b.name) ? KINDS.video! : /cskh|cham-soc|ban-hang|ceo/i.test(b.name) ? KINDS.care! : KINDS.other!;
          const n = r.int(6, 16);
          for (let k = 0; k < n; k++) {
            const at = ago(r.int(0, 29), r.int(8, 21), r.int(0, 59));
            const x = r.next();
            const status = x < 0.72 ? 'done' : x < 0.84 ? 'needs_approval' : x < 0.94 ? 'sent' : 'error';
            await insTaskA.run(`demo-${b.id.slice(0, 8)}-${k}`, r.pick(kinds), `demo-${k}`, b.id, b.bot_id, b.name, status === 'error' ? null : `demo-thread-${k}`, status, '',
                        status === 'error' ? 'GenBot không phản hồi' : null, '[demo]', at.toISOString(), new Date(at.getTime() + r.int(2, 40) * 60e3).toISOString());
            inc('agent_tasks');
          }
        }));

      })();
  // Lượt chạy bot ở Postgres: chèn sau khi phần SQLite xong, giữ id để --clear gỡ đúng.
  const pg = await corePgOf(db);
  for (let i = 0; i < runs.length; i += 500) {
    const ids = await pg.insertInto('bot_runs').values(runs.slice(i, i + 500)).returning('id').execute();
    log.botRunIds.push(...ids.map((x) => Number(x.id)));
  }
  await settingsOf(db).set(KEY, JSON.stringify(log));
  return counts;
}
