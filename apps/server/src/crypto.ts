// AES-256-GCM, key = sha256("aios-lite:" + AIOS_ENCRYPTION_KEY). Same format as the old app: v1:<iv b64>:<tag b64>:<data b64>.
import crypto from 'node:crypto';

export interface Cipher {
  encrypt(plain: string): string;
  decrypt(value: string): string;
}

export function createCipher(secret: string | undefined = process.env.AIOS_ENCRYPTION_KEY): Cipher {
  if (!secret) {
    const fail = () => {
      throw new Error('Chưa có AIOS_ENCRYPTION_KEY trong .env: không thể mã hoá/giải mã khoá.');
    };
    return { encrypt: fail, decrypt: fail };
  }
  const key = crypto.createHash('sha256').update(`aios-lite:${secret}`).digest();
  return {
    encrypt(plain) {
      const iv = crypto.randomBytes(12);
      const c = crypto.createCipheriv('aes-256-gcm', key, iv);
      const data = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
      return `v1:${iv.toString('base64')}:${c.getAuthTag().toString('base64')}:${data.toString('base64')}`;
    },
    decrypt(value) {
      const [v, iv, tag, data] = value.split(':');
      if (v !== 'v1' || !iv || !tag || !data) throw new Error('Định dạng dữ liệu mã hoá không hợp lệ.');
      const d = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64'));
      d.setAuthTag(Buffer.from(tag, 'base64'));
      return Buffer.concat([d.update(Buffer.from(data, 'base64')), d.final()]).toString('utf8');
    },
  };
}
