import { createContext, useContext, useEffect, useMemo, useSyncExternalStore, type ReactNode } from 'react';
import { useAuthState, useAuthStore } from '@/auth/context';
import { storageDelete, storageGet, storageSet } from '@/lib/safe-storage';
import { PairingStore, type PairingState, type SecretStorage } from './store';

const PairingContext = createContext<PairingStore | null>(null);

export const secureSecretStorage: SecretStorage = { get: storageGet, set: storageSet, delete: storageDelete };

/**
 * Provides the pairing store on top of the signed-in cloud client. Tests pass their own `store`. An explicit sign-out
 * or account deletion forgets the pairing on this phone; an expired cloud session does not (the computer, not the
 * cloud, decides whether this phone may still call it).
 */
export function PairingProvider({ store, children }: { store?: PairingStore; children: ReactNode }) {
  const auth = useAuthStore();
  const value = useMemo(() => store ?? new PairingStore({ storage: secureSecretStorage, cloud: auth.api, allowLocalHttp: __DEV__ }), [store, auth]);
  const authState = useAuthState();

  useEffect(() => { void value.bootstrap(); }, [value]);
  useEffect(() => {
    if (authState.status === 'signedOut' && authState.notice === null && value.getState().status === 'paired') void value.unpair();
  }, [authState, value]);

  return <PairingContext.Provider value={value}>{children}</PairingContext.Provider>;
}

export function usePairingStore(): PairingStore {
  const s = useContext(PairingContext);
  if (!s) throw new Error('usePairingStore needs a PairingProvider');
  return s;
}

export function usePairingState(): PairingState {
  const store = usePairingStore();
  return useSyncExternalStore(store.subscribe, store.getState, store.getState);
}

/** The client for the paired computer. */
export const useMachine = () => usePairingStore().api;
