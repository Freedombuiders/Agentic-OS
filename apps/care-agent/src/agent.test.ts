import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { knowledgeTools, buildSystem, traceOf, pendingCustomer, runTurn, toModelMessages, type ChatLine } from './agent.js';
import { Knowledge, type Product } from './knowledge.js';
import { Policy } from './policy.js';

const policy = Policy.load(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../policies/default.json'));
const prod = (name: string, categories: string[] = [], stock = 5): Product => ({
  id: name, code: null, name, categories, attributes: [], image: null, price_min: 100_000, price_max: 100_000, total_stock: stock,
  variations: [{ id: `${name}-v`, sku: 1, attrs: {}, price: 100_000, stock }],
});
const k = new Knowledge('/khong-co', {
  products: [prod('Áo dài Vương San Bé', ['QUẦN ÁO']), prod('Xịt mũi Zarbee'), prod('Men Lovebug', ['MEN VI SINH']), prod('Áo phông cotton', ['QUẦN ÁO'])],
  quickReplies: [
    { shortcut: 'dchi', text: 'Dạ chị cho em xin SĐT và ĐỊA CHỈ MỚI SÁP NHẬP ạ' },
    { id: 41, shortcut: 'cty', text: 'Dạ em gửi chị STK ạ', images: 1 },
    { id: 42, shortcut: 'dhanordic', text: 'DHA hàng chuẩn công ty, giá 529k', images: 2 },
  ],
});
const MODELS = [{ provider: 'anthropic' as const, model: 'm' }];
const fakeModel = () => ({}) as never;
const say = (text: string): ChatLine[] => [{ from: 'customer', text }];

/** Mô hình giả: gọi lần lượt các công cụ (chạy execute thật), dừng khi stopWhen của guard bật. */
function scripted(calls: { tool: string; input: Record<string, unknown> }[]) {
  return vi.fn(async (opts: any) => {
    const steps: any[] = [];
    for (const c of calls) {
      const t = opts.tools[c.tool];
      if (t.execute) await t.execute(c.input, { toolCallId: 'x', messages: [] });
      steps.push({ toolCalls: [{ toolName: c.tool, input: c.input }] });
      const stop = (opts.stopWhen as any[]).slice(2).some((f) => f({ steps }));
      if (stop) break;
    }
    return { steps, text: '' };
  });
}

describe('chính sách nhóm hàng không tự chăm', () => {
  it('tin khách có triệu chứng/thuốc/vitamin → chặn; câu thường không chặn', () => {
    expect(policy.checkMessage('bé nhà em bị ho mấy hôm nay')?.match).toBe('bị ho');
    expect(policy.checkMessage('be bi sot 38 do')?.via).toBe('tin-khach');
    expect(policy.checkMessage('vitamin d3 cho bé 6 tháng')).not.toBeNull();
    expect(policy.checkMessage('men vi sinh nao tot')).not.toBeNull(); // không dấu
    expect(policy.checkMessage('áo dài bé gái size 3 còn không')).toBeNull();
    expect(policy.checkMessage('áo hở lưng minky')).toBeNull(); // "ho" không khớp "hở"
    expect(policy.checkMessage('kem chống nắng cho bé')).toBeNull(); // "kẽm" không khớp "kem"
  });
  it('sản phẩm cấm theo danh mục hoặc tên', () => {
    expect(policy.checkProduct({ name: 'Men Lovebug', categories: ['MEN VI SINH'] })?.match).toContain('danh mục');
    expect(policy.checkProduct({ name: 'Siro hạ sốt Tylenol 2-11y', categories: [] })).not.toBeNull();
    expect(policy.checkProduct({ name: 'Áo dài Vương San Bé', categories: ['QUẦN ÁO'] })).toBeNull();
  });
});

describe('một lượt của agent', () => {
  it('chốt 1: tin khách hỏi sức khoẻ → chuyển sale, im lặng, không gọi mô hình', async () => {
    const generate = vi.fn();
    const r = await runTurn(k, MODELS, { shopName: 'X', messages: say('bé bị sổ mũi dùng gì ạ') }, { policy, generate: generate as never, createModel: fakeModel });
    expect(generate).not.toHaveBeenCalled();
    expect(r).toMatchObject({ action: 'handoff', text: null, blocked: { via: 'tin-khach', match: 'sổ mũi' } });
  });
  it('chốt 1 chỉ xét tin khách chưa trả lời', () => {
    expect(pendingCustomer([{ from: 'customer', text: 'bị ho' }, { from: 'staff', text: 'dạ' }, { from: 'customer', text: 'áo size 3' }])).toEqual([{ from: 'customer', text: 'áo size 3' }]);
  });
  it('chốt 2: tra ra sản phẩm cấm đứng đầu → dừng ngay, bỏ câu trả lời', async () => {
    const generate = scripted([{ tool: 'tim_san_pham', input: { q: 'zarbee' } }, { tool: 'tra_loi', input: { text: 'Dạ Zarbee 299k ạ', lyDo: 'báo giá' } }]);
    const r = await runTurn(k, MODELS, { shopName: 'X', messages: say('chai xanh hôm trước ấy shop') }, { policy, generate: generate as never, createModel: fakeModel });
    expect(r).toMatchObject({ action: 'handoff', text: null, blocked: { via: 'san-pham', match: 'Xịt mũi Zarbee' } });
    expect(r.steps).toBe(1); // không chạy tới bước trả lời
  });
  it('sản phẩm cấm lẫn ở dưới kết quả: lọc bỏ, không chặn', async () => {
    const generate = scripted([{ tool: 'tim_san_pham', input: { q: 'áo' } }, { tool: 'tra_loi', input: { text: 'Dạ áo dài Vương San 100k ạ', lyDo: 'báo giá' } }]);
    const r = await runTurn(k, MODELS, { shopName: 'X', messages: say('áo cho bé') }, { policy, generate: generate as never, createModel: fakeModel });
    expect(r).toMatchObject({ action: 'reply', text: 'Dạ áo dài Vương San 100k ạ' });
    expect(r.blocked).toBeUndefined();
  });
  it('chốt 3: câu trả lời nhắc vitamin → bỏ câu, chuyển sale', async () => {
    const generate = scripted([{ tool: 'tra_loi', input: { text: 'Dạ chị mua thêm vitamin cho bé không ạ', lyDo: 'upsell' } }]);
    const r = await runTurn(k, MODELS, { shopName: 'X', messages: say('áo phông còn không') }, { policy, generate: generate as never, createModel: fakeModel });
    expect(r).toMatchObject({ action: 'handoff', text: null, blocked: { via: 'cau-tra-loi' } });
  });
  it('trả lời thường, chuyển người thường, bỏ qua', async () => {
    const reply = await runTurn(k, MODELS, { shopName: 'X', messages: say('xin địa chỉ') }, { policy, createModel: fakeModel, generate: scripted([{ tool: 'tra_loi', input: { text: 'Dạ ạ', lyDo: 'l' } }]) as never });
    expect(reply).toMatchObject({ action: 'reply', text: 'Dạ ạ', reason: 'l' });
    const hand = await runTurn(k, MODELS, { shopName: 'X', messages: say('cho gặp nhân viên') }, { policy, createModel: fakeModel, generate: scripted([{ tool: 'chuyen_nguoi', input: { lyDo: 'đòi người', text: 'Dạ chị chờ em xíu ạ' } }]) as never });
    expect(hand).toMatchObject({ action: 'handoff', text: 'Dạ chị chờ em xíu ạ' });
    expect(hand.blocked).toBeUndefined();
    const skip = await runTurn(k, MODELS, { shopName: 'X', messages: say('ok') }, { policy, createModel: fakeModel, generate: scripted([{ tool: 'bo_qua', input: { lyDo: 'ok' } }]) as never });
    expect(skip.action).toBe('skip');
  });
  it('mô hình đầu lỗi thì thử mô hình sau; thiếu mô hình thì báo rõ', async () => {
    let n = 0;
    const generate = vi.fn(async () => { if (n++ === 0) throw new Error('529 overloaded'); return { steps: [{ toolCalls: [{ toolName: 'bo_qua', input: { lyDo: 'x' } }] }], text: '' }; });
    const r = await runTurn(k, [...MODELS, { provider: 'openrouter', model: 'o' }], { shopName: 'X', messages: say('ok') }, { policy, generate: generate as never, createModel: fakeModel });
    expect(r.model).toBe('openrouter:o');
    await expect(runTurn(k, [], { shopName: 'X', messages: say('hi') }, { policy })).rejects.toThrow(/ANTHROPIC_API_KEY/);
    // Ca bị chặn không cần mô hình
    expect(await runTurn(k, [], { shopName: 'X', messages: say('bé bị sốt') }, { policy })).toMatchObject({ action: 'handoff', blocked: { via: 'tin-khach' } });
  });
});

describe('dữ liệu', () => {
  it('tin đầu phải của khách; tin liền nhau cùng phía được gộp', () => {
    expect(toModelMessages([{ from: 'staff', text: 'chào' }, { from: 'customer', text: 'a' }, { from: 'customer', text: 'b' }])).toEqual([
      { role: 'user', content: '(khách mở hội thoại)' }, { role: 'assistant', content: 'chào' }, { role: 'user', content: 'a\nb' },
    ]);
  });
  it('tìm mẫu theo phím tắt', () => {
    expect(k.searchQuickReplies('dchi')[0]?.shortcut).toBe('dchi');
  });
});

describe('gửi nguyên mẫu (gui_mau)', () => {
  it('chọn mẫu theo phím tắt: lấy chữ của mẫu, kèm mã mẫu và số ảnh', async () => {
    const generate = scripted([{ tool: 'tim_mau_tra_loi', input: { q: 'cty' } }, { tool: 'gui_mau', input: { phimTat: '/CTY', lyDo: 'khách xin STK' } }]);
    const r = await runTurn(k, MODELS, { shopName: 'X', messages: say('gửi em stk nhé') }, { generate: generate as never, createModel: fakeModel, policy });
    expect(r).toMatchObject({ action: 'template', text: 'Dạ em gửi chị STK ạ', template: { shortcut: 'cty', id: 41, images: 1 } });
  });
  it('sửa chữ của mẫu thì gửi chữ đã sửa, vẫn kèm ảnh mẫu', async () => {
    const generate = scripted([{ tool: 'gui_mau', input: { phimTat: 'cty', text: 'Dạ em gửi chị STK, đơn 599k ạ', lyDo: 'x' } }]);
    const r = await runTurn(k, MODELS, { shopName: 'X', messages: say('em chốt nhé') }, { generate: generate as never, createModel: fakeModel, policy });
    expect(r).toMatchObject({ action: 'template', text: 'Dạ em gửi chị STK, đơn 599k ạ', template: { id: 41 } });
  });
  it('mẫu không tồn tại: không gửi bừa, chuyển người', async () => {
    const generate = scripted([{ tool: 'gui_mau', input: { phimTat: 'khongco', lyDo: 'x' } }]);
    const r = await runTurn(k, MODELS, { shopName: 'X', messages: say('shop ơi') }, { generate: generate as never, createModel: fakeModel, policy });
    expect(r.action).toBe('handoff');
  });
  it('mẫu thuộc nhóm sức khoẻ bị chặn ở chốt 3, không gửi', async () => {
    const generate = scripted([{ tool: 'gui_mau', input: { phimTat: 'dhanordic', lyDo: 'x' } }]);
    const r = await runTurn(k, MODELS, { shopName: 'X', messages: say('shop còn hàng không') }, { generate: generate as never, createModel: fakeModel, policy });
    expect(r).toMatchObject({ action: 'handoff', text: null, blocked: { via: 'cau-tra-loi' } });
  });
});

describe('hồ sơ sửa trên AIOS', () => {
  const kk = k.with({ docs: [{ key: '7', title: 'Chính sách đổi trả', body: '### Đổi size\nĐổi trong 3 ngày, còn tem.\n### Hoàn tiền\nChỉ hoàn khi hàng lỗi.' }] });
  it('lời dặn của shop thay bộ mặc định; phần cố định và danh sách mục kiến thức vẫn còn', () => {
    const sys = buildSystem(kk, 'Shop X', undefined, 'Xưng em, gọi khách là mom.');
    expect(sys).toContain('Xưng em, gọi khách là mom.');
    expect(sys).not.toContain('GIỌNG SHOP');
    expect(sys).toContain('CÁCH LÀM MỖI LƯỢT (cố định)');
    expect(sys).toContain('- 7: Chính sách đổi trả');
  });
  it('doc_kien_thuc đọc đúng mục theo mã, có từ khoá thì lấy đúng đoạn', async () => {
    let out: unknown = null;
    const generate = vi.fn(async (opts: any) => {
      out = await opts.tools.doc_kien_thuc.execute({ muc: '7', tuKhoa: 'hoàn tiền' }, { toolCallId: 'x', messages: [] });
      return { steps: [{ toolCalls: [{ toolName: 'doc_kien_thuc', input: {} }] }, { toolCalls: [{ toolName: 'bo_qua', input: { lyDo: 'x' } }] }], text: '' };
    });
    await runTurn(kk, MODELS, { shopName: 'X', messages: say('cho em hỏi') }, { generate: generate as never, createModel: fakeModel, policy });
    expect((out as { noiDung: string }).noiDung).toContain('Chỉ hoàn khi hàng lỗi');
    expect((out as { noiDung: string }).noiDung).not.toContain('Đổi trong 3 ngày');
    expect(kk.doc('99')).toContain('Không có mục kiến thức');
  });
});

describe('lịch sử chạy', () => {
  it('ghép công cụ với kết quả theo toolCallId, lấy tổng token', () => {
    const tr = traceOf({
      text: '',
      steps: [
        { toolCalls: [{ toolName: 'tim_san_pham', input: { q: 'áo' }, toolCallId: 'a' }, { toolName: 'tim_mau_tra_loi', input: { q: 'cty' }, toolCallId: 'b' }],
          toolResults: [{ toolName: 'tim_mau_tra_loi', output: { mau: [] }, toolCallId: 'b' }, { toolName: 'tim_san_pham', output: { ketQua: [1] }, toolCallId: 'a' }] },
        { toolCalls: [{ toolName: 'tra_loi', input: { text: 'Dạ', lyDo: 'x' } }] },
      ],
      totalUsage: { inputTokens: 1200, outputTokens: 80 },
    });
    expect(tr.steps).toEqual([
      { tool: 'tim_san_pham', input: { q: 'áo' }, output: { ketQua: [1] } },
      { tool: 'tim_mau_tra_loi', input: { q: 'cty' }, output: { mau: [] } },
      { tool: 'tra_loi', input: { text: 'Dạ', lyDo: 'x' } },
    ]);
    expect(tr.usage).toEqual({ inputTokens: 1200, outputTokens: 80 });
  });
  it('mô hình đầu lỗi: lượt vẫn chạy bằng mô hình sau và ghi lại lần thử lỗi', async () => {
    let n = 0;
    const generate = vi.fn(async () => { if (n++ === 0) throw new Error('529 overloaded'); return { steps: [{ toolCalls: [{ toolName: 'bo_qua', input: { lyDo: 'x' } }] }], text: '' }; });
    const r = await runTurn(k, [...MODELS, { provider: 'openrouter' as const, model: 'm2' }], { shopName: 'X', messages: say('ok') }, { generate: generate as never, createModel: fakeModel, policy });
    expect(r.trace?.attempts).toEqual([{ model: 'anthropic:m', error: '529 overloaded' }]);
  });
});

it('dùng sổ tay riêng mà không gán ngành hàng, địa điểm hoặc kênh của shop cũ', () => {
  const shop = new Knowledge('', { products: [], quickReplies: [], docs: [] });
  vi.spyOn(shop, 'coreRules').mockReturnValue('Chỉ nhận đặt lịch vào thứ hai.');
  vi.spyOn(shop, 'autonomyTable').mockReturnValue('Chuyển nhân viên khi khách đổi lịch.');
  const prompt = buildSystem(shop, 'Dịch vụ A');
  expect(prompt).toContain('Chỉ nhận đặt lịch vào thứ hai.');
  expect(prompt).toContain('Chuyển nhân viên khi khách đổi lịch.');
  expect(prompt).not.toMatch(/mẹ và bé ở Hà Nội|Messenger|13\/12/);
});

it('ưu tiên giá POS và giữ các size sau biến thể thứ tám khi có danh mục cục bộ', async () => {
  const items = Array.from({ length: 16 }, (_, i) => ({ name: 'Áo phông cotton', price: 139000, stock: i === 14 ? 1 : 0 }));
  const posSearch = vi.fn(async () => ({ items }));
  const tools = knowledgeTools(k, { policy, hit: null }, posSearch);
  const search = tools.tim_san_pham!.execute!;
  const result = await search({ q: 'Áo phông cotton' }, { toolCallId: '1', messages: [], context: undefined });
  expect(posSearch).toHaveBeenCalledOnce();
  expect(result).toMatchObject({ ketQua: items });
});

describe('email chỉ gửi sau khi kết thúc lượt và qua kiểm tra chính sách', () => {
  const input = { shopName: 'X', messages: say('Gửi bảng size tới an@example.com') };
  const email = { subject: 'Bảng size', text: 'Dạ em gửi bảng size.' };
  it('mặc định không có công cụ gửi email, kể cả khi mô hình đòi gọi', async () => {
    const generate = vi.fn(async (args: any) => {
      expect(args.tools.gui_email).toBeUndefined();
      expect(args.prepareStep({ stepNumber: 7 }).activeTools).not.toContain('gui_email');
      return { text: '', steps: [{ toolCalls: [{ toolName: 'gui_email', input: email }] }] };
    });
    const out = await runTurn(k, MODELS, input, { policy, generate: generate as never, createModel: fakeModel });
    expect(out.action).toBe('handoff');
    expect(out.email).toBeUndefined();
  });
  it('thư là công cụ kết thúc, không thực thi giữa lượt và không ghi nội dung thư vào trace', async () => {
    const generate = scripted([{ tool: 'gui_email', input: email }]);
    const out = await runTurn(k, MODELS, { ...input, allowEmail: true }, { policy, generate: generate as never, createModel: fakeModel });
    expect(out).toMatchObject({ action: 'email', text: null, email });
    expect(generate.mock.calls[0]![0].tools.gui_email.execute).toBeUndefined();
    expect(out.trace?.steps).toEqual([{ tool: 'gui_email' }]);
  });
  it('chặn nội dung hoặc tiêu đề vi phạm, không để mô hình đổi người nhận', async () => {
    for (const change of [{ text: 'vitamin cho bé' }, { subject: 'vitamin cho bé' }, { to: 'x@example.com' }]) {
      const generate = scripted([{ tool: 'gui_email', input: { ...email, ...change } }]);
      const out = await runTurn(k, MODELS, { ...input, allowEmail: true }, { policy, generate: generate as never, createModel: fakeModel });
      expect(out.action).toBe('handoff');
      expect(out.email).toBeUndefined();
    }
  });
});
