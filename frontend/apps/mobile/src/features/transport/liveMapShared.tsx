import { Linking, Pressable, StyleSheet, Text, View } from "react-native";
import type { LiveMapData, LiveMapStop, LiveMapVehicle } from "@/features/transport/liveMapHtml";
import type { ServiceRoutePath } from "@/shared/api/types";
import { colors } from "@/shared/theme/colors";

export type ServiceLiveMapProps = {
  vehicles: (Omit<LiveMapVehicle, "latitude" | "longitude"> & { latitude?: number; longitude?: number })[];
  stops?: (Omit<LiveMapStop, "latitude" | "longitude"> & { latitude?: number; longitude?: number })[];
  focusId?: string;
  /** Rotanın planlanan güzergahı; kesikli çizgiyle gösterilir. */
  plannedPath?: [number, number][];
  height?: number;
  /** Verilirse haritanın altında, konumu telefonun harita uygulamasında açan bağlantı gösterilir. */
  linkLabel?: string;
  emptyText?: string;
};

export const MAP_TILE_URL = process.env.EXPO_PUBLIC_MAP_TILE_URL || undefined;
export const MAP_TILE_ATTRIBUTION = process.env.EXPO_PUBLIC_MAP_TILE_ATTRIBUTION || undefined;

function isPoint<T extends { latitude?: number; longitude?: number }>(value: T): value is T & { latitude: number; longitude: number } {
  return Number.isFinite(value.latitude) && Number.isFinite(value.longitude);
}

export function toMapData({ vehicles, stops, focusId, plannedPath }: ServiceLiveMapProps): LiveMapData {
  return { vehicles: vehicles.filter(isPoint), stops: (stops ?? []).filter(isPoint), focusId, plannedPath };
}

/** Seferin yönüne uyan planlanan güzergah: akşam seferinde dönüş, diğerlerinde gidiş. */
export function plannedPathFor(route: { path?: ServiceRoutePath } | null | undefined, direction?: string) {
  const path = route?.path;
  if (!path) return undefined;
  const leg = direction === "evening" ? (path.return ?? path.outbound) : (path.outbound ?? path.return);
  return leg?.points;
}

export function mapMessage(data: LiveMapData) {
  return JSON.stringify({ type: "ogta-map", data });
}

export function MapPlaceholder({ text }: { text?: string }) {
  return (
    <View style={styles.placeholder}>
      <Text style={styles.placeholderText}>{text ?? "Canlı konum henüz paylaşılmadı."}</Text>
    </View>
  );
}

export function MapLink({ data, label }: { data: LiveMapData; label?: string }) {
  const target = data.vehicles.find((vehicle) => vehicle.id === data.focusId) ?? data.vehicles[0];
  if (!label || !target) return null;
  return (
    <Pressable
      accessibilityRole="link"
      onPress={() => {
        void Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${target.latitude},${target.longitude}`);
      }}
      style={styles.link}
    >
      <Text style={styles.linkText}>{label}</Text>
    </Pressable>
  );
}

export const mapStyles = StyleSheet.create({
  wrap: { gap: 8 },
  frame: { width: "100%", borderRadius: 14, overflow: "hidden", backgroundColor: colors.border }
});

const styles = StyleSheet.create({
  link: { alignSelf: "flex-start", paddingVertical: 6, paddingHorizontal: 10, borderRadius: 999, backgroundColor: colors.accentLight },
  linkText: { color: colors.accent, fontSize: 12, fontWeight: "600" },
  placeholder: {
    minHeight: 120,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
    padding: 16,
    backgroundColor: colors.surface
  },
  placeholderText: { color: colors.textMuted, fontSize: 12, fontWeight: "600", textAlign: "center" }
});
