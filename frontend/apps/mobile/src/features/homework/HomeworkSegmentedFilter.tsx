import { Pressable, StyleSheet, Text, View } from "react-native";
import { homeworkSegments, type HomeworkSegment } from "@/features/homework/homeworkUtils";
import { colors, radius } from "@/shared/theme/colors";

type Props = {
  value: HomeworkSegment;
  counts: Record<HomeworkSegment, number>;
  onChange: (segment: HomeworkSegment) => void;
  /** Kabuk kimlik rengi (seçili sekme) */
  accent?: string;
};

export function HomeworkSegmentedFilter({ value, counts, onChange, accent = colors.primary }: Props) {
  return (
    <View accessibilityRole="tablist" style={styles.track}>
      {homeworkSegments.map((segment) => {
        const active = segment.key === value;
        return (
          <Pressable
            key={segment.key}
            accessibilityLabel={`${segment.label}, ${counts[segment.key]} ödev`}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onPress={() => onChange(segment.key)}
            style={[styles.segment, active && { backgroundColor: accent }]}
          >
            <Text numberOfLines={1} style={[styles.label, active && styles.labelActive]}>
              {segment.label}
            </Text>
            <View style={[styles.count, active && styles.countActive]}>
              <Text style={[styles.countText, active && { color: accent }]}>{counts[segment.key]}</Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: "row",
    gap: 4,
    padding: 4,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border
  },
  segment: {
    flex: 1,
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 6,
    borderRadius: radius.md
  },
  label: { flexShrink: 1, fontSize: 12, fontWeight: "600", color: colors.textSecondary },
  labelActive: { color: "#fff" },
  count: {
    minWidth: 20,
    paddingHorizontal: 5,
    height: 20,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.background
  },
  countActive: { backgroundColor: "#fff" },
  countText: { fontSize: 11, fontWeight: "600", color: colors.textMuted }
});
