import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useGuardian } from "@/features/guardian/GuardianContext";
import { colors, radius, roleColors } from "@/shared/theme/colors";

function initials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toLocaleUpperCase("tr-TR") ?? "")
    .join("");
}

/** Birden çok çocuğu olan veliler için çocuk seçici. Tek çocukta görünmez. */
export function ChildSelector() {
  const { children, selectedChildId, setSelectedChildId } = useGuardian();
  if (children.length <= 1) return null;

  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.row} contentContainerStyle={styles.content}>
      {children.map((child) => {
        const active = child.id === selectedChildId;
        return (
          <Pressable
            key={child.id}
            accessibilityLabel={`${child.fullName}, ${child.className}`}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            onPress={() => setSelectedChildId(child.id)}
            style={[styles.chip, active && styles.chipActive]}
          >
            <View style={[styles.avatar, active && styles.avatarActive]}>
              <Text style={[styles.avatarText, active && styles.avatarTextActive]}>{initials(child.fullName)}</Text>
            </View>
            <View>
              <Text style={[styles.chipText, active && styles.chipTextActive]}>{child.fullName}</Text>
              <Text style={[styles.chipMeta, active && styles.chipMetaActive]}>{child.className}</Text>
            </View>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { flexGrow: 0 },
  content: { gap: 8 },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 52,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.pill,
    paddingLeft: 6,
    paddingRight: 16
  },
  chipActive: { backgroundColor: roleColors.guardian.main, borderColor: roleColors.guardian.main },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: roleColors.guardian.soft
  },
  avatarActive: { backgroundColor: "rgba(255,255,255,0.22)" },
  avatarText: { fontSize: 13, fontWeight: "700", color: roleColors.guardian.main },
  avatarTextActive: { color: "#ffffff" },
  chipText: { fontWeight: "600", fontSize: 14, color: colors.text },
  chipTextActive: { color: "#ffffff" },
  chipMeta: { fontSize: 11, color: colors.textMuted },
  chipMetaActive: { color: "rgba(255,255,255,0.85)" }
});
