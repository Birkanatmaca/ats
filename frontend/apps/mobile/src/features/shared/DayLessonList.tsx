import { StyleSheet, Text, View } from "react-native";
import { lessonMoment } from "@/features/homework/homeworkUtils";
import type { Lesson } from "@/shared/api/types";
import { accentFor, colors, radius, roleColors } from "@/shared/theme/colors";

type Props = {
  /** Tek bir günün, saat sırasına dizilmiş dersleri. */
  lessons: Lesson[];
  /** Bugünse süren/sıradaki ders vurgulanır, biten dersler soluklaşır. */
  isToday: boolean;
  /** Vurgu rengi; verilmezse öğrenci mercanı. */
  accent?: string;
  accentSoft?: string;
};

/** Bu kadar ya da daha uzun boşluk öğle arası sayılır; kısa teneffüsler yer kaplamasın diye gösterilmez. */
const LUNCH_MINUTES = 30;

function minutesOf(time: string) {
  const [h, m] = time.split(":");
  return Number(h) * 60 + Number(m);
}

/**
 * Bir günün dersleri, her ders tek satır (≈40 pt): sıra, saat, ders, öğretmen ve derslik.
 * 9 derslik gün kaydırmadan sığar. Ana ekrandaki program kartı ve program sayfaları ortak kullanır.
 */
export function DayLessonList({ lessons: dayLessons, isToday, accent = roleColors.student.main, accentSoft = roleColors.student.soft }: Props) {
  const now = new Date();
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  // Bugün için vurgulanacak ders: süren, yoksa sıradaki.
  const focusId = isToday
    ? (dayLessons.find((lesson) => lessonMoment(lesson, now) === "current") ??
        dayLessons.find((lesson) => lessonMoment(lesson, now) === "upcoming"))?.id
    : undefined;

  return (
    <View style={styles.list}>
      {dayLessons.map((lesson, index) => {
        const moment = isToday ? lessonMoment(lesson, now) : undefined;
        const focused = lesson.id === focusId;
        const current = focused && moment === "current";
        const past = moment === "past";
        const tone = accentFor(lesson.subjectName);
        const previous = dayLessons[index - 1];
        const gap = previous ? minutesOf(lesson.startTime) - minutesOf(previous.endTime) : 0;
        const remaining = current ? minutesOf(lesson.endTime) - nowMinutes : 0;
        const startsIn = focused && !current ? minutesOf(lesson.startTime) - nowMinutes : 0;
        const badge = current ? `${remaining} dk kaldı` : focused ? (startsIn <= 60 ? `${startsIn} dk sonra` : "Sıradaki") : null;
        const detail = [lesson.teacherName, lesson.room].filter(Boolean).join(" · ");

        return (
          <View key={lesson.id}>
            {gap >= LUNCH_MINUTES ? (
              <View style={styles.lunch}>
                <View style={styles.lunchLine} />
                <Text style={styles.lunchText}>Öğle arası · {gap} dk</Text>
                <View style={styles.lunchLine} />
              </View>
            ) : null}
            <View
              accessibilityLabel={`${index + 1}. ders, ${lesson.startTime} – ${lesson.endTime}, ${lesson.subjectName}${detail ? `, ${detail}` : ""}${badge ? `, ${badge}` : past ? ", bitti" : ""}`}
              accessible
              style={[styles.row, index > 0 && gap < LUNCH_MINUTES && styles.rowDivider, focused && [styles.rowFocused, { backgroundColor: accentSoft }], past && styles.rowPast]}
            >
              <Text style={[styles.period, focused && { color: accent }]}>{index + 1}</Text>
              <View style={styles.timeCol}>
                <Text style={[styles.timeStart, focused && { color: accent }]}>{lesson.startTime}</Text>
                <Text style={styles.timeEnd}>{lesson.endTime}</Text>
              </View>
              <View style={[styles.stripe, { backgroundColor: tone.fg }]} />
              <View style={styles.copy}>
                <Text numberOfLines={1} style={styles.subject}>
                  {lesson.subjectName}
                </Text>
                {detail ? (
                  <Text numberOfLines={1} style={styles.detail}>
                    {detail}
                  </Text>
                ) : null}
              </View>
              {badge ? (
                <View style={[styles.badge, current && { backgroundColor: accent }]}>
                  <Text style={[styles.badgeText, { color: accent }, current && styles.badgeTextCurrent]}>{badge}</Text>
                </View>
              ) : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: {},
  row: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 40, paddingVertical: 4, paddingHorizontal: 6, borderRadius: 10 },
  rowDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  rowFocused: { borderTopColor: "transparent" },
  rowPast: { opacity: 0.5 },
  period: { width: 14, fontSize: 12, fontWeight: "700", color: colors.textMuted, textAlign: "center" },
  timeCol: { width: 40 },
  timeStart: { fontSize: 13, lineHeight: 16, fontWeight: "700", color: colors.text, fontVariant: ["tabular-nums"] },
  timeEnd: { fontSize: 11, lineHeight: 14, fontWeight: "500", color: colors.textMuted, fontVariant: ["tabular-nums"] },
  stripe: { width: 3, height: 26, borderRadius: 2 },
  copy: { flex: 1, minWidth: 0 },
  subject: { fontSize: 14.5, lineHeight: 18, fontWeight: "600", color: colors.text },
  detail: { fontSize: 11.5, lineHeight: 14, color: colors.textMuted },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill, backgroundColor: colors.surface },
  badgeText: { fontSize: 11, fontWeight: "700" },
  badgeTextCurrent: { color: "#ffffff" },
  lunch: { flexDirection: "row", alignItems: "center", gap: 8, height: 18 },
  lunchLine: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
  lunchText: { fontSize: 11, fontWeight: "500", color: colors.textMuted }
});
