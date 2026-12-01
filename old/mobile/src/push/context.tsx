import { createContext, useContext, useEffect, useMemo, type ReactNode } from 'react';
import { storageGet, storageSet } from '@/lib/safe-storage';
import { useMachine, usePairingState } from '@/pairing/context';
import { refreshPushRegistration, routeForTap, type NotificationsAdapter, type PrefsStorage } from './push';

interface PushContextValue {
  adapter: NotificationsAdapter;
  storage: PrefsStorage;
}

const PushContext = createContext<PushContextValue | null>(null);
const secureStorage: PrefsStorage = { get: storageGet, set: storageSet };

const UNSUPPORTED: NotificationsAdapter = {
  supported: false,
  getPermission: async () => 'denied',
  requestPermission: async () => 'denied',
  getToken: async () => { throw new Error('push not supported here'); },
  onTap: () => () => undefined,
  lastTap: async () => null,
};

/** Tests pass a fake adapter and storage; the app loads expo-notifications lazily. */
export function PushProvider({ adapter, storage, children }: { adapter?: NotificationsAdapter; storage?: PrefsStorage; children: ReactNode }) {
  const value = useMemo<PushContextValue>(() => {
    let real = adapter;
    if (!real) {
      try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        real = (require('./expo') as typeof import('./expo')).expoNotifications();
      } catch {
        real = UNSUPPORTED; // a target without the native module (web): the settings say notifications need a real phone
      }
    }
    return { adapter: real, storage: storage ?? secureStorage };
  }, [adapter, storage]);
  return <PushContext.Provider value={value}>{children}</PushContext.Provider>;
}

export function usePush(): PushContextValue {
  const v = useContext(PushContext);
  if (!v) throw new Error('usePush needs a PushProvider');
  return v;
}

/**
 * While paired: send the current push token again (it can change), and open the right screen when a notification is
 * tapped, also the one that opened the app from closed.
 */
export function usePushBridge(navigate: (route: string) => void): void {
  const { adapter, storage } = usePush();
  const machine = useMachine();
  const pairing = usePairingState();
  const paired = pairing.status === 'paired';

  useEffect(() => {
    if (!paired) return;
    void refreshPushRegistration({ adapter, machine, storage });
    let live = true;
    const open = (data: Record<string, unknown>) => {
      void routeForTap(machine, data).then((route) => { if (live) navigate(route); });
    };
    void adapter.lastTap().then((data) => { if (data && live) open(data); }).catch(() => undefined);
    const off = adapter.onTap(open);
    return () => { live = false; off(); };
  }, [paired, adapter, machine, storage, navigate]);
}
