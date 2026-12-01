import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors, radius } from "@/shared/theme/colors";
import { chooseTextSize, useTextSize, type TextSize } from "./textSize";

const options: { value: TextSize; label: string; sample: number }[] = [
  { value: "normal", label: "Normal", sample: 15 },
  { value: "large", label: "Büyük", sample: 19 }
];

/** Ayarlar: yazı boyutu seçimi (Normal / Büyük). */
export function TextSizeCard() {
  const size = useTextSize();
  return (
    <View style={styles.card}>
      <Text style={styles.title}>Yazı boyutu</Text>
      <View accessibilityRole="radiogroup" style={styles.segments}>
        {options.map(({ value, label, sample }) => {
          const selected = size === value;
          return (
            <Pressable
              accessibilityLabel={`Yazı boyutu: ${label}`}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              key={value}
              onPress={() => chooseTextSize(value)}
              style={[styles.segment, selected && styles.segmentSelected]}
            >
              {/* Örnek harf ölçeklenmez: iki seçenek arasındaki farkı gösterir. */}
              <View style={styles.sampleWrap}>
                <View style={[styles.sampleBar, { width: sample, height: sample * 0.16 }, selected && styles.sampleBarSelected]} />
              </View>
              <Text style={[styles.segmentLabel, selected && styles.segmentLabelSelected]}>{label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.lg,
    borderWidth: 1,
    gap: 12,
    padding: 16
  },
  title: { color: colors.text, fontSize: 15, fontWeight: "600" },
  segments: { backgroundColor: colors.background, borderRadius: radius.md, flexDirection: "row", gap: 4, padding: 4 },
  segment: {
    alignItems: "center",
    borderRadius: radius.sm,
    flex: 1,
    flexDirection: "row",
    gap: 8,
    justifyContent: "center",
    minHeight: 44
  },
  segmentSelected: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  sampleWrap: { width: 20, alignItems: "center" },
  sampleBar: { borderRadius: 2, backgroundColor: colors.textMuted },
  sampleBarSelected: { backgroundColor: colors.primary },
  segmentLabel: { color: colors.textMuted, fontSize: 14, fontWeight: "500" },
  segmentLabelSelected: { color: colors.primaryText, fontWeight: "600" }
});
