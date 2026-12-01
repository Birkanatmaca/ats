import { useRouter } from "expo-router";
import { CalendarDays, Check, ChevronRight, MapPin } from "lucide-react-native";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { Lesson } from "@/shared/api/types";
import { accentFor, accents, colors } from "@/shared/theme/colors";
import { isLessonInAttendanceWindow } from "@/shared/utils/lessonSchedule";

type Props = {
  lessons: Lesson[];
  activeLessonId?: string;
};

/** Marka turuncusu: yalnızca süren dersin noktasında. */
const ORANGE = "#fc3e1e";

function isPast(lesson: Lesson, now = new Date()) {
  const end = new Date(lesson.endsAt).getTime();
  return Number.isFinite(end) && end < now.getTime();
}

function minutes(lesson: Lesson) {
  const [sh, sm] = lesson.startTime.split(":").map(Number);
  const [eh, em] = lesson.endTime.split(":").map(Number);
  const value = eh * 60 + em - (sh * 60 + sm);
  return Number.isFinite(value) && value > 0 ? value : 0;
}

/** Günün dersleri bir zaman çizgisi olarak: solda saat, ortada çizgi ve nokta, sağda ders. */
export function TeacherTodayLessonsPanel({ lessons, activeLessonId }: Props) {
  const router = useRouter();
  const visible = lessons.slice(0, 6);
  const doneCount = visible.filter((lesson) => lesson.id !== activeLessonId && isPast(lesson)).length;

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <View style={styles.headLeft}>
          <View style={[styles.headIcon, { backgroundColor: accents.blue.bg }]}>
            <CalendarDays color={accents.blue.fg} size={18} strokeWidth={2.2} />
          </View>
          <View>
            <Text style={styles.title}>Bugünkü dersler</Text>
            <Text style={styles.subtitle}>{lessons.length === 0 ? "Planlanmış ders yok" : `${lessons.length} ders`}</Text>
          </View>
        </View>
        <Pressable
          accessibilityLabel="Tüm dersler"
          accessibilityRole="button"
          hitSlop={8}
          onPress={() => router.push("/(app)/teacher/(tabs)/lessons")}
          style={({ pressed }) => [styles.link, pressed && styles.pressed]}
        >
          <Text style={styles.linkText}>Tümü</Text>
          <ChevronRight color={colors.primaryText} size={15} strokeWidth={2.4} />
        </Pressable>
      </View>

      {visible.length === 0 ? (
        <Text style={styles.empty}>Bugün için planlanmış ders bulunamadı.</Text>
      ) : (
        <View style={styles.progress}>
          {/* Günün ilerlemesi: her ders bir parça; biten yeşil, süren turuncu, sıradaki gri. */}
          <View style={styles.segments}>
            {visible.map((lesson) => {
              const active = lesson.id === activeLessonId;
              const past = !active && isPast(lesson);
              return (
                <View
                  key={lesson.id}
                  style={[styles.segment, past && styles.segmentDone, active && styles.segmentActive]}
                />
              );
            })}
          </View>
          <Text style={styles.progressText}>
            <Text style={styles.progressStrong}>{doneCount}</Text>/{visible.length} ders tamamlandı
            {doneCount === visible.length ? " · Günü bitirdiniz" : ""}
          </Text>
        </View>
      )}

      {visible.length === 0 ? null : (
        <View>
          {visible.map((lesson, index) => {
            const active = lesson.id === activeLessonId;
            const windowOpen = !active && isLessonInAttendanceWindow(lesson);
            const past = !active && isPast(lesson);
            const last = index === visible.length - 1;
            return (
              <Pressable
                key={lesson.id}
                accessibilityLabel={`${lesson.startTime.slice(0, 5)}, ${lesson.className} ${lesson.subjectName}`}
                accessibilityRole="button"
                onPress={() => router.push("/(app)/teacher/(tabs)/attendance")}
                style={({ pressed }) => [styles.row, pressed && styles.pressed]}
              >
                <View style={styles.timeCol}>
                  <Text style={[styles.timeStart, past && styles.muted]}>{lesson.startTime.slice(0, 5)}</Text>
                  <Text style={styles.timeEnd}>{lesson.endTime.slice(0, 5)}</Text>
                </View>

                <View style={styles.track}>
                  {past ? (
                    <View style={[styles.dot, styles.dotDone]}>
                      <Check color="#ffffff" size={9} strokeWidth={3.4} />
                    </View>
                  ) : (
                    <View style={[styles.dot, { borderColor: accentFor(lesson.className).fg }, active && styles.dotActive]} />
                  )}
                  {last ? null : <View style={styles.line} />}
                </View>

                <View style={[styles.body, last && styles.bodyLast]}>
                  <View style={styles.bodyCopy}>
                    <Text numberOfLines={1} style={[styles.lessonTitle, past && styles.muted]}>
                      <Text style={{ color: accentFor(lesson.className).fg }}>{lesson.className}</Text> · {lesson.subjectName}
                    </Text>
                    <View style={styles.metaRow}>
                      <MapPin color={colors.textMuted} size={12} strokeWidth={2.1} />
                      <Text numberOfLines={1} style={styles.lessonMeta}>
                        {lesson.room || "Derslik belirtilmedi"}
                        {minutes(lesson) ? ` · ${minutes(lesson)} dk` : ""}
                      </Text>
                    </View>
                  </View>
                  {active ? (
                    <View style={[styles.badge, styles.badgeActive]}>
                      <Text style={[styles.badgeText, styles.badgeTextActive]}>Şimdi</Text>
                    </View>
                  ) : windowOpen ? (
                    <View style={[styles.badge, styles.badgeOpen]}>
                      <Text style={[styles.badgeText, styles.badgeTextOpen]}>Yoklama</Text>
                    </View>
                  ) : past ? (
                    <View style={[styles.badge, styles.badgeDone]}>
                      <Text style={[styles.badgeText, styles.badgeTextDone]}>Bitti</Text>
                    </View>
                  ) : null}
                </View>
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 18,
    gap: 14
  },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  headLeft: { flexDirection: "row", alignItems: "center", gap: 12 },
  headIcon: { width: 38, height: 38, borderRadius: 13, alignItems: "center", justifyContent: "center" },
  title: { fontSize: 17, fontWeight: "600", color: colors.text, letterSpacing: -0.2 },
  subtitle: { fontSize: 12.5, color: colors.textMuted, marginTop: 1 },
  link: { flexDirection: "row", alignItems: "center", gap: 2, minHeight: 32 },
  linkText: { fontSize: 13, fontWeight: "600", color: colors.primaryText },
  pressed: { opacity: 0.6 },
  progress: { gap: 8 },
  segments: { flexDirection: "row", gap: 5 },
  segment: { flex: 1, height: 6, borderRadius: 3, backgroundColor: colors.border },
  segmentDone: { backgroundColor: colors.success },
  segmentActive: { backgroundColor: ORANGE },
  progressText: { fontSize: 12.5, color: colors.textMuted },
  progressStrong: { fontWeight: "700", color: colors.text },
  empty: { fontSize: 14, color: colors.textMuted, lineHeight: 20 },
  row: { flexDirection: "row", alignItems: "stretch", gap: 12 },
  timeCol: { width: 46, paddingTop: 1 },
  timeStart: { fontSize: 15, fontWeight: "700", color: colors.text, letterSpacing: -0.2 },
  timeEnd: { fontSize: 12, fontWeight: "500", color: colors.textMuted },
  track: { width: 16, alignItems: "center" },
  dot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    marginTop: 4,
    backgroundColor: colors.surface,
    borderWidth: 2.5,
    borderColor: colors.primary
  },
  dotActive: { backgroundColor: ORANGE, borderColor: ORANGE },
  dotDone: { width: 16, height: 16, borderRadius: 8, marginTop: 2, borderWidth: 0, backgroundColor: colors.success, alignItems: "center", justifyContent: "center" },
  line: { flex: 1, width: 2, marginTop: 3, marginBottom: -1, borderRadius: 1, backgroundColor: colors.border },
  body: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "flex-start", gap: 8, paddingBottom: 18 },
  bodyLast: { paddingBottom: 0 },
  bodyCopy: { flex: 1, minWidth: 0, gap: 3 },
  lessonTitle: { fontSize: 15, fontWeight: "600", color: colors.text },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  lessonMeta: { flex: 1, fontSize: 12.5, color: colors.textMuted, fontWeight: "500" },
  muted: { color: colors.textMuted },
  badge: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  badgeActive: { backgroundColor: colors.successSoft },
  badgeDone: { backgroundColor: colors.successSoft },
  badgeTextDone: { color: colors.success },
  badgeOpen: { backgroundColor: colors.warningSoft },
  badgeText: { fontSize: 11.5, fontWeight: "600" },
  badgeTextActive: { color: colors.success },
  badgeTextOpen: { color: colors.warning },
  done: { fontSize: 12, fontWeight: "500", color: colors.textMuted, paddingTop: 2 }
});
