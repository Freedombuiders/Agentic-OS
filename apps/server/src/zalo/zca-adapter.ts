// Cầu nối tới zca-js (MIT). Mọi lỗi của thư viện được bọc ở ZaloManager, không để lọt ra ngoài.
import type { ZaloApiLike, ZaloCredentials, ZaloLibLike } from './types.js';

export function createZcaLib(): ZaloLibLike {
  // Nạp zca-js khi cần để lỗi nạp thư viện không làm sập server lúc khởi động.
  // Kiểu của zca-js không phân giải được qua NodeNext, nên chỉ khai báo phần dùng tới.
  const load = () => import('zca-js') as Promise<any>;
  const make = async () => new ((await load()).Zalo)({ selfListen: true, checkUpdate: false, logging: false });
  return {
    async loginQR(onEvent) {
      const { LoginQRCallbackEventType } = await load();
      const api = await (await make()).loginQR({}, (ev: any) => {
        const h = {
          abort: () => { ev.actions?.abort(); },
          retry: () => { ev.actions?.retry(); },
        };
        switch (ev.type) {
          case LoginQRCallbackEventType.QRCodeGenerated:
            return onEvent({ type: 'generated', image: ev.data.image.replace(/^data:image\/\w+;base64,/, '') }, h);
          case LoginQRCallbackEventType.QRCodeExpired:
            return onEvent({ type: 'expired' }, h);
          case LoginQRCallbackEventType.QRCodeScanned:
            return onEvent({ type: 'scanned', displayName: ev.data.display_name }, h);
          case LoginQRCallbackEventType.QRCodeDeclined:
            return onEvent({ type: 'declined' }, h);
          case LoginQRCallbackEventType.GotLoginInfo:
            return onEvent({ type: 'credentials', creds: { imei: ev.data.imei, cookie: ev.data.cookie, userAgent: ev.data.userAgent } }, h);
        }
      });
      return api as unknown as ZaloApiLike;
    },
    async login(creds: ZaloCredentials) {
      return (await (await make()).login(creds as never)) as unknown as ZaloApiLike;
    },
  };
}
