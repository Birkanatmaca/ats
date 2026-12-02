import { useMemo, useState, type ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { DayLessonList } from "@/features/shared/DayLessonList";
import type { Lesson } from "@/shared/api/types";
import { colors, radius } from "@/shared/theme/colors";
import { ErrorState } from "@/shared/ui/ErrorState";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import { PageSheet } from "@/shared/ui/PageSheet";
import { currentWeekday, lessonsForDay, weekdayLabel } from "@/shared/utils/lessonSchedule";

const SHORT_DAYS = ["Paz", "Pzt", "Sal", "Çar", "Per", "Cum", "Cmt"];

type Props = {
  title: string;
  subtitle?: string;
  lessons: Lesson[];
  loading: boolean;
  error?: string | null;
  refreshing?: boolean;
  onRefresh?: () => void;
  onRetry?: () => void;
  emptyMessage?: string;
  /** Beyaz alanın en üstünde duran içerik (ör. velide çocuk seçici). */
  top?: ReactNode;
};

/**
 * Haftalık ders programı sayfası: renkli başlıkta gün şeridi, altında seçili günün dersleri.
 * Öğrenci ve veli ortak kullanır.
 */
export function WeekSchedulePage({ title, subtitle, lessons, loading, error, refreshing, onRefresh, onRetry, emptyMessage, top }: Props) {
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

  return (
    <PageSheet
      header={
        <View accessibilityRole="tablist" style={styles.days}>
          {days.map((day) => {
            const active = day === selectedDay;
            const count = lessons.filter((lesson) => lesson.dayOfWeek === day).length;
            return (
              <Pressable
                key={day}
                accessibilityLabel={`${weekdayLabel(day)}${day === today ? ", bugün" : ""}, ${count} ders`}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                onPress={() => setPicked(day)}
                style={[styles.day, active && styles.dayActive]}
              >
                <Text style={[styles.dayLabel, active && styles.dayLabelActive]}>{SHORT_DAYS[day]}</Text>
                <Text style={[styles.dayCount, active && styles.dayCountActive]}>{count}</Text>
                <View style={[styles.todayDot, day === today && (active ? styles.todayDotActive : styles.todayDotOn)]} />
              </Pressable>
            );
          })}
        </View>
      }
      refreshing={refreshing}
      subtitle={subtitle}
      title={title}
      onRefresh={onRefresh}
    >
      {top}

      {loading ? (
        <LoadingBlock />
      ) : error ? (
        <ErrorState message={error} onRetry={onRetry} />
      ) : (
        <>
          <View style={styles.headRow}>
            <Text accessibilityRole="header" style={styles.heading}>
              {weekdayLabel(selectedDay)}
              {isToday ? " · Bugün" : ""}
            </Text>
            {dayLessons.length > 0 ? (
              <Text style={styles.headMeta}>
                {dayLessons.length} ders · {dayLessons[0].startTime} – {dayLessons[dayLessons.length - 1].endTime}
              </Text>
            ) : null}
          </View>

          {dayLessons.length === 0 ? (
            <View style={styles.empty}>
              <Text style={styles.emptyTitle}>Ders yok</Text>
              <Text style={styles.emptyText}>
                {lessons.length === 0 ? (emptyMessage ?? "Ders programı henüz yayınlanmadı.") : "Bu gün için ders görünmüyor."}
              </Text>
            </View>
          ) : (
            <View style={styles.card}>
              <DayLessonList accent={colors.primary} accentSoft={colors.primarySoft} isToday={isToday} lessons={dayLessons} />
            </View>
          )}
        </>
      )}
    </PageSheet>
  );
}

const styles = StyleSheet.create({
  days: { flexDirection: "row", gap: 6 },
  day: {
    flex: 1,
    minHeight: 62,
    alignItems: "center",
    justifyContent: "center",
    gap: 1,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.3)",
    backgroundColor: "rgba(255,255,255,0.14)"
  },
  dayActive: { backgroundColor: "#ffffff", borderColor: "#ffffff" },
  dayLabel: { fontSize: 13, fontWeight: "600", color: "#ffffff" },
  dayLabelActive: { color: "#0f4bd0" },
  dayCount: { fontSize: 17, fontWeight: "700", color: "#ffffff" },
  dayCountActive: { color: "#0f4bd0" },
  todayDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: "transparent" },
  todayDotOn: { backgroundColor: "#ffffff" },
  todayDotActive: { backgroundColor: "#0f4bd0" },
  headRow: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 8, paddingHorizontal: 4 },
  heading: { fontSize: 17, fontWeight: "700", color: colors.text, letterSpacing: -0.2 },
  headMeta: { fontSize: 12.5, fontWeight: "500", color: colors.textMuted },
  card: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface
  },
  empty: {
    alignItems: "center",
    gap: 6,
    paddingVertical: 28,
    paddingHorizontal: 24,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface
  },
  emptyTitle: { fontSize: 16, fontWeight: "600", color: colors.text },
  emptyText: { fontSize: 13.5, lineHeight: 19, color: colors.textMuted, textAlign: "center" }
});
