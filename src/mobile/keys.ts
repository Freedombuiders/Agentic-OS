// The machine's own Ed25519 key pair. The public half is registered with the cloud (POST /machines); the private half
// signs every tunnel address report, so a stolen machine session alone cannot point the owner's phone elsewhere.
// The private key is stored encrypted with the app cipher (AIOS_ENCRYPTION_KEY), never in clear.
import crypto from 'node:crypto';

export interface MachineKeyPair {
  /** base64 raw 32-byte public key, the format the cloud expects */
  publicKey: string;
  /** PKCS#8 PEM */
  privateKeyPem: string;
}

export function generateMachineKey(): MachineKeyPair {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  return {
    publicKey: Buffer.from(publicKey.export({ format: 'jwk' }).x!, 'base64url').toString('base64'),
    privateKeyPem: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
  };
}

/** Same bytes as cloud/src/keys/machine-signature.ts tunnelSigningMessage. */
export function tunnelSigningMessage(machineId: string, tunnelUrl: string | null, ts: number): Buffer {
  return Buffer.from(`agenticos-tunnel-v1\n${machineId}\n${tunnelUrl ?? ''}\n${ts}`, 'utf8');
}

export function signTunnelReport(privateKeyPem: string, machineId: string, tunnelUrl: string | null, ts: number): string {
  return crypto.sign(null, tunnelSigningMessage(machineId, tunnelUrl, ts), crypto.createPrivateKey(privateKeyPem)).toString('base64');
}
