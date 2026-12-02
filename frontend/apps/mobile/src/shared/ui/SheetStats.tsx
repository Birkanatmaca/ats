import { StyleSheet, Text, View } from "react-native";
import { radius } from "@/shared/theme/colors";

export type SheetStat = {
  label: string;
  value: string | number;
  /** Dikkat isteyen değer (ör. gecikmiş ödev): yanında küçük bir nokta çıkar. */
  alert?: boolean;
};

/** PageSheet başlığının altında, renkli alanda duran özet sayılar. */
export function SheetStats({ items }: { items: SheetStat[] }) {
  return (
    <View style={styles.row}>
      {items.map((item, index) => (
        <View key={item.label} accessibilityLabel={`${item.label}: ${item.value}`} accessible style={[styles.stat, index > 0 && styles.divider]}>
          <View style={styles.valueRow}>
            <Text adjustsFontSizeToFit numberOfLines={1} style={styles.value}>
              {item.value}
            </Text>
            {item.alert ? <View style={styles.dot} /> : null}
          </View>
          <Text numberOfLines={1} style={styles.label}>
            {item.label}
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", paddingVertical: 12, borderRadius: radius.lg, backgroundColor: "rgba(255,255,255,0.14)" },
  stat: { flex: 1, minWidth: 0, alignItems: "center", gap: 2, paddingHorizontal: 8 },
  divider: { borderLeftWidth: 1, borderLeftColor: "rgba(255,255,255,0.24)" },
  valueRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  value: { fontSize: 22, fontWeight: "700", color: "#ffffff", letterSpacing: -0.3 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: "#ffd166" },
  label: { fontSize: 12.5, fontWeight: "500", color: "rgba(255,255,255,0.88)" }
});
