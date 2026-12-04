import * as Location from "expo-location";
import * as SecureStore from "expo-secure-store";
import * as TaskManager from "expo-task-manager";
import { Platform } from "react-native";
import { api, ApiError } from "@/shared/api/client";
import { makeAuthSessionReadableWhileLocked, readAuthSession } from "@/shared/auth/session";

/**
 * Şoförün sefer boyunca konum paylaşımı.
 *
 * Paylaşım, şoför uygulama açıkken "Konum takibini başlat"a bastığında başlar ve
 * telefon kilitlense ya da başka uygulamaya geçilse de sürer:
 * - iOS: arka plan konum modu; durum çubuğunda mavi konum göstergesi görünür.
 * - Android: kalıcı bildirimli ön plan servisi.
 * İki platformda da yalnızca "uygulamayı kullanırken" izni istenir; "her zaman" izni gerekmez.
 */
export const DRIVER_LOCATION_TASK = "ogta-driver-location";

const TRIP_STORAGE_KEY = "ots.driver.activeTrip";
const MIN_SEND_INTERVAL_MS = 10_000;
const supported = Platform.OS === "ios" || Platform.OS === "android";

export type DriverLocationReport = { sentAt?: string; error?: string };

let activeTripId: string | null = null;
let lastSendStartedAt = 0;
const listeners = new Set<(report: DriverLocationReport) => void>();

function notify(report: DriverLocationReport) {
  listeners.forEach((listener) => listener(report));
}

export function subscribeDriverLocationReports(listener: (report: DriverLocationReport) => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

async function readTripId(): Promise<string | null> {
  if (activeTripId) return activeTripId;
  try {
    activeTripId = await SecureStore.getItemAsync(TRIP_STORAGE_KEY);
  } catch {
    activeTripId = null;
  }
  return activeTripId;
}

export async function sendDriverLocation(tripId: string, position: Location.LocationObject, force = false) {
  const now = Date.now();
  if (!force && now - lastSendStartedAt < MIN_SEND_INTERVAL_MS) return;
  lastSendStartedAt = now;

  const { coords } = position;
  await api.recordDriverTripLocation(tripId, {
    latitude: coords.latitude,
    longitude: coords.longitude,
    accuracyMeters: coords.accuracy ?? undefined,
    speedKph: coords.speed != null ? Math.max(0, coords.speed * 3.6) : undefined,
    headingDegrees: coords.heading != null && coords.heading >= 0 ? coords.heading : undefined,
    capturedAt: new Date(position.timestamp || now).toISOString()
  });
  notify({ sentAt: new Date().toISOString() });
}

export async function isDriverLocationTaskRunning(): Promise<boolean> {
  if (!supported) return false;
  try {
    return await Location.hasStartedLocationUpdatesAsync(DRIVER_LOCATION_TASK);
  } catch {
    return false;
  }
}

export async function startDriverLocationTask(tripId: string): Promise<void> {
  if (!supported) return;
  activeTripId = tripId;
  await SecureStore.setItemAsync(TRIP_STORAGE_KEY, tripId, { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK });
  await makeAuthSessionReadableWhileLocked();

  if (await isDriverLocationTaskRunning()) return;

  await Location.startLocationUpdatesAsync(DRIVER_LOCATION_TASK, {
    accuracy: Location.Accuracy.High,
    timeInterval: MIN_SEND_INTERVAL_MS,
    distanceInterval: 0,
    activityType: Location.ActivityType.AutomotiveNavigation,
    pausesUpdatesAutomatically: false,
    showsBackgroundLocationIndicator: true,
    foregroundService: {
      notificationTitle: "Servis konumu paylaşılıyor",
      notificationBody: "Sefer sürüyor. Bitirmek için OGTA'yı açıp takibi durdurun.",
      notificationColor: "#1d4ed8",
      killServiceOnDestroy: false
    }
  });
}

export async function stopDriverLocationTask(): Promise<void> {
  activeTripId = null;
  lastSendStartedAt = 0;
  if (!supported) return;
  try {
    await SecureStore.deleteItemAsync(TRIP_STORAGE_KEY);
  } catch {
    /* kayıt yoksa sorun değil */
  }
  if (await isDriverLocationTaskRunning()) {
    try {
      await Location.stopLocationUpdatesAsync(DRIVER_LOCATION_TASK);
    } catch {
      /* görev zaten durmuş olabilir */
    }
  }
}

if (supported && !TaskManager.isTaskDefined(DRIVER_LOCATION_TASK)) {
  TaskManager.defineTask<{ locations?: Location.LocationObject[] }>(DRIVER_LOCATION_TASK, async ({ data, error }) => {
    if (error) {
      notify({ error: "Konum alınamadı. Konum servislerinin açık olduğunu kontrol edin." });
      return;
    }
    const latest = data?.locations?.[data.locations.length - 1];
    if (!latest) return;

    const tripId = await readTripId();
    const session = tripId ? await readAuthSession() : null;
    if (!tripId || !session) {
      // Sefer kaydı ya da oturum yoksa konum toplamaya devam etmenin anlamı yok.
      await stopDriverLocationTask();
      return;
    }

    try {
      await sendDriverLocation(tripId, latest);
    } catch (sendError) {
      if (sendError instanceof ApiError && [401, 403, 404, 409].includes(sendError.status)) {
        // Sefer okul tarafından kapatılmış ya da oturum düşmüş: paylaşımı kapat.
        await stopDriverLocationTask();
        notify({ error: "Sefer kapandığı için konum paylaşımı durduruldu." });
        return;
      }
      notify({ error: "Konum gönderilemedi. Bağlantı gelince yeniden denenecek." });
    }
  });
}
