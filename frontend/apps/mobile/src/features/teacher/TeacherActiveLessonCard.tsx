import { useRouter } from "expo-router";
import { AlertCircle, ArrowRight, Clock, MapPin } from "lucide-react-native";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { LessonHomeworkReminder } from "@/features/teacher/LessonHomeworkReminder";
import type { Lesson } from "@/shared/api/types";
import { accentFor, colors } from "@/shared/theme/colors";
import { themed } from "@/shared/theme/dynamic";
import { platformShadow } from "@/shared/ui/platformShadow";
import { attendanceWindowLabel, isLessonInAttendanceWindow } from "@/shared/utils/lessonSchedule";

type Props = {
  lesson: Lesson | null;
  reason?: string;
  pendingCount: number;
  totalCount: number;
  loading?: boolean;
};

/** Marka turuncusu: yalnızca küçük vurgularda. */
const ORANGE = "#fc3e1e";

/**
 * Öğretmenin sıradaki (ya da süren) dersi. Beyaz ağırlıklı bir kart: solda saat,
 * ortada sınıf ve ders; renk yalnızca durum rozetinde, ilerleme çizgisinde ve düğmede.
 */
export function TeacherActiveLessonCard({ lesson, reason, pendingCount, totalCount, loading }: Props) {
  const router = useRouter();
  const inWindow = lesson ? isLessonInAttendanceWindow(lesson) : false;
  const done = Math.max(totalCount - pendingCount, 0);
  const progress = totalCount > 0 ? Math.round((done / totalCount) * 100) : 0;

  if (!lesson) {
    return (
      <View style={styles.emptyCard}>
        <AlertCircle color={colors.textMuted} size={20} strokeWidth={2.2} />
        <View style={styles.emptyCopy}>
          <Text style={styles.emptyTitle}>Aktif ders yok</Text>
          <Text style={styles.emptySub}>{reason ?? "Şu an ders saati dışındasınız."}</Text>
        </View>
      </View>
    );
  }

  return (
    <View
      style={[
        styles.card,
        platformShadow("0 10px 28px rgba(17,26,51,0.08)", {
          shadowColor: "#111a33",
          shadowOffset: { width: 0, height: 8 },
          shadowOpacity: 0.07,
          shadowRadius: 18,
          elevation: 4
        })
      ]}
    >
      <View style={styles.topRow}>
        <View style={[styles.status, inWindow && styles.statusLive]}>
          <View style={[styles.statusDot, inWindow && styles.statusDotLive]} />
          <Text style={[styles.statusText, inWindow && styles.statusTextLive]}>
            {inWindow ? "Şimdi · yoklama açık" : "Sıradaki ders"}
          </Text>
        </View>
        {lesson.room ? (
          <View style={styles.room}>
            <MapPin color={colors.textMuted} size={12} strokeWidth={2.2} />
            <Text numberOfLines={1} style={styles.roomText}>
              {lesson.room}
            </Text>
          </View>
        ) : null}
      </View>

      <View style={styles.main}>
        <View style={styles.time}>
          <Text style={styles.timeStart}>{lesson.startTime}</Text>
          <Text style={styles.timeEnd}>{lesson.endTime}</Text>
        </View>
        <View style={styles.rule} />
        <View style={styles.copy}>
          <Text numberOfLines={1} style={[styles.className, { color: accentFor(lesson.className).fg }]}>
            {lesson.className}
          </Text>
          <Text numberOfLines={1} style={styles.subject}>
            {lesson.subjectName}
          </Text>
        </View>
      </View>

      <View style={styles.progressBlock}>
        <View style={styles.progressHead}>
          <Text style={styles.progressTitle}>Yoklama</Text>
          <Text style={styles.progressValue}>
            {totalCount > 0 ? `${done}/${totalCount} öğrenci` : "Henüz açılmadı"}
          </Text>
        </View>
        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: `${Math.max(progress, totalCount > 0 ? 6 : 0)}%` }]} />
        </View>
      </View>

      <Pressable
        accessibilityRole="button"
        disabled={loading}
        onPress={() => router.push("/(app)/teacher/(tabs)/attendance")}
        style={({ pressed }) => [styles.cta, !inWindow && styles.ctaQuiet, pressed && styles.ctaPressed]}
      >
        {loading ? (
          <ActivityIndicator color={inWindow ? "#fff" : colors.primary} />
        ) : (
          <>
            <Text style={[styles.ctaText, !inWindow && styles.ctaTextQuiet]}>
              {inWindow ? "Yoklamayı aç" : "Yoklama sayfasına git"}
            </Text>
            <ArrowRight color={inWindow ? "#fff" : colors.primaryText} size={17} strokeWidth={2.4} />
          </>
        )}
      </Pressable>

      <LessonHomeworkReminder classId={lesson.classId} subjectName={lesson.subjectName} />

      {!inWindow ? (
        <View style={styles.hint}>
          <Clock color={colors.textMuted} size={13} strokeWidth={2.2} />
          <Text style={styles.hintText}>
            Yoklama {attendanceWindowLabel(lesson)} arasında alınır
          </Text>
        </View>
      ) : null}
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
    gap: 16
  },
  topRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  status: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border
  },
  statusLive: { backgroundColor: colors.successSoft, borderColor: "transparent" },
  statusDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: ORANGE },
  statusDotLive: { backgroundColor: colors.success },
  statusText: { fontSize: 12, fontWeight: "600", color: colors.textSecondary },
  statusTextLive: { color: colors.success },
  room: { flexDirection: "row", alignItems: "center", gap: 4, flexShrink: 1 },
  roomText: { fontSize: 12.5, fontWeight: "500", color: colors.textMuted },
  main: { flexDirection: "row", alignItems: "center", gap: 16 },
  time: { alignItems: "flex-start", minWidth: 62 },
  timeStart: { fontSize: 26, fontWeight: "700", color: colors.text, letterSpacing: -0.8, lineHeight: 30 },
  timeEnd: { fontSize: 14, fontWeight: "500", color: colors.textMuted },
  // Saat ile ders arasındaki ince turuncu çizgi: karttaki tek sıcak vurgu.
  rule: { width: 3, alignSelf: "stretch", borderRadius: 2, backgroundColor: ORANGE },
  copy: { flex: 1, minWidth: 0, gap: 1 },
  className: { fontSize: 26, fontWeight: "700", color: colors.text, letterSpacing: -0.6, lineHeight: 30 },
  subject: { fontSize: 15, fontWeight: "500", color: colors.textSecondary },
  progressBlock: { gap: 8 },
  progressHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  progressTitle: { fontSize: 12.5, fontWeight: "600", color: colors.textSecondary },
  progressValue: { fontSize: 12.5, fontWeight: "500", color: colors.textMuted },
  progressTrack: { height: 6, borderRadius: 999, backgroundColor: themed("#eef1f6", "#222c40"), overflow: "hidden" },
  progressFill: { height: "100%", borderRadius: 999, backgroundColor: colors.primary },
  cta: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    minHeight: 50,
    borderRadius: 16,
    backgroundColor: colors.primary
  },
  // Yoklama penceresi kapalıyken düğme sakinleşir: açık mavi zemin, mavi yazı.
  ctaQuiet: { backgroundColor: colors.primarySoft },
  ctaPressed: { opacity: 0.85 },
  ctaText: { color: "#fff", fontSize: 15, fontWeight: "600" },
  ctaTextQuiet: { color: colors.primaryText },
  hint: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 },
  hintText: { fontSize: 12, fontWeight: "500", color: colors.textMuted },
  emptyCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: colors.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16
  },
  emptyCopy: { flex: 1, gap: 2 },
  emptyTitle: { fontSize: 14, fontWeight: "600", color: colors.text },
  emptySub: { fontSize: 12, color: colors.textMuted, fontWeight: "400", lineHeight: 17 }
});
