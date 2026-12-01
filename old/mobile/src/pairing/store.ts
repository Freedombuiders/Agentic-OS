/**
 * Which computer at home this phone is paired with. Like AuthStore, a plain
 * subscribable object, so the machine client's hooks, the screens and the tests
 * share one instance.
 *
 * Pairing (T23): ask the cloud for a ticket for the chosen computer, hand the
 * ticket to the computer through its tunnel address, keep the device token the
 * computer returns. The token lives in secure storage and in a private field,
 * never in `state`, React props, query keys or logs. The address and labels are
 * kept next to it so the app remembers the chosen computer across launches.
 */
import type { ApiMachine, DeviceScope } from '../../../packages/api-types/src/index';
import type { CloudApi } from '@/api/cloud';
import { CloudError, isCloudError } from '@/api/errors';
import {
  MachineError, createMachineClient, isMachineError, isUsableTunnelUrl, pairWithMachine, type MachineApi,
} from '@/api/machine';

export interface PairingInfo {
  machineId: string;
  machineLabel: string;
  tunnelUrl: string;
  deviceId: string;
  deviceLabel: string;
  scopes: DeviceScope[];
  pairedAt: string;
}

export type PairingState =
  | { status: 'loading' }
  /** `notice: 'revoked'` after the computer refused this phone (401), null otherwise. */
  | { status: 'unpaired'; notice: 'revoked' | null }
  | { status: 'paired'; info: PairingInfo };

export type PairOutcome = { type: 'ok'; info: PairingInfo } | { type: 'error'; error: CloudError | MachineError };

/** Key/value secure storage (expo-secure-store in the app, a Map in tests). */
export interface SecretStorage {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  delete(key: string): Promise<void>;
}

export const TOKEN_KEY = 'agenticos.device.token';
export const INFO_KEY = 'agenticos.device.machine';

export interface PairingStoreDeps {
  storage: SecretStorage;
  /** The signed-in cloud client (AuthStore.api). */
  cloud: CloudApi;
  fetch?: typeof fetch;
  timeoutMs?: number;
  /** Accept http:// on loopback addresses (dev builds talking to a computer on the same machine). */
  allowLocalHttp?: boolean;
  now?: () => number;
}

const parseInfo = (raw: string | null): PairingInfo | null => {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<PairingInfo>;
    return typeof v.machineId === 'string' && typeof v.tunnelUrl === 'string' && typeof v.deviceId === 'string' ? (v as PairingInfo) : null;
  } catch {
    return null;
  }
};

export class PairingStore {
  readonly api: MachineApi;
  private token: string | null = null;
  private state: PairingState = { status: 'loading' };
  private readonly listeners = new Set<() => void>();

  constructor(private readonly deps: PairingStoreDeps) {
    this.api = createMachineClient({
      getConnection: () => {
        const info = this.info();
        return info && this.token ? { machineId: info.machineId, tunnelUrl: info.tunnelUrl, token: this.token } : null;
      },
      refreshAddress: (machineId) => this.refreshAddress(machineId),
      onUnauthorized: (rejected) => this.handleUnauthorized(rejected),
      fetch: deps.fetch,
      timeoutMs: deps.timeoutMs,
    });
  }

  getState = (): PairingState => this.state;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };

  private set(state: PairingState) {
    this.state = state;
    for (const l of [...this.listeners]) l();
  }

  private info(): PairingInfo | null {
    return this.state.status === 'paired' ? this.state.info : null;
  }

  /** Reads the stored pairing. Does not call the computer: screens do, and show "offline" honestly. */
  async bootstrap(): Promise<void> {
    let token: string | null = null;
    let info: PairingInfo | null = null;
    try {
      token = await this.deps.storage.get(TOKEN_KEY);
      info = parseInfo(await this.deps.storage.get(INFO_KEY));
    } catch {
      token = null;
    }
    if (token && info) {
      this.token = token;
      this.set({ status: 'paired', info });
    } else {
      this.token = null;
      this.set({ status: 'unpaired', notice: null });
    }
  }

  /** Ticket from the cloud, then POST /mobile/pair at the computer's tunnel. Replaces an earlier pairing on success. */
  async pair(machine: ApiMachine, deviceLabel: string): Promise<PairOutcome> {
    try {
      const { ticket, machine: fresh } = await this.deps.cloud.requestPairTicket(machine.id);
      const tunnelUrl = fresh.tunnelUrl ?? machine.tunnelUrl;
      if (!isUsableTunnelUrl(tunnelUrl, this.deps.allowLocalHttp)) throw new MachineError('offline');
      const label = deviceLabel.trim().slice(0, 80) || 'Điện thoại';
      const res = await pairWithMachine(tunnelUrl, { ticket, label }, { fetch: this.deps.fetch, timeoutMs: this.deps.timeoutMs });
      const info: PairingInfo = {
        machineId: res.machine.id || machine.id,
        machineLabel: res.machine.label || machine.label,
        tunnelUrl,
        deviceId: res.device.id,
        deviceLabel: res.device.label,
        scopes: res.device.scopes,
        pairedAt: new Date((this.deps.now ?? Date.now)()).toISOString(),
      };
      // An older pairing on another computer is simply replaced; its token is dropped here.
      this.token = res.token;
      try {
        await this.deps.storage.set(TOKEN_KEY, res.token);
        await this.deps.storage.set(INFO_KEY, JSON.stringify(info));
      } catch { /* memory only until the next launch */ }
      this.set({ status: 'paired', info });
      return { type: 'ok', info };
    } catch (e) {
      if (isCloudError(e) || isMachineError(e)) return { type: 'error', error: e };
      return { type: 'error', error: new MachineError('server') };
    }
  }

  /** Asks the computer to forget this phone (best effort: offline still unpairs here), then forgets it locally. */
  async unpair(): Promise<void> {
    if (this.token && this.info()) {
      try { await this.api.unpair(); } catch { /* the owner can revoke it on the computer */ }
    }
    await this.forget(null);
  }

  /** Forgets the pairing on this phone only (sign-out, account deleted). */
  async forget(notice: 'revoked' | null = null): Promise<void> {
    this.token = null;
    try {
      await this.deps.storage.delete(TOKEN_KEY);
      await this.deps.storage.delete(INFO_KEY);
    } catch { /* nothing more to do */ }
    this.set({ status: 'unpaired', notice });
  }

  /** After a failed call: the cloud's current address for the computer, saved when it changed. */
  private async refreshAddress(machineId: string): Promise<string | null> {
    let machine: ApiMachine;
    try {
      machine = await this.deps.cloud.getMachine(machineId);
    } catch (e) {
      if (isCloudError(e)) return null;
      throw e;
    }
    const info = this.info();
    if (!info || info.machineId !== machineId || !isUsableTunnelUrl(machine.tunnelUrl, this.deps.allowLocalHttp)) return null;
    if (machine.tunnelUrl !== info.tunnelUrl) {
      const next = { ...info, tunnelUrl: machine.tunnelUrl };
      try { await this.deps.storage.set(INFO_KEY, JSON.stringify(next)); } catch { /* memory only */ }
      this.set({ status: 'paired', info: next });
    }
    return machine.tunnelUrl;
  }

  private handleUnauthorized(rejected: string) {
    if (rejected !== this.token) return;
    void this.forget('revoked');
  }
}
