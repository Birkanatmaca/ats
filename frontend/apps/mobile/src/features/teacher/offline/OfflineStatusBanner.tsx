import { CloudOff, RefreshCw, WifiOff } from "lucide-react-native";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { colors } from "@/shared/theme/colors";
import { useOfflineAttendance } from "./OfflineAttendanceContext";
import { themed } from "@/shared/theme/dynamic";

export function OfflineStatusBanner() {
  const { online, pendingCount, prefetching, cachedLessonCount, syncing, syncNow } = useOfflineAttendance();

  if (online && pendingCount === 0 && !syncing && !prefetching) {
    return null;
  }

  const tone = online ? "pending" : "offline";

  return (
    <View style={[styles.banner, tone === "offline" ? styles.bannerOffline : styles.bannerPending]}>
      <View style={styles.iconWrap}>
        {syncing ? (
          <ActivityIndicator color={tone === "offline" ? "#b45309" : colors.accent} size="small" />
        ) : online ? (
          <RefreshCw color={colors.accent} size={16} strokeWidth={2.2} />
        ) : (
          <WifiOff color={themed("#b45309", "#fbbf24")} size={16} strokeWidth={2.2} />
        )}
      </View>
      <View style={styles.copy}>
        <Text style={[styles.title, tone === "offline" ? styles.titleOffline : styles.titlePending]}>
          {online ? "Senkron bekliyor" : "Çevrimdışı mod"}
        </Text>
        <Text style={styles.body}>
          {online
            ? prefetching
              ? "Bugünkü ders listeleri çevrimdışı kullanım için hazırlanıyor…"
              : pendingCount > 0
                ? `${pendingCount} yoklama sunucuya gönderilmeyi bekliyor.`
                : syncing
                  ? "Kayıtlar senkronize ediliyor…"
                  : "Bağlantı kontrol ediliyor…"
            : cachedLessonCount > 0
              ? `Bağlantı yok. ${cachedLessonCount} ders cihazda hazır; işaretlemeler saklanır.`
              : "Bağlantı yok. Yoklama cihazınızda saklanır; bağlantı gelince otomatik gönderilir."}
        </Text>
      </View>
      {online && pendingCount > 0 && !syncing ? (
        <Pressable onPress={() => void syncNow()} style={styles.action}>
          <CloudOff color={colors.accent} size={14} strokeWidth={2.2} />
          <Text style={styles.actionText}>Gönder</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1
  },
  bannerOffline: {
    backgroundColor: themed("#fffbeb", "rgba(245, 158, 11, 0.14)"),
    borderColor: themed("#fcd34d", "rgba(245, 158, 11, 0.4)")
  },
  bannerPending: {
    backgroundColor: themed("#f0f9ff", "rgba(14, 165, 233, 0.14)"),
    borderColor: themed("#bae6fd", "rgba(14, 165, 233, 0.4)")
  },
  iconWrap: {
    width: 28,
    height: 28,
    alignItems: "center",
    justifyContent: "center"
  },
  copy: { flex: 1, gap: 2 },
  title: { fontSize: 13, fontWeight: "600" },
  titleOffline: { color: themed("#92400e", "#fcd34d") },
  titlePending: { color: themed("#0369a1", "#7dd3fc") },
  body: { fontSize: 12, lineHeight: 17, color: colors.textMuted, fontWeight: "400" },
  action: {
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
    paddingHorizontal: 4
  },
  actionText: { fontSize: 11, fontWeight: "600", color: colors.accent }
});
