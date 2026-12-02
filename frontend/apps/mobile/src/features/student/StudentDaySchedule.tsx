import { ChevronRight } from "lucide-react-native";
import { useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View, type ViewStyle } from "react-native";
import { DayLessonList } from "@/features/shared/DayLessonList";
import type { Lesson } from "@/shared/api/types";
import { colors, radius, roleColors } from "@/shared/theme/colors";
import { lessonsForDay, weekdayLabel } from "@/shared/utils/lessonSchedule";

type Props = {
  lessons: Lesson[];
  /** Tüm haftayı gösteren program ekranını açar. */
  onOpenWeek: () => void;
  /** Seçili gün ve süren ders vurgusu; verilmezse öğrenci mercanı. */
  accent?: string;
  accentSoft?: string;
  /** Öğrenciye "sen", veliye üçüncü kişiyle seslenilir. */
  audience?: "student" | "guardian";
  style?: ViewStyle;
};

const SHORT_DAYS = ["Paz", "Pzt", "Sal", "Çar", "Per", "Cum", "Cmt"];

/** Hafta içi günler; cumartesi ya da pazar dersi varsa ya da bugün o günse o da eklenir. */
function visibleDays(lessons: Lesson[], today: number) {
  const days = [1, 2, 3, 4, 5];
  for (const day of [6, 0]) {
    if (day === today || lessons.some((lesson) => lesson.dayOfWeek === day)) days.push(day);
  }
  return days;
}

/**
 * Ana ekrandaki ders programı: açılışta bugünün dersleri saat sırasıyla görünür, üstteki
 * gün şeridiyle haftanın diğer günlerine bakılır. Her ders tek satırdır; 9 derslik gün de kaydırmadan görünür.
 * Süren ders vurgulanır, biten dersler soluklaşır.
 */
export function StudentDaySchedule({
  lessons,
  onOpenWeek,
  accent = roleColors.student.main,
  accentSoft = roleColors.student.soft,
  audience = "student",
  style
}: Props) {
  const now = new Date();
  const today = now.getDay();
  const [day, setDay] = useState(today);
  const days = useMemo(() => visibleDays(lessons, today), [lessons, today]);
  const dayLessons = useMemo(() => lessonsForDay(lessons, day), [lessons, day]);
  const isToday = day === today;
  const summary =
    dayLessons.length === 0
      ? "Ders yok"
      : `${dayLessons.length} ders · ${dayLessons[0].startTime} – ${dayLessons[dayLessons.length - 1].endTime}`;

  return (
    <View style={[styles.card, style]}>
      <View style={styles.head}>
        <View style={styles.headCopy}>
          <Text accessibilityRole="header" style={styles.title}>
            Ders programı
          </Text>
          <Text style={styles.subtitle}>
            {isToday ? "Bugün" : weekdayLabel(day)} · {summary}
          </Text>
        </View>
        <Pressable
          accessibilityLabel="Haftalık ders programını aç"
          accessibilityRole="button"
          hitSlop={8}
          onPress={onOpenWeek}
          style={({ pressed }) => [styles.weekLink, pressed && styles.pressed]}
        >
          <Text style={styles.weekLinkText}>Tüm hafta</Text>
          <ChevronRight color={colors.primary} size={16} strokeWidth={2.4} />
        </Pressable>
      </View>

      <View style={styles.dayStrip}>
        {days.map((item) => {
          const active = item === day;
          const count = lessons.filter((lesson) => lesson.dayOfWeek === item).length;
          return (
            <Pressable
              key={item}
              accessibilityLabel={`${weekdayLabel(item)}${item === today ? ", bugün" : ""}, ${count} ders`}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => setDay(item)}
              style={[styles.dayChip, active && { backgroundColor: accent }]}
            >
              <Text style={[styles.dayText, active && styles.dayTextActive]}>{SHORT_DAYS[item]}</Text>
              <View style={[styles.dayDot, item === today && { backgroundColor: accent }, active && item === today && styles.dayDotActive]} />
            </Pressable>
          );
        })}
      </View>

      {dayLessons.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyTitle}>
            {isToday ? "Bugün" : `${weekdayLabel(day)} günü`} {audience === "student" ? "dersin yok" : "ders yok"}
          </Text>
          <Text style={styles.emptyText}>
            {lessons.length === 0
              ? audience === "student"
                ? "Ders programın henüz yayınlanmadı."
                : "Ders programı henüz yayınlanmadı."
              : audience === "student"
                ? "Diğer günlere üstteki şeritten bakabilirsin."
                : "Diğer günlere üstteki şeritten bakabilirsiniz."}
          </Text>
        </View>
      ) : (
        <DayLessonList accent={accent} accentSoft={accentSoft} isToday={isToday} lessons={dayLessons} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.7 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 8,
    gap: 8
  },
  head: { flexDirection: "row", alignItems: "center", gap: 10 },
  headCopy: { flex: 1, minWidth: 0 },
  title: { fontSize: 16, fontWeight: "700", color: colors.text, letterSpacing: -0.2 },
  subtitle: { fontSize: 12.5, color: colors.textMuted, fontWeight: "500" },
  weekLink: { flexDirection: "row", alignItems: "center", gap: 2, minHeight: 40, paddingLeft: 8 },
  weekLinkText: { fontSize: 13, fontWeight: "600", color: colors.primary },

  dayStrip: { flexDirection: "row", gap: 6 },
  dayChip: {
    flex: 1,
    height: 34,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceAlt
  },
  dayText: { fontSize: 13, fontWeight: "600", color: colors.textSecondary },
  dayTextActive: { color: "#ffffff" },
  dayDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: "transparent" },
  dayDotActive: { backgroundColor: "#ffffff" },


  empty: { gap: 4, paddingVertical: 14, alignItems: "center" },
  emptyTitle: { fontSize: 15, fontWeight: "600", color: colors.text },
  emptyText: { fontSize: 13, color: colors.textMuted, textAlign: "center" }
});
