import { Monitor, Moon, Sun } from "lucide-react-native";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors, radius } from "./colors";
import { themeSwitchSupported, useThemePreference, type ThemePreference } from "./themePreference";

const options: { value: ThemePreference; label: string; Icon: typeof Sun }[] = [
  { value: "system", label: "Sistem", Icon: Monitor },
  { value: "light", label: "Açık", Icon: Sun },
  { value: "dark", label: "Koyu", Icon: Moon }
];

export function ThemeSwitchCard() {
  const { preference, setPreference } = useThemePreference();
  if (!themeSwitchSupported) {
    return null;
  }
  return (
    <View style={styles.card}>
      <Text style={styles.title}>Görünüm</Text>
      <View accessibilityRole="radiogroup" style={styles.segments}>
        {options.map(({ value, label, Icon }) => {
          const selected = preference === value;
          return (
            <Pressable
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              key={value}
              onPress={() => setPreference(value)}
              style={[styles.segment, selected && styles.segmentSelected]}
            >
              <Icon color={selected ? colors.primaryText : colors.textMuted} size={16} strokeWidth={2} />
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
  title: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "600"
  },
  segments: {
    backgroundColor: colors.background,
    borderRadius: radius.md,
    flexDirection: "row",
    gap: 4,
    padding: 4
  },
  segment: {
    alignItems: "center",
    borderRadius: radius.sm,
    flex: 1,
    flexDirection: "row",
    gap: 6,
    justifyContent: "center",
    minHeight: 44
  },
  segmentSelected: {
    backgroundColor: colors.surface
  },
  segmentLabel: {
    color: colors.textMuted,
    fontSize: 14,
    fontWeight: "500"
  },
  segmentLabelSelected: {
    color: colors.primaryText,
    fontWeight: "600"
  }
});
