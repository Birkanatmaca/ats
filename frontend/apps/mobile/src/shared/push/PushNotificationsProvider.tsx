import { useQueryClient } from "@tanstack/react-query";
import * as Notifications from "expo-notifications";
import { useEffect, type ReactNode } from "react";
import { AppState, Platform } from "react-native";
import { useAuth } from "@/shared/auth/AuthContext";
import { PushPermissionPrompt, usePushDeepLinks } from "@/shared/push/PushPermissionPrompt";
import { ensureAndroidChannels, syncAppBadge } from "@/shared/push/registerPushNotifications";
import { syncPushRegistration } from "@/shared/push/pushTokenRegistry";
import { notificationModeForRole, useUnreadNotifications } from "@/shared/push/useUnreadNotifications";

const NOTIFICATION_LIST_KEY = ["notifications.list"] as const;

export function PushNotificationsProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const accessToken = session?.accessToken;
  const signedIn = Boolean(accessToken) && Platform.OS !== "web";
  usePushDeepLinks();

  // Android: kanallar izin penceresinden ve ilk bildirimden önce hazır olmalı.
  useEffect(() => {
    void ensureAndroidChannels();
  }, []);

  useEffect(() => {
    if (!signedIn) return;

    const register = (force = false) => void syncPushRegistration({ force }).catch(() => undefined);
    const refreshList = () => void queryClient.invalidateQueries({ queryKey: NOTIFICATION_LIST_KEY });

    register(true);

    // Kullanıcı izni sistem ayarlarından açıp dönmüş olabilir; öne gelince kayıt ve liste tazelenir.
    const appState = AppState.addEventListener("change", (state) => {
      if (state !== "active") return;
      register();
      refreshList();
    });
    // APNs/FCM token'ı yenilenirse (yeniden kurulum, geri yükleme) backend'deki kayıt da yenilenir.
    const tokenSub = Notifications.addPushTokenListener(() => register(true));
    // Uygulama açıkken gelen bildirim listeyi ve rozetleri günceller.
    const receivedSub = Notifications.addNotificationReceivedListener(refreshList);

    return () => {
      appState.remove();
      tokenSub.remove();
      receivedSub.remove();
    };
  }, [accessToken, signedIn, queryClient]);

  // Uygulama simgesindeki sayı okunmamış bildirimlerle aynı kalır; çıkışta sıfırlanır.
  const unreadQ = useUnreadNotifications(notificationModeForRole(session?.principal.role), signedIn);
  const unread = signedIn ? unreadQ.data : 0;
  useEffect(() => {
    if (unread === undefined) return;
    void syncAppBadge(unread);
  }, [unread]);

  return (
    <>
      {children}
      <PushPermissionPrompt />
    </>
  );
}
