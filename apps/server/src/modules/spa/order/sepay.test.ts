import { createRealPgSpaDb, SPA_TEST_PG_URL } from '../db/testkit.js';
import { pgSpaStores } from '../stores.js';
import { syncSePay } from './sepay-sync.js';
import { createHmac } from 'node:crypto';
import { sql } from 'kysely';
import { expect, it, vi } from 'vitest';
import { makePgliteBackend, seedStaff } from '../testkit.js';

it('SePay: signed callbacks, partial collection, replay, expired QR, manual settlement and mismatched transfers', async () => {
  vi.stubEnv('AIOS_ENCRYPTION_KEY', 'only-used-in-unit-test');
  const b = await makePgliteBackend();
  try {
    await seedStaff(b);
    const { orders, sepay } = b.stores;
    const staffId = 'st_test';
    const secret = 'only-for-a-signed-test-webhook';
    const account = '00123456';
    const conf = { bank: 'MBBank', account, prefix: 'TEST', enabled: true, secret };
    expect(await sepay.enabled()).toBe(false);
    expect(JSON.stringify(await sepay.save(conf, staffId))).not.toContain(secret);
    expect((await syncSePay(sepay)).started).toBe(false);
    const token = 'A'.repeat(64);
    const saved = await sepay.save({ ...conf, secret: '', token, polling:true }, staffId);
    expect(JSON.stringify(saved)).not.toContain(token);
    const { order } = await orders.createOrder({ walkin: {name:'Test'}, lines: [
      { kind:'san_pham', name_snapshot:'Test', unit_price:100000, qty:1 }] }, {staffId});
    const id = String(order.id);
    const qr = await sepay.issue(id, 40000, staffId);
    expect(new URL(qr.url).searchParams.get('des')).toBe('TEST ' + qr.ref);
    expect((await sepay.issue(id, 40000, staffId)).ref).toBe(qr.ref);
    const send = (txn:number, patch = {}, offset = 0) => {
      const raw = JSON.stringify({ id:txn, accountNumber:account, gateway:'MBBank', transferType:'in', transferAmount:40000, content:qr.des, referenceCode:"FT"+txn, ...patch });
      const ts = String(Math.floor(Date.now()/1000) + offset);
      return sepay.receive(raw, ts, 'sha256=' + createHmac('sha256', secret).update(ts + '.' + raw).digest('hex'));
    };
    expect(await sepay.receive('{}', String(Math.floor(Date.now()/1000)), 'sha256='+'0'.repeat(64))).toBe(false);
    expect(await send(1, {}, -600)).toBe(false);
    await send(2, {accountNumber:'1111'});
    await send(3, {transferType:'out'});
    await send(4, {gateway:'ACB'});
    expect((await orders.getOrder(id)).paid).toBe(0);
    expect(await send(5)).toBe(true);
    expect(await send(5)).toBe(true);
    expect((await sepay.status(id, qr.ref)).state).toBe('paid');
    expect(await orders.getOrder(id)).toMatchObject({paid:40000,debt:60000});
    await expect(sepay.issue(id, 60001, staffId)).rejects.toThrow();
    const scan = (ref:string, code:string, value:number) => syncSePay(sepay, false, async (url,opts) => {
      expect(String(url)).toContain('https://userapi.sepay.vn/v2/transactions?');
      expect(new Headers(opts?.headers).get('authorization')).toBe('Bearer '+token);
      expect(await sepay.claim(true)).toBeNull();
      return Response.json({data:[{id:'4ae5d34a-0000-0000-0000-00000000000'+code.slice(-1),
        bank_brand_name:'MBBank',account_number:account,transfer_type:'in',amount_in:value,
        transaction_content:ref,reference_number:code}]});
    });
    expect(await scan(qr.des,'FT5',40000)).toEqual({started:true,error:null});
    expect((await sepay.settings()).reviews).toHaveLength(0);
    expect((await sepay.settings()).scannedAt).toBeTruthy();
    expect((await syncSePay(sepay,true, async()=>new Response('',{status:429}))).error).toContain('429');
    const next = await sepay.issue(id, 60000, staffId);
    await send(6,{content:next.des});
    expect((await sepay.status(id,next.ref)).state).toBe('review');
    const expired = await sepay.issue(id, 40000, staffId);
    await sql`UPDATE spa_sepay_qr SET expires_at=now() WHERE ref=${expired.ref}`.execute(b.pg!);
    await send(7,{content:expired.des});
    const final = await sepay.issue(id, 60000, staffId);
    await orders.addPayment(id, {method:'tien_mat',amount:10000}, {staffId});
    await send(8,{content:final.des,transferAmount:60000});
    expect((await sepay.settings()).reviews).toHaveLength(3);
    expect(await orders.getOrder(id)).toMatchObject({paid:50000,debt:50000});
    const last = await sepay.issue(id, 50000, staffId);
    expect(await scan(last.des,'FT9',50000)).toEqual({started:true,error:null});
    expect((await orders.getOrder(id)).debt).toBe(0);
    await send(9,{content:last.des,transferAmount:50000});
    expect(await orders.getOrder(id)).toMatchObject({paid:100000,debt:0,status:'da_thanh_toan'});
  } finally {
    await b.close();
    vi.unstubAllEnvs();
  }
}, 30000);

it.skipIf(!SPA_TEST_PG_URL)('SePay: concurrent webhook, replay and v2 poll settle only once on PostgreSQL', async () => {
  const {db,dispose} = await createRealPgSpaDb(8);
  vi.stubEnv('AIOS_ENCRYPTION_KEY','test-encryption-key');
  try {
    await sql`INSERT INTO spa_staff(id,code,full_name,phone,email,joined_at)
      VALUES('test','NV-9999','Test','0900000000','test@example.invalid','2026-01-01')`.execute(db);
    const {orders,sepay} = pgSpaStores(db);
    const secret='testing-the-secret';
    await sepay.save({bank:'ACB',account:'0001234',prefix:'',enabled:true,secret,polling:true,token:'X'.repeat(64)},'test');
    const {order} = await orders.createOrder({walkin:{name:'Test'}, lines:[
      {kind:'san_pham',name_snapshot:'Test',unit_price:900000,qty:1}]},{staffId:'test'});
    const id=String(order.id);
    const qr=await sepay.issue(id,300000,'test');
    const ts=String(Math.floor(Date.now()/1000));
    const raw=JSON.stringify({id:12,gateway:'ACB',accountNumber:'0001234',transferAmount:300000,transferType:'in',
      referenceCode:'FT12',content:qr.ref});
    const signature='sha256='+createHmac('sha256',secret).update(ts+'.'+raw).digest('hex');
    const pending=await sepay.claim(false);
    await Promise.all([
      sepay.ingest(pending!.lease,[{id:'4ae5d34a-0000-0000-0000-000000000009',bank_brand_name:'ACB',
        account_number:'0001234',amount_in:300000,transfer_type:'in',transaction_content:qr.ref,reference_number:'FT12'}]),
      ...Array.from({length:5},()=>sepay.receive(raw,ts,signature)),
    ]);
    expect(await orders.getOrder(id)).toMatchObject({paid:300000,debt:600000});
    expect((await sepay.settings()).reviews).toHaveLength(0);
  } finally {
    await dispose();
    vi.unstubAllEnvs();
  }
},30000);
