import { StyleSheet, Text, View } from "react-native";
import { homeworkStatusLabel, homeworkStatusTone } from "@/features/homework/homeworkUtils";
import type { HomeworkStatus } from "@/shared/api/types";
import { radius } from "@/shared/theme/colors";

export function HomeworkStatusPill({ status, label }: { status: HomeworkStatus; label?: string }) {
  const tone = homeworkStatusTone(status);
  return (
    <View style={[styles.pill, { backgroundColor: tone.bg }]}>
      <View style={[styles.dot, { backgroundColor: tone.fg }]} />
      <Text numberOfLines={1} style={[styles.text, { color: tone.fg }]}>
        {label ?? homeworkStatusLabel(status)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    alignSelf: "flex-start",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.pill
  },
  dot: { width: 6, height: 6, borderRadius: 3 },
  text: { fontSize: 12, fontWeight: "600", letterSpacing: 0.1 }
});
