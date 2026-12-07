import * as Location from "expo-location";
import { useEffect, useState } from "react";
import { Platform } from "react-native";
import {
  sendDriverLocation,
  startDriverLocationTask,
  stopDriverLocationTask,
  subscribeDriverLocationReports
} from "@/features/transport/driverLocationTask";

const WEB_INTERVAL_MS = 15_000;

/** Telefon kilitliyken de süren paylaşım yalnızca yerel uygulamada vardır; tarayıcıda sayfa açık kalmalıdır. */
export const driverSharingRunsInBackground = Platform.OS === "ios" || Platform.OS === "android";

/**
 * `enabled`: true → paylaş, false → durdur, undefined → sunucudaki durum henüz bilinmiyor (dokunma).
 */
export function useDriverLocationSharing(enabled: boolean | undefined, tripId?: string) {
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [lastSentAt, setLastSentAt] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(
    () =>
      subscribeDriverLocationReports((report) => {
        if (report.sentAt) {
          setLastSentAt(report.sentAt);
          setError(null);
        } else if (report.error) {
          setError(report.error);
        }
      }),
    []
  );

  useEffect(() => {
    if (enabled === undefined) return;

    const activeTripId = tripId?.trim();
    if (!enabled || !activeTripId) {
      setPermissionDenied(false);
      setError(null);
      void stopDriverLocationTask();
      return;
    }

    let cancelled = false;
    let timer: ReturnType<typeof setInterval> | undefined;

    async function sendCurrent(tripIdForSend: string) {
      const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      if (!cancelled) await sendDriverLocation(tripIdForSend, position, true);
    }

    async function start(tripIdForSend: string) {
      try {
        const permission = await Location.requestForegroundPermissionsAsync();
        if (cancelled) return;
        if (permission.status !== "granted") {
          setPermissionDenied(true);
          setError("Konum izni verilmedi. Velilerin servisi görebilmesi için izin gerekli.");
          return;
        }
        setPermissionDenied(false);

        if (driverSharingRunsInBackground) {
          await startDriverLocationTask(tripIdForSend);
          // İlk konum hemen gitsin; sonrakileri arka plan görevi gönderir.
          await sendCurrent(tripIdForSend);
          return;
        }

        await sendCurrent(tripIdForSend);
        timer = setInterval(() => {
          sendCurrent(tripIdForSend).catch(() => {
            if (!cancelled) setError("Konum gönderilemedi.");
          });
        }, WEB_INTERVAL_MS);
      } catch (startError) {
        if (!cancelled) {
          // Expo'nun hata metni İngilizce ve teknik; şoföre ne yapacağını söyleyen bir mesaj gösterilir.
          const raw = startError instanceof Error ? startError.message : "";
          setError(
            /settings|disabled|unavailable|provider/i.test(raw)
              ? "Telefonun konum hizmeti kapalı ya da yetersiz. Ayarlardan konumu açıp tekrar deneyin."
              : "Konum paylaşımı başlatılamadı. Konum izninin ve internet bağlantısının açık olduğunu kontrol edin."
          );
        }
      }
    }

    void start(activeTripId);

    // Ekrandan çıkmak paylaşımı durdurmaz; yalnızca tarayıcıdaki zamanlayıcı temizlenir.
    return () => {
      cancelled = true;
      if (timer) clearInterval(timer);
    };
  }, [enabled, tripId]);

  return { permissionDenied, lastSentAt, error };
}
