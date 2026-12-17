import { setTimeout as pause } from 'node:timers/promises';
import type { SpaStores } from '../stores.js';

const vn = (ms: number) => new Date(ms+7*3600000).toISOString().slice(0,19).replace('T',' ');

export async function syncSePay(pay: SpaStores['sepay'], manual = false, request = fetch) {
  const job = await pay.claim(manual);
  if (!job) return { started:false };
  const now = Date.now();
  // Overlap catches delayed indexing. Never import an unbounded bank history.
  const from = Math.max(now-86400000, (job.since ? Date.parse(job.since) : now)-1800000);
  let error: string | null = null;
  try {
    const params = new URLSearchParams({
      transaction_date_from:vn(from), transaction_date_to:vn(now), transfer_type:'in', per_page:'100', q:'LX',
    });
    for (let page=1; page<=10; page++) {
      if (page>1) await pause(500);
      params.set('page',String(page));
      const res = await request('https://userapi.sepay.vn/v2/transactions?'+params, {
        headers: { Authorization:'Bearer '+job.token, Accept:'application/json' },
        signal:AbortSignal.timeout(8000), redirect:'error',
      });
      if (!res.ok) { error = 'SePay API · HTTP '+res.status; break; }
      const result = await res.json() as {data:Record<string,unknown>[]};
      if (!Array.isArray(result.data)) throw new Error('Invalid response');
      await pay.ingest(job.lease,result.data);
      if (result.data.length<100) break;
      if (page===10) error = 'Có quá nhiều giao dịch. Cần kiểm tra sao kê.';
    }
  } catch {
    error = 'Không thể đồng bộ SePay. Kiểm tra kết nối và dữ liệu giao dịch.';
  }
  await pay.finish(job.lease,new Date(now).toISOString(),error);
  return { started:true,error };
}

export function startSePaySync(pay: SpaStores['sepay']) {
  const run = () => void syncSePay(pay).catch(()=>console.error('[spa] Không thể quét SePay.'));
  const timer = setInterval(run,60000);
  timer.unref();
  run();
  return () => clearInterval(timer);
}
