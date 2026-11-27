import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import type { CloudApi } from '@/api/cloud';
import { AuthProvider } from '@/auth/context';
import { AuthStore } from '@/auth/store';
import type { TokenStorage } from '@/auth/token-storage';
import type { SignInProvider } from '@/auth/providers/types';
import { I18nProvider, type Lang } from '@/i18n';
import { PairingProvider } from '@/pairing/context';
import { PairingStore, type SecretStorage } from '@/pairing/store';
import { PushProvider } from '@/push/context';
import type { NotificationsAdapter, PermissionStatus, PrefsStorage } from '@/push/push';
import { me } from './fixtures';

export function memoryStorage(initial: string | null = null): TokenStorage & { value: string | null } {
  const s = {
    value: initial,
    get: async () => s.value,
    set: async (t: string) => { s.value = t; },
    clear: async () => { s.value = null; },
  };
  return s;
}

const unexpected = (name: string) => () => { throw new Error(`unexpected call to api.${name}`); };

/** A fake cloud API. Anything a test did not stub throws, so a stray call fails the test. */
export function fakeApi(over: Partial<CloudApi> = {}): CloudApi {
  return {
    signInWithGoogle: unexpected('signInWithGoogle'),
    signInDev: unexpected('signInDev'),
    logout: jest.fn(async () => ({ ok: true as const })),
    me: jest.fn(async () => me()),
    revokeSession: unexpected('revokeSession'),
    deleteAccount: unexpected('deleteAccount'),
    listPacks: unexpected('listPacks'),
    getPack: unexpected('getPack'),
    listMachines: unexpected('listMachines'),
    getMachine: unexpected('getMachine'),
    requestPairTicket: unexpected('requestPairTicket'),
    ...over,
  };
}

export function makeStore(api: CloudApi, opts: { token?: string | null; providers?: SignInProvider[] } = {}) {
  const storage = memoryStorage(opts.token === undefined ? 'tok_test' : opts.token);
  const store = new AuthStore({ storage, providers: opts.providers ?? [], createApi: () => api });
  return { store, storage };
}

/** Secure storage for the pairing store, in memory. */
export function memorySecrets(initial: Record<string, string> = {}): SecretStorage & { values: Map<string, string> } {
  const values = new Map(Object.entries(initial));
  return {
    values,
    get: async (k) => values.get(k) ?? null,
    set: async (k, v) => { values.set(k, v); },
    delete: async (k) => { values.delete(k); },
  };
}

/** A fetch that fails the test: screens get a fake machine client, nothing reaches the network. */
export const noFetch = (() => { throw new Error('unexpected fetch in a test'); }) as unknown as typeof fetch;

export function makePairing(api: CloudApi, opts: { secrets?: SecretStorage; fetch?: typeof fetch } = {}) {
  return new PairingStore({ storage: opts.secrets ?? memorySecrets(), cloud: api, fetch: opts.fetch ?? noFetch, now: () => Date.parse('2026-11-27T09:00:00.000Z') });
}

/** expo-notifications stand-in: permission, token and taps are set by the test. */
export function fakeNotifications(over: { supported?: boolean; permission?: PermissionStatus; grant?: PermissionStatus; token?: string } = {}) {
  const state = { permission: over.permission ?? 'undetermined' as PermissionStatus, requested: 0, tapHandlers: new Set<(d: Record<string, unknown>) => void>(), last: null as Record<string, unknown> | null };
  const adapter: NotificationsAdapter = {
    supported: over.supported ?? true,
    getPermission: async () => state.permission,
    requestPermission: async () => { state.requested += 1; state.permission = over.grant ?? 'granted'; return state.permission; },
    getToken: async () => over.token ?? 'ExponentPushToken[test-token-123456]',
    onTap: (h) => { state.tapHandlers.add(h); return () => { state.tapHandlers.delete(h); }; },
    lastTap: async () => state.last,
  };
  return { adapter, state, tap: (data: Record<string, unknown>) => { for (const h of state.tapHandlers) h(data); } };
}

export function memoryPrefs(initial: Record<string, string> = {}): PrefsStorage & { values: Map<string, string> } {
  const values = new Map(Object.entries(initial));
  return { values, get: async (k) => values.get(k) ?? null, set: async (k, v) => { values.set(k, v); } };
}

export interface RenderOptions { api?: CloudApi; lang?: Lang; signedIn?: boolean; store?: AuthStore; pairing?: PairingStore; push?: NotificationsAdapter; pushStorage?: PrefsStorage }

/** Renders a screen the way the app does (i18n, auth, query cache), signed in against the fake API unless told otherwise. */
export async function renderScreen(ui: ReactElement, opts: RenderOptions = {}) {
  const api = opts.api ?? fakeApi();
  const { store, storage } = makeStore(api, { token: opts.signedIn === false ? null : 'tok_test' });
  const useStore = opts.store ?? store;
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, networkMode: 'always', gcTime: Infinity }, mutations: { networkMode: 'always', gcTime: Infinity } } });
  const pairing = opts.pairing ?? makePairing(api);
  await act(async () => { await useStore.bootstrap(); await pairing.bootstrap(); });
  const utils = await render(
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
      <I18nProvider initialLang={opts.lang ?? 'vi'}>
        <AuthProvider store={useStore}>
          <PairingProvider store={pairing}>
            <PushProvider adapter={opts.push ?? fakeNotifications().adapter} storage={opts.pushStorage ?? memoryPrefs()}>
              <QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>
            </PushProvider>
          </PairingProvider>
        </AuthProvider>
      </I18nProvider>
    </SafeAreaProvider>,
  );
  return { ...utils, api, store: useStore, storage, queryClient, pairing };
}
