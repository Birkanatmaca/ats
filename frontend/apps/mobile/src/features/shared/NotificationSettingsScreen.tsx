import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BellOff, BellRing, ChevronRight, Send, Smartphone } from "lucide-react-native";
import { ActivityIndicator, Platform, Pressable, StyleSheet, Switch, Text, View } from "react-native";
import { Alert } from "@/shared/ui/alert";
import { TOPIC_META } from "@/features/shared/notificationTopicMeta";
import { api } from "@/shared/api/client";
import { queryKeys } from "@/shared/api/queryKeys";
import type { NotificationPreferences } from "@/shared/api/types";
import { useAuth } from "@/shared/auth/AuthContext";
import { pushCategoriesForRole, type PushCategoryKey } from "@/shared/push/pushCategories";
import { canReceiveRemotePush } from "@/shared/push/registerPushNotifications";
import { usePushPermission } from "@/shared/push/usePushPermission";
import { accents, colors, radius } from "@/shared/theme/colors";
import { ErrorState } from "@/shared/ui/ErrorState";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import { PageSheet } from "@/shared/ui/PageSheet";

const SYSTEM_SETTINGS_HINT =
  Platform.OS === "android"
    ? "Ses, titreşim ve kilit ekranı görünümünü her bildirim türü için ayrı ayrı Android ayarlarından değiştirebilirsiniz."
    : "Ses, rozet ve kilit ekranı görünümünü iPhone Ayarlar’ından değiştirebilirsiniz.";

/**
 * Bildirim ayarları: cihazın sistem izni, hangi türde bildirim gönderileceği ve (yetkili rollerde) test bildirimi.
 * Tür tercihleri hesapta saklanır ve kullanıcının tüm cihazları için geçerlidir.
 */
export function NotificationSettingsScreen() {
  const queryClient = useQueryClient();
  const { session } = useAuth();
  const role = session?.principal.role;
  const permission = usePushPermission();
  const categories = pushCategoriesForRole(role);

  const prefsQ = useQuery({ queryKey: queryKeys.notificationPreferences, queryFn: () => api.notificationPreferences() });

  const prefsMut = useMutation({
    mutationFn: (payload: Partial<NotificationPreferences>) => api.updateNotificationPreferences(payload),
    // Anahtar hemen döner; kayıt başarısız olursa eski hâline alınır.
    onMutate: async (payload) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.notificationPreferences });
      const previous = queryClient.getQueryData<NotificationPreferences>(queryKeys.notificationPreferences);
      if (previous) queryClient.setQueryData(queryKeys.notificationPreferences, { ...previous, ...payload });
      return { previous };
    },
    onError: (error, _payload, context) => {
      if (context?.previous) queryClient.setQueryData(queryKeys.notificationPreferences, context.previous);
      Alert.alert("Kaydedilemedi", error instanceof Error ? error.message : "Bildirim tercihi kaydedilemedi.");
    },
    onSuccess: (data) => queryClient.setQueryData(queryKeys.notificationPreferences, data)
  });

  const testMut = useMutation({
    mutationFn: () => api.pushTest({ title: "OGTA test bildirimi", body: "Bildirimler bu cihazda çalışıyor." }),
    onSuccess: () => Alert.alert("Gönderildi", "Test bildirimi birkaç saniye içinde cihazınıza ulaşır."),
    onError: (error) => Alert.alert("Gönderilemedi", error instanceof Error ? error.message : "Test bildirimi gönderilemedi.")
  });

  const status = permission.state?.status;
  const granted = status === "granted";
  const realDevice = canReceiveRemotePush();
  const canSendTest = granted && realDevice && (role === "principal" || role === "system_admin");
  const enabledCount = categories.filter((item) => prefsQ.data?.[item.key] ?? true).length;

  function setAll(value: boolean) {
    const payload: Partial<NotificationPreferences> = {};
    for (const item of categories) payload[item.key] = value;
    prefsMut.mutate(payload);
  }

  function toggle(key: PushCategoryKey, value: boolean) {
    prefsMut.mutate({ [key]: value });
  }

  return (
    <PageSheet layout="stack" subtitle="Hangi bildirimleri alacağınızı seçin" title="Bildirim ayarları">
      {status && status !== "unsupported" ? (
        <View style={styles.card}>
          <View style={styles.deviceTop}>
            <View style={[styles.deviceIcon, { backgroundColor: granted ? accents.green.bg : accents.amber.bg }]}>
              {granted ? (
                <BellRing color={accents.green.fg} size={22} strokeWidth={2.1} />
              ) : (
                <BellOff color={accents.amber.fg} size={22} strokeWidth={2.1} />
              )}
            </View>
            <View style={styles.deviceCopy}>
              <Text style={styles.deviceTitle}>{granted ? "Bu cihazda bildirimler açık" : "Bu cihazda bildirimler kapalı"}</Text>
              <Text style={styles.deviceText}>
                {granted
                  ? SYSTEM_SETTINGS_HINT
                  : status === "undetermined" || permission.state?.canAskAgain
                    ? "İzin verirseniz aşağıda açık olan bildirim türleri telefonunuza anında gelir."
                    : "İzin daha önce reddedilmiş. Bildirim almak için sistem ayarlarından OGTA bildirimlerini açın."}
              </Text>
            </View>
          </View>

          {granted ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => void permission.openSystemSettings()}
              style={({ pressed }) => [styles.linkRow, pressed && styles.pressed]}
            >
              <Smartphone color={colors.accent} size={18} strokeWidth={2.1} />
              <Text style={styles.linkText}>Sistem bildirim ayarlarını aç</Text>
              <ChevronRight color={colors.textMuted} size={18} strokeWidth={2} />
            </Pressable>
          ) : (
            <Pressable
              accessibilityRole="button"
              onPress={() => void permission.enable()}
              style={({ pressed }) => [styles.primaryBtn, pressed && styles.pressed]}
            >
              <Text style={styles.primaryBtnText}>
                {status === "undetermined" || permission.state?.canAskAgain ? "Bildirimlere izin ver" : "Sistem ayarlarını aç"}
              </Text>
            </Pressable>
          )}

          {!realDevice ? (
            <Text style={styles.note}>Simülatör ve emülatörlerde anlık bildirim alınamaz; gerçek telefonda çalışır.</Text>
          ) : null}
        </View>
      ) : null}

      <View style={styles.sectionHead}>
        <Text accessibilityRole="header" style={styles.sectionTitle}>
          Bildirim türleri
        </Text>
        {prefsQ.data ? (
          <Pressable
            accessibilityRole="button"
            disabled={prefsMut.isPending}
            hitSlop={8}
            onPress={() => setAll(enabledCount === 0)}
            style={({ pressed }) => pressed && styles.pressed}
          >
            <Text style={styles.sectionAction}>{enabledCount === 0 ? "Tümünü aç" : "Tümünü kapat"}</Text>
          </Pressable>
        ) : null}
      </View>

      {prefsQ.isLoading ? (
        <LoadingBlock />
      ) : prefsQ.isError ? (
        <ErrorState message={prefsQ.error.message} onRetry={() => void prefsQ.refetch()} />
      ) : (
        <View style={styles.listCard}>
          {categories.map((item, index) => {
            const meta = TOPIC_META[item.key];
            const tone = accents[meta.accent];
            const value = prefsQ.data?.[item.key] ?? true;
            return (
              <View key={item.key} style={[styles.prefRow, index > 0 && styles.prefDivider]}>
                <View style={[styles.prefIcon, { backgroundColor: tone.bg }]}>
                  <meta.icon color={tone.fg} size={19} strokeWidth={2.1} />
                </View>
                <View style={styles.prefCopy}>
                  <Text style={styles.prefLabel}>{item.label}</Text>
                  <Text style={styles.prefText}>{item.description}</Text>
                </View>
                <Switch
                  accessibilityLabel={item.label}
                  ios_backgroundColor={colors.border}
                  onValueChange={(next) => toggle(item.key, next)}
                  thumbColor={Platform.OS === "android" ? "#ffffff" : undefined}
                  trackColor={{ false: colors.border, true: colors.primary }}
                  value={value}
                />
              </View>
            );
          })}
        </View>
      )}

      <Text style={styles.note}>
        Kapattığınız türler telefonunuza bildirim olarak gönderilmez. Tercihler hesabınıza kaydedilir; giriş yaptığınız
        tüm cihazlarda geçerlidir.
      </Text>

      {canSendTest ? (
        <Pressable
          accessibilityRole="button"
          disabled={testMut.isPending}
          onPress={() => testMut.mutate()}
          style={({ pressed }) => [styles.secondaryBtn, (pressed || testMut.isPending) && styles.pressed]}
        >
          {testMut.isPending ? <ActivityIndicator color={colors.accent} size="small" /> : <Send color={colors.accent} size={17} strokeWidth={2.1} />}
          <Text style={styles.secondaryBtnText}>Test bildirimi gönder</Text>
        </Pressable>
      ) : null}
    </PageSheet>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.8 },
  card: {
    gap: 14,
    padding: 16,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface
  },
  deviceTop: { flexDirection: "row", gap: 14 },
  deviceIcon: { width: 48, height: 48, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  deviceCopy: { flex: 1, gap: 4 },
  deviceTitle: { fontSize: 16, fontWeight: "600", color: colors.text },
  deviceText: { fontSize: 13.5, lineHeight: 19, color: colors.textMuted },
  linkRow: {
    minHeight: 46,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
    borderRadius: radius.md,
    backgroundColor: colors.background
  },
  linkText: { flex: 1, fontSize: 14.5, fontWeight: "600", color: colors.accent },
  primaryBtn: { minHeight: 48, borderRadius: radius.md, alignItems: "center", justifyContent: "center", backgroundColor: colors.primary },
  primaryBtnText: { fontSize: 15, fontWeight: "600", color: "#ffffff" },
  secondaryBtn: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    backgroundColor: colors.surface
  },
  secondaryBtnText: { fontSize: 14.5, fontWeight: "600", color: colors.accent },
  note: { fontSize: 12.5, lineHeight: 18, color: colors.textMuted, paddingHorizontal: 4 },
  sectionHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 4, marginTop: 6 },
  sectionTitle: { fontSize: 12, fontWeight: "600", color: colors.textMuted, textTransform: "uppercase", letterSpacing: 0.5 },
  sectionAction: { fontSize: 13.5, fontWeight: "600", color: colors.accent },
  listCard: {
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    overflow: "hidden"
  },
  prefRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: 13, minHeight: 68 },
  prefDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  prefIcon: { width: 40, height: 40, borderRadius: 13, alignItems: "center", justifyContent: "center" },
  prefCopy: { flex: 1, gap: 2 },
  prefLabel: { fontSize: 15, fontWeight: "600", color: colors.text },
  prefText: { fontSize: 12.5, lineHeight: 17, color: colors.textMuted }
});
