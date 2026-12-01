import { CalendarClock, ChevronRight } from "lucide-react-native";
import { Pressable, StyleSheet, Text, View, type ViewStyle } from "react-native";
import { HomeworkStatusPill } from "@/features/homework/HomeworkStatusPill";
import {
  dueRelativeLabel,
  formatDueDate,
  formatScore,
  homeworkStatusTone
} from "@/features/homework/homeworkUtils";
import type { StudentHomeworkItem } from "@/shared/api/types";
import { colors, radius } from "@/shared/theme/colors";

type Props = {
  item: StudentHomeworkItem;
  onPress?: () => void;
  style?: ViewStyle;
};

/** Öğrenci ve veli listelerinde kullanılan ödev kartı. */
export function HomeworkCard({ item, onPress, style }: Props) {
  const { assignment, status, submission } = item;
  const tone = homeworkStatusTone(status);
  const open = status === "pending" || status === "overdue";
  const relative = open ? dueRelativeLabel(assignment.dueDate) : "";
  const hasScore = status === "graded" && submission?.score !== undefined && submission?.score !== null;

  return (
    <Pressable
      accessibilityLabel={`${assignment.course}, ${assignment.title}`}
      accessibilityRole="button"
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => [styles.card, style, pressed && styles.pressed]}
    >
      <View style={[styles.stripe, { backgroundColor: tone.fg }]} />
      <View style={styles.body}>
        <View style={styles.topRow}>
          <Text numberOfLines={1} style={styles.course}>
            {assignment.course || "Ödev"}
          </Text>
          <HomeworkStatusPill status={status} />
        </View>

        <Text numberOfLines={2} style={styles.title}>
          {assignment.title}
        </Text>

        <View style={styles.metaRow}>
          <CalendarClock color={open ? tone.fg : colors.textMuted} size={14} strokeWidth={2.2} />
          <Text numberOfLines={1} style={[styles.meta, open && { color: tone.fg, fontWeight: "600" }]}>
            Son teslim {formatDueDate(assignment.dueDate)}
            {relative ? ` · ${relative}` : ""}
          </Text>
          {submission?.late ? (
            <View style={styles.lateTag}>
              <Text style={styles.lateTagText}>Geç teslim</Text>
            </View>
          ) : null}
        </View>

        {hasScore || (status === "graded" && submission?.feedback) ? (
          <View style={styles.gradeRow}>
            {hasScore ? (
              <View style={styles.scoreBadge}>
                <Text style={styles.scoreValue}>{formatScore(submission?.score)}</Text>
                <Text style={styles.scoreMax}>/100</Text>
              </View>
            ) : null}
            {submission?.feedback ? (
              <Text numberOfLines={2} style={styles.feedback}>
                {submission.feedback}
              </Text>
            ) : null}
          </View>
        ) : null}
      </View>
      {onPress ? <ChevronRight color={colors.textMuted} size={18} strokeWidth={2.2} style={styles.chevron} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden",
    minHeight: 96
  },
  pressed: { opacity: 0.9, backgroundColor: colors.surfaceAlt },
  stripe: { width: 5 },
  body: { flex: 1, minWidth: 0, paddingVertical: 14, paddingLeft: 14, paddingRight: 6, gap: 8 },
  topRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  course: {
    flexShrink: 1,
    fontSize: 12,
    fontWeight: "600",
    color: colors.textMuted,
    letterSpacing: 0.4,
    textTransform: "uppercase"
  },
  title: { fontSize: 16, fontWeight: "600", color: colors.text, letterSpacing: -0.2, lineHeight: 21 },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" },
  meta: { fontSize: 13, color: colors.textMuted, fontWeight: "400" },
  lateTag: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.pill,
    backgroundColor: colors.dangerSoft
  },
  lateTagText: { fontSize: 11, fontWeight: "600", color: colors.danger },
  gradeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 10,
    borderRadius: radius.md,
    backgroundColor: colors.successSoft
  },
  scoreBadge: { flexDirection: "row", alignItems: "baseline" },
  scoreValue: { fontSize: 20, fontWeight: "700", color: colors.success },
  scoreMax: { fontSize: 11, fontWeight: "600", color: colors.success },
  feedback: { flex: 1, fontSize: 13, color: colors.textSecondary, lineHeight: 18 },
  chevron: { alignSelf: "center", marginRight: 10 }
});
