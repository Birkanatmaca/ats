import { MapPin } from "lucide-react-native";
import { StyleSheet, Text, View } from "react-native";
import type { LessonMoment } from "@/features/homework/homeworkUtils";
import type { Lesson } from "@/shared/api/types";
import { colors, radius, roleColors } from "@/shared/theme/colors";

type Props = {
  lesson: Lesson;
  /** Bugünün dersleri için: geçti / sürüyor / sırada */
  moment?: LessonMoment;
  /** Süren ya da sıradaki ders olarak vurgula */
  focused?: boolean;
};

export function StudentLessonRow({ lesson, moment, focused }: Props) {
  const past = moment === "past";
  const badge = focused ? (moment === "current" ? "Şimdi" : "Sıradaki") : null;

  return (
    <View style={[styles.row, focused && styles.rowFocused, past && styles.rowPast]}>
      <View style={[styles.time, focused && styles.timeFocused]}>
        <Text style={[styles.timeStart, focused && styles.timeTextFocused]}>{lesson.startTime}</Text>
        <Text style={[styles.timeEnd, focused && styles.timeTextFocused]}>{lesson.endTime}</Text>
      </View>
      <View style={styles.copy}>
        <View style={styles.titleRow}>
          <Text numberOfLines={1} style={styles.subject}>
            {lesson.subjectName}
          </Text>
          {badge ? (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{badge}</Text>
            </View>
          ) : null}
        </View>
        <Text numberOfLines={1} style={styles.teacher}>
          {lesson.teacherName || "Öğretmen atanmadı"}
        </Text>
        {lesson.room ? (
          <View style={styles.roomRow}>
            <MapPin color={colors.textMuted} size={12} strokeWidth={2.2} />
            <Text numberOfLines={1} style={styles.room}>
              {lesson.room}
            </Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 10,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border,
    minHeight: 64
  },
  rowFocused: { backgroundColor: roleColors.student.soft, borderColor: roleColors.student.main },
  rowPast: { opacity: 0.55 },
  time: {
    width: 62,
    paddingVertical: 8,
    borderRadius: 12,
    alignItems: "center",
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border
  },
  timeFocused: { backgroundColor: roleColors.student.main, borderColor: roleColors.student.main },
  timeStart: { fontSize: 15, fontWeight: "700", color: colors.text },
  timeEnd: { fontSize: 11, fontWeight: "600", color: colors.textMuted },
  timeTextFocused: { color: colors.text },
  copy: { flex: 1, minWidth: 0, gap: 2 },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  subject: { flexShrink: 1, fontSize: 16, fontWeight: "600", color: colors.text },
  teacher: { fontSize: 13, color: colors.textSecondary, fontWeight: "400" },
  roomRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  room: { fontSize: 12, color: colors.textMuted, fontWeight: "400" },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.pill,
    backgroundColor: roleColors.student.main
  },
  badgeText: { fontSize: 11, fontWeight: "700", color: colors.text }
});
