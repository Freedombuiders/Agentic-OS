/**
 * A machine proves a tunnel report is its own by signing it with the Ed25519
 * private key it registered the public half of (POST /machines). The session
 * token alone is not enough: a leaked machine session must not let someone
 * point the owner's phone at another address.
 */
import { encodeUtf8, fromBase64 } from '../lib/encoding';

/** The exact bytes the machine signs. src/mobile/cloud.ts on the machine builds the same text. */
export function tunnelSigningMessage(machineId: string, tunnelUrl: string | null, ts: number): Uint8Array {
  return encodeUtf8(`agenticos-tunnel-v1\n${machineId}\n${tunnelUrl ?? ''}\n${ts}`);
}

/** A base64 raw Ed25519 public key (32 bytes), or null. */
export function parseMachinePublicKey(text: string): Uint8Array | null {
  try {
    const raw = fromBase64(text.trim());
    return raw.length === 32 ? raw : null;
  } catch {
    return null;
  }
}

export async function verifyTunnelSignature(publicKey: string, signature: string, message: Uint8Array): Promise<boolean> {
  const raw = parseMachinePublicKey(publicKey);
  if (!raw) return false;
  try {
    const sig = fromBase64(signature);
    if (sig.length !== 64) return false;
    const key = await crypto.subtle.importKey('raw', raw, { name: 'Ed25519' }, false, ['verify']);
    return await crypto.subtle.verify({ name: 'Ed25519' }, key, sig, message);
  } catch {
    return false;
  }
}
