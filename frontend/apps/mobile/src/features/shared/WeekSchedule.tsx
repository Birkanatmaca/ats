import { useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { focusLessonId, lessonMoment } from "@/features/homework/homeworkUtils";
import { StudentLessonRow } from "@/features/student/StudentLessonRow";
import type { Lesson } from "@/shared/api/types";
import { colors, radius, roleColors } from "@/shared/theme/colors";
import { EmptyState } from "@/shared/ui/EmptyState";
import { useResponsiveLayout } from "@/shared/ui/useResponsiveLayout";
import { currentWeekday, lessonsForDay, weekdayLabel } from "@/shared/utils/lessonSchedule";

const SHORT_DAYS = ["Paz", "Pzt", "Sal", "Çar", "Per", "Cum", "Cmt"];

type Props = {
  lessons: Lesson[];
  /** Veri hazır değilken boş durum gösterilmez. */
  ready: boolean;
  /** Seçili gün sekmesinin rengi. */
  accent?: string;
  emptyMessage?: string;
};

/** Haftalık ders programı: gün sekmeleri + seçili günün dersleri. Öğrenci ve veli ekranları ortak kullanır. */
export function WeekSchedule({ lessons, ready, accent = roleColors.student.main, emptyMessage }: Props) {
  const { wideColumns, wideColumnWidth } = useResponsiveLayout(8);
  const today = currentWeekday();
  // Hafta içi günler her zaman; hafta sonu yalnızca ders varsa gösterilir.
  const days = useMemo(() => {
    const withLessons = new Set(lessons.map((lesson) => lesson.dayOfWeek));
    return [1, 2, 3, 4, 5, 6, 0].filter((day) => (day >= 1 && day <= 5) || withLessons.has(day));
  }, [lessons]);

  const [picked, setPicked] = useState<number | null>(null);
  const selectedDay = picked !== null && days.includes(picked) ? picked : days.includes(today) ? today : days[0];

  const dayLessons = lessonsForDay(lessons, selectedDay);
  const isToday = selectedDay === today;
  const now = new Date();
  const focusId = isToday ? focusLessonId(dayLessons, now) : null;

  return (
    <>
      <View accessibilityRole="tablist" style={styles.days}>
        {days.map((day) => {
          const active = day === selectedDay;
          const count = lessons.filter((lesson) => lesson.dayOfWeek === day).length;
          return (
            <Pressable
              key={day}
              accessibilityLabel={`${weekdayLabel(day)}, ${count} ders`}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              onPress={() => setPicked(day)}
              style={[styles.day, active && { backgroundColor: accent, borderColor: accent }]}
            >
              <Text style={[styles.dayLabel, active && styles.dayLabelActive]}>{SHORT_DAYS[day]}</Text>
              <Text style={[styles.dayCount, active && styles.dayLabelActive]}>{count} ders</Text>
              {day === today ? <View style={[styles.todayDot, { backgroundColor: active ? "#ffffff" : accent }]} /> : null}
            </Pressable>
          );
        })}
      </View>

      <Text style={styles.heading}>
        {weekdayLabel(selectedDay)}
        {isToday ? " · Bugün" : ""}
      </Text>

      {ready && dayLessons.length === 0 ? (
        <EmptyState
          message={lessons.length === 0 ? (emptyMessage ?? "Ders programı henüz yayınlanmadı.") : "Bu gün için ders görünmüyor."}
          title="Ders yok"
        />
      ) : null}

      <View style={styles.grid}>
        {dayLessons.map((lesson) => (
          <View key={lesson.id} style={wideColumns > 1 ? { width: wideColumnWidth } : styles.full}>
            <StudentLessonRow
              focused={lesson.id === focusId}
              lesson={lesson}
              moment={isToday ? lessonMoment(lesson, now) : undefined}
            />
          </View>
        ))}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  days: { flexDirection: "row", gap: 6 },
  day: {
    flex: 1,
    minHeight: 64,
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border
  },
  dayLabel: { fontSize: 13, fontWeight: "600", color: colors.textSecondary },
  dayLabelActive: { color: "#ffffff" },
  dayCount: { fontSize: 11, fontWeight: "500", color: colors.textMuted },
  todayDot: { width: 5, height: 5, borderRadius: 3 },
  heading: { fontSize: 17, fontWeight: "600", color: colors.text, marginTop: 4 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  full: { width: "100%" }
});
