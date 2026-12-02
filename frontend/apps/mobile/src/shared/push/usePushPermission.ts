import { useCallback, useEffect, useState } from "react";
import { AppState, Linking } from "react-native";
import {
  getPushPermissionState,
  requestPushPermission,
  type PushPermissionState
} from "@/shared/push/registerPushNotifications";
import { syncPushRegistration } from "@/shared/push/pushTokenRegistry";

/**
 * Cihazın bildirim izni. Kullanıcı sistem ayarlarına gidip döndüğünde kendini yeniler.
 * `enable`: sistem hâlâ soruyorsa izin penceresini açar, artık sormuyorsa uygulamanın sistem ayarlarını açar.
 */
export function usePushPermission() {
  const [state, setState] = useState<PushPermissionState | null>(null);

  const refresh = useCallback(async () => {
    const next = await getPushPermissionState().catch(() => null);
    if (next) setState(next);
    return next;
  }, []);

  useEffect(() => {
    void refresh();
    const sub = AppState.addEventListener("change", (status) => {
      if (status === "active") void refresh();
    });
    return () => sub.remove();
  }, [refresh]);

  const enable = useCallback(async () => {
    const current = (await refresh()) ?? state;
    if (!current || current.status === "unsupported") return;
    if (current.status === "denied" && !current.canAskAgain) {
      await Linking.openSettings().catch(() => undefined);
      return;
    }
    const next = await requestPushPermission();
    setState(next);
    if (next.status === "granted") await syncPushRegistration({ force: true }).catch(() => undefined);
  }, [refresh, state]);

  return { state, refresh, enable, openSystemSettings: () => Linking.openSettings().catch(() => undefined) };
}
