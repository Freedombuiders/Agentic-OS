/**
 * The real NotificationsAdapter on expo-notifications. Only loaded by the app (push/index.ts), never by tests.
 * Needs a development or store build on a real phone, and the EAS project id (app.config.ts `extra.eas.projectId`,
 * from EXPO_PUBLIC_EAS_PROJECT_ID) for Expo to issue a push token.
 */
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import type { NotificationsAdapter, PermissionStatus } from './push';

const projectId = (): string | undefined =>
  (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId ?? Constants.easConfig?.projectId ?? undefined;

const status = (s: { status: string }): PermissionStatus => (s.status === 'granted' ? 'granted' : s.status === 'denied' ? 'denied' : 'undetermined');

const dataOf = (r: Notifications.NotificationResponse | null): Record<string, unknown> | null =>
  (r?.notification.request.content.data as Record<string, unknown> | undefined) ?? null;

let configured = false;

export function expoNotifications(): NotificationsAdapter {
  if (!configured) {
    configured = true;
    // shown while the app is open too; the text is generic anyway
    Notifications.setNotificationHandler({
      handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
    });
    if (Platform.OS === 'android') {
      void Notifications.setNotificationChannelAsync('default', { name: 'Cần bạn', importance: Notifications.AndroidImportance.HIGH }).catch(() => undefined);
    }
  }
  return {
    supported: Device.isDevice && Platform.OS !== 'web' && !!projectId(),
    getPermission: async () => status(await Notifications.getPermissionsAsync()),
    requestPermission: async () => status(await Notifications.requestPermissionsAsync()),
    getToken: async () => (await Notifications.getExpoPushTokenAsync({ projectId: projectId() })).data,
    onTap(handler) {
      const sub = Notifications.addNotificationResponseReceivedListener((r) => {
        const data = dataOf(r);
        if (data) handler(data);
      });
      return () => sub.remove();
    },
    lastTap: async () => dataOf(await Notifications.getLastNotificationResponseAsync()),
  };
}
