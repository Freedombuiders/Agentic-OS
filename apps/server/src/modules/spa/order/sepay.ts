import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { sql } from 'kysely';
import { createCipher } from '../../../crypto.js';
import type { SpaExec } from '../db/pg.js';
import { SpaOrderError } from './money.js';
import { addPayment } from './pg.js';
import { preparePay } from './repo.js';

type Settings = { enabled: boolean; bank: string; account: string; prefix: string; secret_enc: string; token_enc: string | null; polling: boolean; scanned_at: string | null; scan_error: string | null; lease: string | null };
type QR = { ref: string; order_id: string; staff_id: string; amount: number; debt: number; state: string; expired: boolean; expires_at: string };
type Body = Record<string, unknown>;
const config = async (x: SpaExec) => (await sql<Settings>`SELECT * FROM spa_sepay_config FOR SHARE`.execute(x)).rows[0];

async function settings(x: SpaExec) {
  const s = await config(x);
  const reviews = await sql`SELECT q.order_id, o.code, r.txn, r.amount, r.received_at FROM spa_sepay_receipt r
    JOIN spa_sepay_qr q USING(ref) JOIN spa_order o ON o.id=q.order_id
    WHERE NOT r.matched ORDER BY r.received_at DESC LIMIT 20`.execute(x);
  return { enabled: !!s?.enabled, bank: s?.bank ?? '', account: s?.account ?? '', prefix: s?.prefix ?? '',
    hasSecret: !!s?.secret_enc, hasToken: !!s?.token_enc, polling: !!s?.polling,
    scannedAt: s?.scanned_at ?? null, scanError: s?.scan_error ?? null, reviews: reviews.rows };
}

async function save(x: SpaExec, body: Body, staff: string) {
  const old = (await sql<Settings>`SELECT * FROM spa_sepay_config FOR UPDATE`.execute(x)).rows[0];
  const { enabled, bank, account, prefix, secret, token = '', polling = false } = body;
  if (typeof enabled !== 'boolean' || typeof bank !== 'string' || !/^[a-zA-Z][a-zA-Z0-9]{1,39}$/.test(bank)
    || typeof account !== 'string' || !/^[a-zA-Z0-9]{4,34}$/.test(account)
    || typeof prefix !== 'string' || !/^[A-Z0-9]{0,12}$/.test(prefix)
    || typeof secret !== 'string' || (secret && (secret.length < 16 || secret.length > 512)))
    throw new SpaOrderError('bad_request', 'Kiểm tra tên ngân hàng, số tài khoản, tiền tố và khóa HMAC (ít nhất 16 ký tự).');
  if (typeof token !== 'string' || typeof polling !== 'boolean' || (token && !/^[a-zA-Z0-9]{64}$/.test(token)))
    throw new SpaOrderError('bad_request', 'API Token v2 phải gồm 64 chữ cái và chữ số.');
  const apiKey = token ? createCipher().encrypt(token) : old?.token_enc ?? null;
  if (polling && !apiKey) throw new SpaOrderError('bad_request', 'Cần API Token v2 để bật quét tự động.');
  const enc = secret ? createCipher().encrypt(secret) : old?.secret_enc;
  if (!enc && !polling) throw new SpaOrderError('bad_request', 'Cần khóa HMAC của webhook SePay.');
  await sql`INSERT INTO spa_sepay_config (enabled,bank,account,prefix,secret_enc,updated_by,token_enc,polling)
    VALUES (${enabled},${bank},${account},${prefix},${enc ?? ''},${staff},${apiKey},${polling})
    ON CONFLICT (singleton) DO UPDATE SET enabled=excluded.enabled,bank=excluded.bank,account=excluded.account,
    prefix=excluded.prefix,secret_enc=excluded.secret_enc,updated_by=excluded.updated_by,updated_at=now(),
    token_enc=excluded.token_enc,polling=excluded.polling,lease=NULL,lease_until=NULL,scanned_at=NULL,scan_error=NULL`.execute(x);
  await sql`UPDATE spa_sepay_qr SET state='expired' WHERE state='pending'`.execute(x);
  return settings(x);
}

async function lockedOrder(x: SpaExec, id: string) {
  const order = await x.selectFrom('spa_order').select(['id','paid','total','debt','status']).where('id','=',id).forUpdate().executeTakeFirst();
  if (!order) throw new SpaOrderError('not_found', 'Không tìm thấy đơn.', 404);
  return order;
}

async function issue(x: SpaExec, id: string, amount: unknown, staff: string) {
  const s = await config(x);
  if (!s?.enabled) throw new SpaOrderError('disabled', 'SePay chưa được bật.', 409);
  const order = await lockedOrder(x, id);
  if (typeof amount !== 'number' || !Number.isSafeInteger(amount) || amount < 1 || amount > Number(order.debt))
    throw new SpaOrderError('amount', 'Số tiền vượt công nợ hoặc không hợp lệ.', 422);
  preparePay(order, { method: 'chuyen_khoan', amount });
  const existing = (await sql<QR>`SELECT *, expires_at <= now() AS expired FROM spa_sepay_qr
    WHERE order_id=${id} AND state='pending' FOR UPDATE`.execute(x)).rows[0];
  let qr = existing;
  if (!existing || existing.expired || Number(existing.amount) !== amount || Number(existing.debt) !== Number(order.debt)) {
    if (existing) await sql`UPDATE spa_sepay_qr SET state='expired' WHERE ref=${existing.ref}`.execute(x);
    const ref = 'LX' + randomBytes(8).toString('hex').toUpperCase();
    qr = (await sql<QR>`INSERT INTO spa_sepay_qr (ref,order_id,amount,debt,staff_id)
      VALUES (${ref},${id},${amount},${order.debt},${staff}) RETURNING *`.execute(x)).rows[0];
  }
  if (!qr) throw new Error('Không tạo được mã SePay.');
  const des = [s.prefix, qr.ref].filter(Boolean).join(' ');
  const params = new URLSearchParams({ acc: s.account, bank: s.bank, amount: String(amount), des, template: 'compact' });
  return { ref: qr.ref, des, amount, bank: s.bank, account: s.account, expires: qr.expires_at, url: 'https://vietqr.app/img?' + params };
}

async function status(x: SpaExec, id: string, ref: string) {
  const r = (await sql<{state:string}>`SELECT CASE WHEN q.state='pending' AND
    (q.expires_at<=now() OR o.debt<>q.debt OR o.status='huy') THEN 'expired' ELSE q.state END AS state
    FROM spa_sepay_qr q JOIN spa_order o ON o.id=q.order_id WHERE q.order_id=${id} AND q.ref=${ref}`.execute(x)).rows[0];
  if (!r) throw new SpaOrderError('not_found','Không tìm thấy mã.',404);
  return r;
}

// Invoked inside bindPg's transaction. Lock the order before the QR, just as in issue().
async function receive(x: SpaExec, raw: string, ts: string, signature: string) {
  if (!/^\d{10}$/.test(ts) || Math.abs(Date.now()/1000 - Number(ts)) > 300 || !/^sha256=[a-f0-9]{64}$/.test(signature)) return false;
  const s = await config(x);
  if (!s?.enabled || !s.secret_enc) return false;
  const mac = createHmac('sha256', createCipher().decrypt(s.secret_enc)).update(ts + '.' + raw).digest('hex');
  if (!timingSafeEqual(Buffer.from(signature), Buffer.from('sha256=' + mac))) return false;
  let e: Body;
  try { e = JSON.parse(raw); } catch { return false; }
  if (!e || !/^[1-9]\d{0,19}$/.test(String(e.id)) || (typeof e.id === 'number' && !Number.isSafeInteger(e.id))) return false;
  return reconcile(x, s, e);
}

async function reconcile(x: SpaExec, s: Settings, e: Body) {
  if (e.transferType !== 'in' || e.accountNumber !== s.account || String(e.gateway).toLowerCase() !== s.bank.toLowerCase()) return true;
  const refs = new Set((String(e.content ?? '') + ' ' + String(e.code ?? '')).toUpperCase().match(/LX[A-F0-9]{16}/g));
  if (refs.size !== 1) return true;
  const [ref] = refs;
  const amount = e.transferAmount;
  if (typeof amount !== 'number' || !Number.isSafeInteger(amount) || amount <= 0) return false;
  const found = (await sql<QR>`SELECT order_id FROM spa_sepay_qr WHERE ref=${ref}`.execute(x)).rows[0];
  if (!found) return true;
  const order = await lockedOrder(x, found.order_id);
  const qr = (await sql<QR>`SELECT *,expires_at<=now() AS expired FROM spa_sepay_qr WHERE ref=${ref} FOR UPDATE`.execute(x)).rows[0];
  if (!qr) return true;
  const matched = qr.state === 'pending' && !qr.expired && order.status !== 'huy' && Number(order.debt) === Number(qr.debt)
    && amount === Number(qr.amount) && amount <= Number(order.debt);
  const txn = String(e.id);
  // The webhook uses a numeric id, v2 uses a UUID. Both carry the bank's reference.
  const bankRef = typeof e.referenceCode === 'string' ? e.referenceCode.trim().toUpperCase() || null : null;
  const inserted = await sql`INSERT INTO spa_sepay_receipt(txn,ref,amount,matched,bank_ref)
    VALUES(${txn},${ref},${amount},${matched},${bankRef})
    ON CONFLICT DO NOTHING RETURNING txn`.execute(x);
  if (!inserted.rows.length) return true;
  if (matched) await addPayment(x, order.id, { method: 'chuyen_khoan', amount, note: 'SePay #' + txn + ' · ' + ref }, { staffId: qr.staff_id });
  await sql`UPDATE spa_sepay_qr SET state=${matched ? 'paid' : 'review'} WHERE ref=${ref} AND state='pending'`.execute(x);
  return true;
}

// Keep network calls outside DB transactions. Lease also prevents a stale response
// from applying to a newly configured bank account.
async function claim(x: SpaExec, manual: boolean) {
  const lease = randomBytes(16).toString('hex');
  const row = (await sql<Settings>`UPDATE spa_sepay_config SET lease=${lease}, lease_until=now()+interval '2 minutes'
    WHERE enabled AND token_enc IS NOT NULL AND (polling OR ${manual})
      AND (lease_until IS NULL OR lease_until < now())
    RETURNING token_enc,scanned_at`.execute(x)).rows[0];
  if (!row?.token_enc) return null;
  return {lease, token:createCipher().decrypt(row.token_enc), since:row.scanned_at};
}

async function ingest(x: SpaExec, lease: string, rows: Body[]) {
  const s = await config(x);
  if (!s?.enabled || s.lease !== lease) throw new Error('SePay configuration changed');
  for (const r of rows) {
    if (typeof r.id !== 'string' || !/^[a-f0-9-]{36}$/i.test(r.id)) throw new Error('Invalid transaction id');
    const ok = await reconcile(x,s,{
      id:r.id, accountNumber:r.account_number, gateway:r.bank_brand_name, transferType:r.transfer_type,
      transferAmount:Number(r.amount_in), content:r.transaction_content, code:r.code, referenceCode:r.reference_number,
    });
    if (!ok) throw new Error('Invalid amount');
  }
}

async function finish(x: SpaExec, lease: string, until: string, error: string | null) {
  await sql`UPDATE spa_sepay_config SET lease=NULL,lease_until=NULL,scan_error=${error},
    scanned_at=CASE WHEN ${error === null} THEN ${until}::timestamptz ELSE scanned_at END
    WHERE lease=${lease}`.execute(x);
}

export const sepay = { claim, ingest, finish, settings, save, issue, status, receive, enabled: async (x: SpaExec) => !!(await config(x))?.enabled };
