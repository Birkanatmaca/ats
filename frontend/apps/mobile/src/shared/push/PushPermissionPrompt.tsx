import AsyncStorage from "@react-native-async-storage/async-storage";
import { BellRing, CalendarCheck, Megaphone, MessageCircle } from "lucide-react-native";
import { useEffect, useState } from "react";
import { Modal, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import * as Notifications from "expo-notifications";
import { useRouter } from "expo-router";
import { useAuth } from "@/shared/auth/AuthContext";
import { resolveMobileShell } from "@/shared/auth/roleRoutes";
import { accents, colors } from "@/shared/theme/colors";
import { getPushPermissionState, requestPushPermission } from "@/shared/push/registerPushNotifications";
import { parsePushData, resolvePushRoute } from "@/shared/push/pushNavigation";
import { syncPushRegistration } from "@/shared/push/pushTokenRegistry";

const SNOOZE_KEY = "ogta-push-prompt-snoozed-until";
/** "Daha sonra" dendikten sonra yeniden sormadan önce beklenen süre. */
const SNOOZE_MS = 14 * 24 * 60 * 60 * 1000;

const REASONS = [
  { icon: CalendarCheck, accent: "green", text: "Devamsızlık ve yoklama bilgisi" },
  { icon: Megaphone, accent: "amber", text: "Okul duyuruları ve program değişiklikleri" },
  { icon: MessageCircle, accent: "violet", text: "Destek talebinize gelen yanıtlar" }
] as const;

/**
 * Sistem izin penceresinden önce gösterilen açıklama. iOS izni yalnızca bir kez sorar;
 * kullanıcı nedenini görmeden reddederse bir daha ancak Ayarlar'dan açabilir.
 */
export function PushPermissionPrompt() {
  const { session } = useAuth();
  const [visible, setVisible] = useState(false);
  const [asking, setAsking] = useState(false);

  const userId = session?.principal.userId;

  // Her açılışta değil: izin verilmemişse ve kullanıcı yakın zamanda "Daha sonra" dememişse sorulur.
  useEffect(() => {
    if (!userId || Platform.OS === "web") return;
    let cancelled = false;
    void (async () => {
      const state = await getPushPermissionState();
      // İzin verilmişse ya da sistem artık sormaya izin vermiyorsa (kullanıcı reddetmiş) gösterme.
      if (state.status !== "undetermined" && !(state.status === "denied" && state.canAskAgain)) return;
      const snoozedUntil = Number(await AsyncStorage.getItem(SNOOZE_KEY).catch(() => null));
      if (Number.isFinite(snoozedUntil) && snoozedUntil > Date.now()) return;
      if (!cancelled) setVisible(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [userId]);

  function close() {
    setVisible(false);
    // Yanıt ne olursa olsun bir süre yeniden sorma.
    void AsyncStorage.setItem(SNOOZE_KEY, String(Date.now() + SNOOZE_MS)).catch(() => undefined);
  }

  async function allow() {
    setAsking(true);
    try {
      const state = await requestPushPermission();
      if (state.status === "granted") await syncPushRegistration({ force: true }).catch(() => undefined);
    } finally {
      setAsking(false);
      close();
    }
  }

  if (!visible) return null;

  return (
    <Modal animationType="fade" statusBarTranslucent transparent visible onRequestClose={close}>
      <View style={styles.backdrop}>
        <View accessibilityViewIsModal style={styles.card}>
          <View style={styles.iconWrap}>
            <BellRing color={colors.primaryText} size={26} strokeWidth={2.1} />
          </View>
          <Text accessibilityRole="header" style={styles.title}>
            Önemli gelişmeleri kaçırmayın
          </Text>
          <Text style={styles.body}>Bildirimlere izin verirseniz şunlar anında cihazınıza gelir:</Text>
          <View style={styles.reasons}>
            {REASONS.map((reason) => (
              <View key={reason.text} style={styles.reasonRow}>
                <View style={[styles.reasonIcon, { backgroundColor: accents[reason.accent].bg }]}>
                  <reason.icon color={accents[reason.accent].fg} size={16} strokeWidth={2.2} />
                </View>
                <Text style={styles.reasonText}>{reason.text}</Text>
              </View>
            ))}
          </View>
          <Text style={styles.footnote}>Hangi bildirimleri alacağınızı Profil › Bildirim ayarları’ndan seçebilirsiniz.</Text>
          <Pressable
            accessibilityRole="button"
            disabled={asking}
            onPress={() => void allow()}
            style={({ pressed }) => [styles.primaryBtn, (pressed || asking) && styles.pressed]}
          >
            <Text style={styles.primaryText}>Bildirimlere izin ver</Text>
          </Pressable>
          <Pressable accessibilityRole="button" disabled={asking} onPress={close} style={styles.secondaryBtn}>
            <Text style={styles.secondaryText}>Daha sonra</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

export function usePushDeepLinks() {
  const router = useRouter();
  const { session } = useAuth();

  useEffect(() => {
    if (!session || Platform.OS === "web") return;
    const activeSession = session;

    function handle(data: Record<string, unknown> | undefined) {
      const shell = resolveMobileShell(activeSession.principal.role);
      if (shell === "super_admin_blocked") return;
      const route = resolvePushRoute(shell, parsePushData(data));
      if (route) {
        router.push(route);
      }
    }

    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      handle(response.notification.request.content.data as Record<string, unknown>);
    });

    // Uygulama bildirime dokunularak açıldıysa. Yanıt işlendikten sonra temizlenir;
    // yoksa oturum yenilendiğinde aynı bildirim yeniden açılır.
    void Notifications.getLastNotificationResponseAsync().then((response) => {
      if (response) {
        handle(response.notification.request.content.data as Record<string, unknown>);
        void Notifications.clearLastNotificationResponseAsync().catch(() => undefined);
      }
    });

    return () => sub.remove();
  }, [router, session?.accessToken, session?.principal.role]);
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(8,12,24,0.6)", justifyContent: "center", padding: 24 },
  card: {
    width: "100%",
    maxWidth: 420,
    alignSelf: "center",
    backgroundColor: colors.surface,
    borderRadius: 24,
    padding: 22,
    gap: 12
  },
  iconWrap: {
    width: 56,
    height: 56,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.primarySoft
  },
  title: { fontSize: 21, lineHeight: 27, fontWeight: "700", color: colors.text, letterSpacing: -0.3 },
  body: { fontSize: 14.5, color: colors.textSecondary, lineHeight: 21 },
  reasons: { gap: 10, marginVertical: 2 },
  reasonRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  reasonIcon: { width: 32, height: 32, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  reasonText: { flex: 1, fontSize: 14.5, fontWeight: "500", color: colors.text },
  footnote: { fontSize: 12.5, lineHeight: 18, color: colors.textMuted },
  primaryBtn: {
    minHeight: 50,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.primary,
    marginTop: 4
  },
  primaryText: { color: "#fff", fontSize: 15, fontWeight: "600" },
  secondaryBtn: { minHeight: 44, alignItems: "center", justifyContent: "center" },
  secondaryText: { color: colors.textMuted, fontSize: 14.5, fontWeight: "500" },
  pressed: { opacity: 0.85 }
});
