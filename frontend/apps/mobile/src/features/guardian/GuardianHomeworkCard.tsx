import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { BookOpen, ChevronRight } from "lucide-react-native";
import { Pressable, StyleSheet, Text, View } from "react-native";
import {
  countBySegment,
  dueRelativeLabel,
  formatDueDate,
  itemsForSegment
} from "@/features/homework/homeworkUtils";
import { api } from "@/shared/api/client";
import { queryKeys } from "@/shared/api/queryKeys";
import { colors, radius } from "@/shared/theme/colors";

/** Veli genel ekranındaki kompakt ödev özeti. */
export function GuardianHomeworkCard({ studentId }: { studentId: string }) {
  const router = useRouter();
  const query = useQuery({
    queryKey: queryKeys.guardianHomework(studentId),
    queryFn: () => api.guardianStudentHomework(studentId),
    enabled: Boolean(studentId)
  });

  if (query.isError) return null;

  const items = query.data ?? [];
  const counts = countBySegment(items);
  const todo = itemsForSegment(items, "todo");
  const overdue = todo.filter((item) => item.status === "overdue").length;
  const next = todo[0];

  return (
    <Pressable
      accessibilityLabel="Ödevler"
      accessibilityRole="button"
      onPress={() => router.push("/(app)/guardian/homework" as never)}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <View style={styles.head}>
        <View style={styles.iconWrap}>
          <BookOpen color={colors.accent} size={18} strokeWidth={2.4} />
        </View>
        <View style={styles.copy}>
          <Text style={styles.title}>Ödevler</Text>
          <Text numberOfLines={1} style={styles.subtitle}>
            {query.isLoading
              ? "Yükleniyor"
              : next
                ? `Sıradaki: ${next.assignment.title} · ${formatDueDate(next.assignment.dueDate)} (${dueRelativeLabel(next.assignment.dueDate)})`
                : items.length === 0
                  ? "Henüz ödev verilmedi"
                  : "Bekleyen ödev yok"}
          </Text>
        </View>
        <ChevronRight color={colors.textMuted} size={18} strokeWidth={2.2} />
      </View>

      <View style={styles.stats}>
        <Stat label="Bekliyor" tone={colors.info} value={counts.todo - overdue} />
        <Stat label="Gecikti" tone={overdue ? colors.danger : colors.textMuted} value={overdue} />
        <Stat label="Teslim edildi" tone={colors.warning} value={counts.submitted} />
        <Stat label="Değerlendirildi" tone={colors.success} value={counts.graded} />
      </View>
    </Pressable>
  );
}

function Stat({ label, value, tone }: { label: string; value: number; tone: string }) {
  return (
    <View style={styles.stat}>
      <Text style={[styles.statValue, { color: tone }]}>{value}</Text>
      <Text numberOfLines={1} style={styles.statLabel}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
    gap: 12
  },
  pressed: { opacity: 0.88 },
  head: { flexDirection: "row", alignItems: "center", gap: 10 },
  iconWrap: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: colors.accentLight,
    alignItems: "center",
    justifyContent: "center"
  },
  copy: { flex: 1, minWidth: 0, gap: 2 },
  title: { fontSize: 15, fontWeight: "600", color: colors.text },
  subtitle: { fontSize: 12, color: colors.textMuted },
  stats: { flexDirection: "row", gap: 6 },
  stat: {
    flex: 1,
    minWidth: 0,
    alignItems: "center",
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: colors.surfaceAlt
  },
  statValue: { fontSize: 18, fontWeight: "700" },
  statLabel: { fontSize: 10, fontWeight: "600", color: colors.textMuted }
});
