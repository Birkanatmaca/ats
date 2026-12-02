import { Platform } from "react-native";
import { api } from "@/shared/api/client";
import { getExpoPushToken, unregisterPushToken } from "@/shared/push/registerPushNotifications";

let lastRegisteredPushToken: string | null = null;

export function setLastRegisteredPushToken(token: string | null) {
  lastRegisteredPushToken = token;
}

/**
 * İzin verilmişse cihazın push token'ını backend'e kaydeder. Girişte, uygulama öne gelince,
 * token yenilenince ve kullanıcı izin verince çağrılır; aynı token ikinci kez gönderilmez.
 */
export async function syncPushRegistration(options: { force?: boolean } = {}) {
  const token = await getExpoPushToken();
  if (!token) return null;
  if (!options.force && token === lastRegisteredPushToken) return token;
  await api.registerDeviceToken({
    token,
    platform: Platform.OS === "ios" ? "ios" : Platform.OS === "android" ? "android" : "expo"
  });
  lastRegisteredPushToken = token;
  return token;
}

export async function unregisterStoredPushToken(token = lastRegisteredPushToken) {
  const targetToken = token?.trim();
  if (!targetToken) return;
  await unregisterPushToken(targetToken);
  if (lastRegisteredPushToken === targetToken) {
    lastRegisteredPushToken = null;
  }
}
