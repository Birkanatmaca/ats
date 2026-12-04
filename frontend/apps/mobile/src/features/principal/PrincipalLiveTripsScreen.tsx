import { useQuery } from "@tanstack/react-query";
import { Bus, Radio } from "lucide-react-native";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { formatLiveStatus } from "@/features/transport/formatLiveStatus";
import { plannedPathFor } from "@/features/transport/liveMapShared";
import { ServiceLiveMap } from "@/features/transport/ServiceLiveMap";
import { api } from "@/shared/api/client";
import { queryKeys } from "@/shared/api/queryKeys";
import { accents, colors, radius } from "@/shared/theme/colors";
import { ErrorState } from "@/shared/ui/ErrorState";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import { PageSheet } from "@/shared/ui/PageSheet";

const LIVE_POLL_MS = 12_000;

function directionLabel(value: string) {
  if (value === "evening") return "Akşam";
  if (value === "both") return "Sabah/Akşam";
  return "Sabah";
}

export function PrincipalLiveTripsScreen() {
  const tripsQ = useQuery({
    queryKey: queryKeys.activeServiceTrips,
    queryFn: () => api.activeServiceTrips(),
    refetchInterval: LIVE_POLL_MS
  });

  // Planlanan güzergah rota kaydında durur; odaklanılan seferin çizgisi haritada gösterilir.
  const routesQ = useQuery({ queryKey: queryKeys.serviceRoutes, queryFn: () => api.serviceRoutes() });
  const trips = tripsQ.data ?? [];
  const [focusId, setFocusId] = useState<string | undefined>(undefined);
  const located = trips.filter((trip) => trip.lastLocation);
  const activeFocus = located.some((trip) => trip.id === focusId) ? focusId : undefined;
  const plannedTrip = located.find((trip) => trip.id === activeFocus) ?? (located.length === 1 ? located[0] : undefined);

  return (
    <PageSheet
      header={
        <View accessibilityLabel={`${trips.length} aktif sefer`} accessible style={styles.liveBar}>
          <Radio color="#ffffff" size={18} strokeWidth={2.2} />
          <View style={styles.liveCopy}>
            <Text style={styles.liveTitle}>{trips.length} aktif sefer</Text>
            <Text style={styles.liveHint}>Konumlar yaklaşık 15 saniyede bir güncellenir.</Text>
          </View>
        </View>
      }
      layout="stack"
      refreshing={tripsQ.isRefetching}
      subtitle="Aktif servis konumları"
      title="Canlı seferler"
      onRefresh={() => {
        void tripsQ.refetch();
      }}
    >
      {tripsQ.isError ? <ErrorState message="Canlı seferler alınamadı." onRetry={() => void tripsQ.refetch()} /> : null}
      {tripsQ.isLoading ? <LoadingBlock /> : null}

      {trips.length === 0 && !tripsQ.isLoading ? (
        <View style={styles.empty}>
          <View style={styles.emptyIcon}>
            <Bus color={accents.blue.fg} size={22} strokeWidth={2.1} />
          </View>
          <Text style={styles.emptyTitle}>Şu an canlı sefer yok</Text>
          <Text style={styles.emptyCopy}>Şoför konum paylaşımını başlattığında burada görünür.</Text>
        </View>
      ) : null}

      {trips.length > 0 ? (
        <ServiceLiveMap
          emptyText="Seferler başladı, ilk konumlar bekleniyor…"
          focusId={activeFocus}
          plannedPath={plannedTrip ? plannedPathFor(routesQ.data?.find((route) => route.id === plannedTrip.routeId), plannedTrip.direction) : undefined}
          height={320}
          vehicles={located.map((trip) => ({
            id: trip.id,
            latitude: trip.lastLocation?.latitude,
            longitude: trip.lastLocation?.longitude,
            headingDegrees: trip.lastLocation?.headingDegrees,
            label: trip.routeName ?? trip.driverName,
            stale: trip.liveStatus?.locationStale
          }))}
        />
      ) : null}

      {trips.map((trip) => {
        const focused = activeFocus === trip.id;
        return (
          <Pressable
            key={trip.id}
            accessibilityHint="Haritada bu servise odaklanır"
            accessibilityRole="button"
            accessibilityState={{ selected: focused }}
            disabled={!trip.lastLocation}
            onPress={() => setFocusId(focused ? undefined : trip.id)}
            style={[styles.tripCard, focused && styles.tripCardFocused]}
          >
            <View style={styles.tripHead}>
              <Text style={styles.tripTitle}>{trip.routeName ?? "Servis rotası"}</Text>
              <Text style={styles.tripMeta}>
                {trip.driverName ?? "Şoför"} · {directionLabel(trip.direction)}
              </Text>
            </View>
            <Text style={styles.liveStatus}>{formatLiveStatus(trip.liveStatus)}</Text>
            <Text style={styles.tripHint}>
              {!trip.lastLocation ? "Konum bekleniyor" : focused ? "Haritada gösteriliyor · tüm servisler için tekrar dokunun" : "Haritada göstermek için dokunun"}
            </Text>
          </Pressable>
        );
      })}
    </PageSheet>
  );
}

const styles = StyleSheet.create({
  tripCardFocused: { borderColor: accents.blue.fg, borderWidth: 2 },
  tripHint: { fontSize: 12, fontWeight: "600", color: colors.textMuted },
  liveBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: radius.lg,
    backgroundColor: "rgba(255,255,255,0.14)"
  },
  liveCopy: { flex: 1, minWidth: 0, gap: 2 },
  liveTitle: { fontSize: 17, fontWeight: "700", color: "#ffffff" },
  liveHint: { fontSize: 12.5, color: "rgba(255,255,255,0.88)" },
  empty: {
    alignItems: "center",
    gap: 8,
    paddingVertical: 28,
    paddingHorizontal: 24,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface
  },
  emptyIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: accents.blue.bg
  },
  emptyTitle: { fontSize: 16, fontWeight: "600", color: colors.text, textAlign: "center" },
  emptyCopy: { fontSize: 13.5, lineHeight: 19, color: colors.textMuted, textAlign: "center" },
  tripCard: {
    gap: 10,
    padding: 14,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface
  },
  tripHead: { gap: 2 },
  tripTitle: { fontSize: 15, lineHeight: 20, fontWeight: "600", color: colors.text },
  tripMeta: { fontSize: 12.5, color: colors.textMuted },
  liveStatus: { fontSize: 12.5, fontWeight: "600", color: colors.accent }
});
