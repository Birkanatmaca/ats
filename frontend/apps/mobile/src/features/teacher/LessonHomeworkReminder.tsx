import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { BookOpen, ChevronRight } from "lucide-react-native";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { daysUntil, formatDueDate } from "@/features/homework/homeworkUtils";
import { api } from "@/shared/api/client";
import { queryKeys } from "@/shared/api/queryKeys";
import type { HomeworkAssignment } from "@/shared/api/types";
import { accents, colors } from "@/shared/theme/colors";

type Props = {
  classId: string;
  /** Ders adı verilirse o derse ait ödevler öne alınır. */
  subjectName?: string;
  /** Kart içinde ince çizgiyle ayrılmış görünüm. */
  divided?: boolean;
};

function sameCourse(course: string, subject?: string) {
  if (!subject) return false;
  const a = course.trim().toLocaleLowerCase("tr-TR");
  const b = subject.trim().toLocaleLowerCase("tr-TR");
  return a !== "" && (a === b || a.includes(b) || b.includes(a));
}

/** Kontrol zamanı gelen (bugün ya da son bir haftada teslimi dolan) ve yaklaşan ödevleri seçer. */
export function lessonHomework(assignments: HomeworkAssignment[], classId: string, subjectName?: string) {
  const forClass = assignments.filter((item) => item.classId === classId);
  const withDays = forClass
    .map((item) => ({ item, days: daysUntil(item.dueDate) }))
    .filter((row): row is { item: HomeworkAssignment; days: number } => row.days !== null && row.days >= -7 && row.days <= 3);
  // Önce bu dersin ödevleri, sonra teslimi en yakın olan.
  return withDays.sort((x, y) => {
    const course = Number(sameCourse(y.item.course, subjectName)) - Number(sameCourse(x.item.course, subjectName));
    return course !== 0 ? course : Math.abs(x.days) - Math.abs(y.days);
  });
}

/**
 * Ders kartlarında ödev hatırlatması: bu sınıfa verilmiş, kontrol zamanı gelen ya da
 * teslimi yaklaşan ödevleri gösterir. Dokununca ödevin kontrol ekranı açılır.
 */
export function LessonHomeworkReminder({ classId, subjectName, divided }: Props) {
  const router = useRouter();
  const listQ = useQuery({ queryKey: queryKeys.homeworkAssignments, queryFn: () => api.homeworkAssignments(), staleTime: 60_000 });
  const rows = lessonHomework(listQ.data ?? [], classId, subjectName).slice(0, 2);
  if (rows.length === 0) return null;

  return (
    <View style={[styles.wrap, divided && styles.divided]}>
      {rows.map(({ item, days }) => {
        const check = days <= 0;
        const tone = check ? accents.orange : accents.blue;
        const when = days === 0 ? "Bugün teslim" : days < 0 ? `${formatDueDate(item.dueDate)} teslimi` : days === 1 ? "Yarın teslim" : `${days} gün sonra teslim`;
        return (
          <Pressable
            key={item.id}
            accessibilityLabel={`Ödev: ${item.title}. ${when}. ${check ? "Kontrol et" : "Hatırlat"}`}
            accessibilityRole="button"
            onPress={() => router.push(`/(app)/teacher/homework/${encodeURIComponent(item.id)}` as never)}
            style={({ pressed }) => [styles.row, { backgroundColor: tone.bg }, pressed && styles.pressed]}
          >
            <BookOpen color={tone.fg} size={17} strokeWidth={2.2} />
            <View style={styles.copy}>
              <Text numberOfLines={1} style={styles.title}>
                {item.title}
              </Text>
              <Text numberOfLines={1} style={[styles.meta, { color: tone.fg }]}>
                {when} · {check ? "ödevi kontrol edin" : "sınıfa hatırlatın"}
              </Text>
            </View>
            <ChevronRight color={tone.fg} size={17} strokeWidth={2.3} />
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  divided: { paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.border },
  row: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 52, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 14 },
  copy: { flex: 1, minWidth: 0, gap: 1 },
  title: { fontSize: 14, fontWeight: "600", color: colors.text },
  meta: { fontSize: 12, fontWeight: "600" },
  pressed: { opacity: 0.7 }
});
