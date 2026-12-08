import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { MapPin, PauseCircle, PlayCircle, UserRound } from "lucide-react-native";
import { useState } from "react";
import { ActivityIndicator, Linking, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { formatLiveStatus } from "@/features/transport/formatLiveStatus";
import { plannedPathFor } from "@/features/transport/liveMapShared";
import { ServiceLiveMap } from "@/features/transport/ServiceLiveMap";
import { driverSharingRunsInBackground, useDriverLocationSharing } from "@/features/transport/useDriverLocationSharing";
import { useAuth } from "@/shared/auth/AuthContext";
import { api } from "@/shared/api/client";
import { queryKeys } from "@/shared/api/queryKeys";
import { colors, radius } from "@/shared/theme/colors";
import { ErrorState } from "@/shared/ui/ErrorState";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import { PageSheet } from "@/shared/ui/PageSheet";
import { platformShadow } from "@/shared/ui/platformShadow";
import { SheetStats } from "@/shared/ui/SheetStats";
import { TabletColumns } from "@/shared/ui/TabletColumns";
import { useResponsiveLayout } from "@/shared/ui/useResponsiveLayout";
import { directionLabels, startDriverSharingForRoute, suggestDriverRoute } from "./driverApi";
import { DriverStopList } from "./DriverStopList";

function formatSeenAt(value?: string) {
  if (!value) return "Henüz konum paylaşılmadı";
  return new Intl.DateTimeFormat("tr-TR", { dateStyle: "short", timeStyle: "short" }).format(new Date(value));
}

function formatLocation(latitude?: number, longitude?: number) {
  if (typeof latitude !== "number" || typeof longitude !== "number") return null;
  return `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
}

export function DriverTrackingScreen() {
  const { session } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { isTablet, gutter } = useResponsiveLayout();
  const queryClient = useQueryClient();
  const sessionQ = useQuery({
    queryKey: queryKeys.driverSession,
    queryFn: () => api.driverSession(),
    refetchInterval: (query) => {
      const data = query.state.data;
      const sharing = data?.isSharing || data?.staff.sharingStatus === "active";
      return sharing ? 12_000 : false;
    }
  });

  const startMut = useMutation({
    mutationFn: (routeId?: string) => startDriverSharingForRoute(routeId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.driverSession });
      await queryClient.invalidateQueries({ queryKey: queryKeys.serviceRoutes });
    }
  });

  const stopMut = useMutation({
    mutationFn: () => api.stopDriverSharing(),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.driverSession });
      await queryClient.invalidateQueries({ queryKey: queryKeys.serviceRoutes });
    }
  });

  const summary = sessionQ.data;
  const activeTrip = summary?.activeTrip;
  const lastLocation = activeTrip?.lastLocation;
  const routes = summary?.routes ?? [];
  // Birden fazla rota (ör. sabah + akşam) varsa şoför başlatmadan önce seçer; varsayılan saate göre önerilir.
  const [pickedRouteId, setPickedRouteId] = useState<string | undefined>();
  const selectedRoute = routes.find((item) => item.id === pickedRouteId) ?? suggestDriverRoute(routes);
  const route = routes.find((item) => item.id === activeTrip?.routeId) ?? selectedRoute;
  const showRoutePicker = routes.length > 1 && !activeTrip;
  const sharingActive = summary?.isSharing ?? summary?.staff.sharingStatus === "active";
  const busy = startMut.isPending || stopMut.isPending;
  const locationShare = useDriverLocationSharing(summary ? sharingActive : undefined, activeTrip?.id);

  // Başlıkta rota, alt satırda araç ve şoför adı durur.
  const driverName = session?.principal.name ?? summary?.staff.fullName;
  const title = activeTrip?.routeName ?? route?.name ?? "Şoför";
  const subtitle = route
    ? [route.vehiclePlate || "Araç yok", driverName].filter(Boolean).join(" · ")
    : summary
      ? "Rota atanmadı"
      : "Konum paylaşımı ve servis takibi";
  const stopCount = route?.stops?.length ?? 0;
  const studentCount = (route?.assignments ?? []).filter((item) => item.status === "active").length;
  const actionDisabled = busy || sessionQ.isLoading || sessionQ.isError;
  // Başlat/durdur düğmesi ekranın altında sabit durur; içerik onun altında kalmasın diye boşluk bırakılır.
  const actionBottom = insets.bottom + (isTablet ? 24 : 16);

  async function toggleSharing() {
    if (sharingActive) {
      await stopMut.mutateAsync();
      return;
    }
    // Hata mesajı startMut.isError ile kartta gösterilir.
    await startMut.mutateAsync(routes.length > 1 ? selectedRoute?.id : undefined).catch(() => undefined);
  }

  return (
    <View style={styles.root}>
      <PageSheet
        header={
          summary ? (
            <SheetStats
              items={[
                { label: "durak", value: stopCount },
                { label: "öğrenci", value: studentCount },
                { label: "paylaşım", value: sharingActive ? "Açık" : "Kapalı", alert: sharingActive }
              ]}
            />
          ) : undefined
        }
        layout="tab"
        refreshing={sessionQ.isRefetching}
        subtitle={subtitle}
        title={title}
        trailing={
          <Pressable
            accessibilityHint="Şifre değiştirme ve çıkış"
            accessibilityLabel="Profil ve hesap güvenliği"
            accessibilityRole="button"
            hitSlop={8}
            onPress={() => router.push("/(app)/driver/profile" as never)}
            style={({ pressed }) => [styles.barBtn, pressed && styles.pressed]}
          >
            <UserRound color="#ffffff" size={21} strokeWidth={2.3} />
          </Pressable>
        }
        onRefresh={() => {
          void sessionQ.refetch();
        }}
      >
        {sessionQ.isError ? <ErrorState message="Şoför bilgisi alınamadı." onRetry={() => void sessionQ.refetch()} /> : null}
        {sessionQ.isLoading ? <LoadingBlock /> : null}

        <TabletColumns>
          <View style={styles.card}>
            <View style={styles.routeHead}>
              <View style={[styles.statusDot, sharingActive && styles.statusDotActive]} />
              <View style={styles.routeCopy}>
                <Text style={styles.routeTitle}>{sharingActive ? "Konum paylaşımı aktif" : "Konum paylaşımı kapalı"}</Text>
                <Text style={styles.routeMeta}>
                  {formatLocation(lastLocation?.latitude, lastLocation?.longitude) ?? formatSeenAt(summary?.lastSeenAt)}
                </Text>
              </View>
              <MapPin color={colors.accent} size={18} strokeWidth={2.4} />
            </View>

            {activeTrip ? (
              <View style={styles.tripMeta}>
                <Text style={styles.tripMetaText}>Canlı oturum {activeTrip.id.slice(0, 8)}</Text>
                <Text style={styles.tripMetaText}>{formatSeenAt(activeTrip.startedAt)}</Text>
              </View>
            ) : null}

            {sharingActive && activeTrip?.liveStatus ? (
              <Text style={styles.liveStatus}>{formatLiveStatus(activeTrip.liveStatus)}</Text>
            ) : null}

            {sharingActive ? (
              <ServiceLiveMap
                emptyText="İlk konum bekleniyor…"
                linkLabel="Son konumu haritada aç"
                plannedPath={plannedPathFor(route, activeTrip?.direction)}
                vehicles={[
                  {
                    id: activeTrip?.id ?? "driver",
                    latitude: lastLocation?.latitude,
                    longitude: lastLocation?.longitude,
                    headingDegrees: lastLocation?.headingDegrees,
                    label: route?.vehiclePlate
                  }
                ]}
              />
            ) : null}

            {sharingActive ? (
              <Text style={styles.shareMeta}>
                {driverSharingRunsInBackground
                  ? "Telefonu kilitleseniz ya da başka uygulamaya geçseniz de paylaşım sürer. Sefer bitince takibi durdurun."
                  : "Tarayıcıda paylaşım yalnızca bu sayfa açıkken sürer. Kesintisiz takip için mobil uygulamayı kullanın."}
              </Text>
            ) : null}

            {startMut.isError ? (
              <Text style={styles.shareError}>Servis başlatılamadı. Rota seçimini kontrol edip tekrar deneyin.</Text>
            ) : null}
            {locationShare.error ? <Text style={styles.shareError}>{locationShare.error}</Text> : null}
            {locationShare.permissionDenied && driverSharingRunsInBackground ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => void Linking.openSettings()}
                style={({ pressed }) => [styles.settingsButton, pressed && styles.pressed]}
              >
                <Text style={styles.settingsButtonText}>Ayarlardan konum iznini aç</Text>
              </Pressable>
            ) : null}
            {locationShare.lastSentAt ? (
              <Text style={styles.shareMeta}>Son GPS gönderimi: {formatSeenAt(locationShare.lastSentAt)}</Text>
            ) : null}

            {showRoutePicker ? (
              <View style={styles.pickerWrap}>
                <Text style={styles.sectionLabel}>Başlatılacak rota</Text>
                {routes.map((item) => {
                  const selected = item.id === selectedRoute?.id;
                  return (
                    <Pressable
                      key={item.id}
                      accessibilityRole="radio"
                      accessibilityState={{ selected }}
                      disabled={busy}
                      onPress={() => setPickedRouteId(item.id)}
                      style={({ pressed }) => [styles.pickerRow, selected && styles.pickerRowSelected, pressed && styles.pressed]}
                    >
                      <View style={[styles.pickerRadio, selected && styles.pickerRadioSelected]} />
                      <View style={styles.pickerCopy}>
                        <Text style={styles.pickerName}>{item.name}</Text>
                        <Text style={styles.pickerMeta}>
                          {directionLabels[item.direction] ?? item.direction} · {item.vehiclePlate || "Araç yok"} ·{" "}
                          {item.stops?.length ?? 0} durak
                        </Text>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
          </View>

          {route ? (
            <View style={styles.card}>
              <Text accessibilityRole="header" style={styles.sectionLabel}>
                {sharingActive ? "Duraklar ve öğrenciler" : "Duraklar"}
              </Text>
              <DriverStopList route={route} tripId={sharingActive ? activeTrip?.id : undefined} highlight={sharingActive} />
            </View>
          ) : null}
        </TabletColumns>

        {/* Sabit başlat/durdur düğmesinin altında içerik kalmasın. Telefonda "tab" düzeninin alt boşluğu bunu zaten karşılar. */}
        {isTablet ? <View style={{ height: ACTION_HEIGHT + 8 }} /> : null}
      </PageSheet>

      <View pointerEvents="box-none" style={[styles.actionDock, { bottom: actionBottom, paddingHorizontal: gutter }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: actionDisabled, busy }}
          disabled={actionDisabled}
          onPress={() => {
            void toggleSharing();
          }}
          style={({ pressed }) => [
            styles.action,
            isTablet && styles.actionTablet,
            sharingActive && styles.actionActive,
            platformShadow(sharingActive ? "0 10px 24px rgba(229,72,77,0.36)" : "0 10px 24px rgba(29,78,216,0.36)", {
              shadowColor: sharingActive ? colors.danger : colors.primary,
              shadowOffset: { width: 0, height: 8 },
              shadowOpacity: 0.32,
              shadowRadius: 14,
              elevation: 8
            }),
            pressed && !busy ? styles.actionPressed : null,
            actionDisabled && styles.actionDisabled
          ]}
        >
          {busy ? (
            <ActivityIndicator color="#fff" />
          ) : sharingActive ? (
            <PauseCircle color="#fff" size={26} strokeWidth={2.2} />
          ) : (
            <PlayCircle color="#fff" size={26} strokeWidth={2.2} />
          )}
          <Text style={styles.actionText}>{sharingActive ? "Konum takibini durdur" : "Konum takibini başlat"}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const ACTION_HEIGHT = 68;

const styles = StyleSheet.create({
  root: { flex: 1 },
  pressed: { opacity: 0.8 },
  barBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.18)"
  },
  card: {
    gap: 10,
    padding: 16,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border
  },
  sectionLabel: { color: colors.textMuted, fontSize: 12, fontWeight: "700", letterSpacing: 0.5, textTransform: "uppercase" },
  routeHead: { flexDirection: "row", alignItems: "center", gap: 12 },
  statusDot: { width: 12, height: 12, borderRadius: 6, backgroundColor: colors.textMuted },
  statusDotActive: { backgroundColor: colors.success },
  routeCopy: { flex: 1, gap: 2 },
  routeTitle: { color: colors.text, fontSize: 16, fontWeight: "700" },
  routeMeta: { color: colors.textMuted, fontSize: 12.5, fontWeight: "600" },
  tripMeta: { flexDirection: "row", justifyContent: "space-between", gap: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.border },
  tripMetaText: { color: colors.textMuted, flex: 1, fontSize: 12, fontWeight: "600" },
  liveStatus: { color: colors.success, fontSize: 12.5, fontWeight: "600" },
  shareError: { color: colors.danger, fontSize: 12.5, fontWeight: "600" },
  settingsButton: {
    alignSelf: "flex-start",
    minHeight: 40,
    justifyContent: "center",
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.primaryBorder
  },
  settingsButtonText: { color: colors.primaryText, fontSize: 13, fontWeight: "700" },
  shareMeta: { color: colors.textMuted, fontSize: 12, fontWeight: "500" },
  pickerWrap: { gap: 8, paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.border },
  pickerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 48,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border
  },
  pickerRowSelected: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  pickerRadio: { width: 16, height: 16, borderRadius: 8, borderWidth: 2, borderColor: colors.textMuted },
  pickerRadioSelected: { borderColor: colors.primary, backgroundColor: colors.primary },
  pickerCopy: { flex: 1, gap: 2 },
  pickerName: { color: colors.text, fontSize: 14, fontWeight: "700" },
  pickerMeta: { color: colors.textMuted, fontSize: 12, fontWeight: "600" },
  actionDock: { position: "absolute", left: 0, right: 0, alignItems: "center" },
  action: {
    width: "100%",
    minHeight: ACTION_HEIGHT,
    borderRadius: ACTION_HEIGHT / 2,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    paddingHorizontal: 24,
    backgroundColor: colors.primary
  },
  actionTablet: { maxWidth: 520 },
  actionActive: { backgroundColor: colors.danger },
  actionPressed: { transform: [{ scale: 0.98 }] },
  actionDisabled: { opacity: 0.7 },
  actionText: { color: "#fff", fontSize: 18, fontWeight: "700", textAlign: "center" }
});
