import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { api } from "@/shared/api/client";
import { DEFAULT_CHANNEL_ID, PUSH_CATEGORIES } from "@/shared/push/pushCategories";
import { canRegisterPushOnPlatform } from "@/shared/push/pushPlatform";

// Uygulama açıkken gelen bildirim de üstte belirir, listeye düşer ve ses çıkarır.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: true
  })
});

const BRAND_BLUE = "#1d4ed8";

let channelsReady: Promise<void> | null = null;

/**
 * Android bildirim kanalları. Android 13+ izin penceresi en az bir kanal oluşmadan açılmaz ve
 * push token'ı da kanaldan önce alınamaz; bu yüzden izin istemeden önce çağrılır.
 * Kanal bir kez oluştuktan sonra önem ve ses ayarı kullanıcıya aittir; uygulama yalnızca adını günceller.
 */
export function ensureAndroidChannels() {
  if (Platform.OS !== "android") return Promise.resolve();
  channelsReady ??= (async () => {
    await Notifications.setNotificationChannelAsync(DEFAULT_CHANNEL_ID, {
      name: "Genel",
      description: "Diğer OGTA bildirimleri",
      importance: Notifications.AndroidImportance.DEFAULT,
      lightColor: BRAND_BLUE,
      showBadge: true
    });
    for (const category of PUSH_CATEGORIES) {
      const high = category.importance === "high";
      await Notifications.setNotificationChannelAsync(category.key, {
        name: category.label,
        description: category.description,
        importance: high ? Notifications.AndroidImportance.HIGH : Notifications.AndroidImportance.DEFAULT,
        vibrationPattern: high ? [0, 250, 250, 250] : undefined,
        lightColor: BRAND_BLUE,
        lockscreenVisibility: Notifications.AndroidNotificationVisibility.PRIVATE,
        showBadge: true
      });
    }
  })().catch(() => {
    // Bir sonraki çağrıda yeniden denensin.
    channelsReady = null;
  });
  return channelsReady;
}

export type PushPermissionState = {
  /** "unsupported": web gibi bildirim izni olmayan ortamlar. */
  status: "granted" | "denied" | "undetermined" | "unsupported";
  /** false ise sistem artık sormaz; kullanıcı ayarlardan açmalıdır. */
  canAskAgain: boolean;
};

function toPermissionState(result: Notifications.NotificationPermissionsStatus): PushPermissionState {
  // iOS'ta kök `status` yerine `ios.status` belirleyicidir (geçici izin de bildirim alır).
  const iosStatus = result.ios?.status;
  const granted =
    result.granted ||
    iosStatus === Notifications.IosAuthorizationStatus.AUTHORIZED ||
    iosStatus === Notifications.IosAuthorizationStatus.PROVISIONAL ||
    iosStatus === Notifications.IosAuthorizationStatus.EPHEMERAL;
  if (granted) return { status: "granted", canAskAgain: false };
  if (result.status === "undetermined") return { status: "undetermined", canAskAgain: true };
  return { status: "denied", canAskAgain: result.canAskAgain };
}

export async function getPushPermissionState(): Promise<PushPermissionState> {
  if (Platform.OS === "web") return { status: "unsupported", canAskAgain: false };
  return toPermissionState(await Notifications.getPermissionsAsync());
}

/** Sistem izin penceresini açar. Daha önce reddedildiyse pencere açılmaz, mevcut durum döner. */
export async function requestPushPermission(): Promise<PushPermissionState> {
  if (Platform.OS === "web") return { status: "unsupported", canAskAgain: false };
  await ensureAndroidChannels();
  const current = toPermissionState(await Notifications.getPermissionsAsync());
  if (current.status === "granted" || !current.canAskAgain) return current;
  const requested = await Notifications.requestPermissionsAsync({
    ios: { allowAlert: true, allowBadge: true, allowSound: true }
  });
  return toPermissionState(requested);
}

/** Bu cihaz push token'ı alabilir mi (gerçek cihaz, web değil). Simülatörde izin verilse de token gelmez. */
export function canReceiveRemotePush() {
  return canRegisterPushOnPlatform(Platform.OS, Device.isDevice);
}

function resolveProjectId() {
  return (
    process.env.EXPO_PUBLIC_EAS_PROJECT_ID ??
    Constants.expoConfig?.extra?.eas?.projectId ??
    Constants.easConfig?.projectId
  );
}

/**
 * İzin verilmişse Expo push token'ını döndürür. İzin penceresini kendisi açmaz;
 * izin, kullanıcıya nedenini anlatan ekrandan (PushPermissionPrompt ya da bildirim ayarları) istenir.
 */
export async function getExpoPushToken() {
  if (!canReceiveRemotePush()) {
    return null;
  }
  const projectId = resolveProjectId();
  if (!projectId) {
    return null;
  }
  await ensureAndroidChannels();
  if ((await getPushPermissionState()).status !== "granted") {
    return null;
  }
  const token = await Notifications.getExpoPushTokenAsync({ projectId: String(projectId) });
  return token.data;
}

export async function unregisterPushToken(token: string) {
  if (!token.trim()) return;
  await api.unregisterDeviceToken(token);
}

/** Uygulama simgesindeki sayı (iOS ve destekleyen Android başlatıcıları). */
export async function syncAppBadge(count: number) {
  if (Platform.OS === "web") return;
  await Notifications.setBadgeCountAsync(Math.max(0, count)).catch(() => false);
}
