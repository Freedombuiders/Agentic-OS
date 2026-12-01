/**
 * Makes the ES256 key that signs pair tickets (T23).
 *
 *   npm run pair-key -- [--kid <id>] --out <file>
 *
 * Writes the private JWK to <file> (mode 600, never overwrites). Put it in the
 * Worker with `npx wrangler secret put PAIR_SIGNING_KEY < <file>`, then delete
 * the file or keep it somewhere safe. The key never goes into wrangler.jsonc or
 * git. The public half is served at /.well-known/jwks.json.
 */
import { generateKeyPairSync } from 'node:crypto';
import fs from 'node:fs';

const args = process.argv.slice(2);
const flag = (name: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};

const out = flag('out');
if (!out) {
  console.error('Thiếu --out <tệp>. Ví dụ: npm run pair-key -- --out ~/.agenticos-keys/pair.jwk.json');
  process.exit(1);
}
const kid = flag('kid') ?? `p${new Date().toISOString().slice(0, 10).replace(/-/g, '')}`;
const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
const jwk = { ...privateKey.export({ format: 'jwk' }), kid };
fs.writeFileSync(out, JSON.stringify(jwk), { mode: 0o600, flag: 'wx' });
console.log(`Khoá ký vé ghép máy (kid ${kid}) đã ghi vào ${out}.`);
console.log(`Đưa lên Worker: npx wrangler secret put PAIR_SIGNING_KEY < ${out}`);
console.log('Không commit tệp này, không ghi vào wrangler.jsonc.');
