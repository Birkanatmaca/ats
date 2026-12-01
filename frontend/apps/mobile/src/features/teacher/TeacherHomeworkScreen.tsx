import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { CalendarClock, ChevronRight, ClipboardCheck, Plus } from "lucide-react-native";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { daysUntil, dueRelativeLabel, formatDueDate, teacherClassOptions } from "@/features/homework/homeworkUtils";
import { TeacherHomeworkCreateSheet } from "@/features/teacher/TeacherHomeworkCreateSheet";
import { api } from "@/shared/api/client";
import { queryKeys } from "@/shared/api/queryKeys";
import type { CreateHomeworkInput, HomeworkAssignment } from "@/shared/api/types";
import { tabBarClearance } from "@/shared/navigation/tabBarMetrics";
import { accentFor, colors } from "@/shared/theme/colors";
import { useIsTablet } from "@/shared/ui/useResponsiveLayout";
import { themed } from "@/shared/theme/dynamic";
import { ErrorState } from "@/shared/ui/ErrorState";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import { PageSheet } from "@/shared/ui/PageSheet";
import { platformShadow } from "@/shared/ui/platformShadow";
import { TabletColumns } from "@/shared/ui/TabletColumns";

type Scope = "active" | "past";

/**
 * Öğretmenin verdiği ödevler. Üstte mavi alanda üç özet, altında beyaz alanda sınıf etiketleri
 * ve ödev kartları. Karta dokununca ödevin kontrol ve teslim ekranı açılır.
 */
export function TeacherHomeworkScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const isTablet = useIsTablet();
  const [classFilter, setClassFilter] = useState("");
  const [scope, setScope] = useState<Scope>("active");
  const [createOpen, setCreateOpen] = useState(false);

  const listQ = useQuery({ queryKey: queryKeys.homeworkAssignments, queryFn: () => api.homeworkAssignments() });
  const calendarQ = useQuery({ queryKey: queryKeys.teacherCalendar, queryFn: () => api.teacherCalendar() });

  const classes = useMemo(() => teacherClassOptions(calendarQ.data ?? []), [calendarQ.data]);
  const assignments = useMemo(() => listQ.data ?? [], [listQ.data]);
  const isActive = (item: HomeworkAssignment) => (daysUntil(item.dueDate) ?? -1) >= 0;

  const activeCount = assignments.filter(isActive).length;
  const toGrade = assignments.reduce((sum, item) => sum + Math.max(0, item.submissionCount - item.gradedCount), 0);
  const dueToday = assignments.filter((item) => daysUntil(item.dueDate) === 0).length;

  const visible = useMemo(() => {
    const scoped = assignments.filter((item) => (scope === "active" ? isActive(item) : !isActive(item)));
    const filtered = classFilter ? scoped.filter((item) => item.classId === classFilter) : scoped;
    // Süresi devam edenlerde en yakın teslim üstte; geçmişte en yeni üstte.
    return filtered.sort((a, b) => (scope === "active" ? a.dueDate.localeCompare(b.dueDate) : b.dueDate.localeCompare(a.dueDate)));
  }, [assignments, classFilter, scope]);

  const createMut = useMutation({
    mutationFn: (payload: CreateHomeworkInput) => api.createHomeworkAssignment(payload),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: queryKeys.homeworkAssignments })
  });

  const header = (
    <View style={styles.stats}>
      <Stat label="devam eden" value={activeCount} />
      <Stat label="bugün teslim" value={dueToday} />
      <Stat label="puanlanacak" value={toGrade} />
    </View>
  );

  return (
    <View style={styles.root}>
      <PageSheet
        header={header}
        refreshing={listQ.isRefetching}
        subtitle="Verdiğiniz ödevler, kontrol ve teslimler"
        title="Ödevler"
        onRefresh={() => {
          void listQ.refetch();
          void calendarQ.refetch();
        }}
      >
        <View accessibilityRole="tablist" style={styles.toggle}>
          {(["active", "past"] as const).map((value) => {
            const selected = scope === value;
            return (
              <Pressable
                key={value}
                accessibilityRole="tab"
                accessibilityState={{ selected }}
                onPress={() => setScope(value)}
                style={[styles.toggleBtn, selected && styles.toggleBtnActive]}
              >
                <Text style={[styles.toggleText, selected && styles.toggleTextActive]}>
                  {value === "active" ? `Devam eden (${activeCount})` : `Süresi dolan (${assignments.length - activeCount})`}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {classes.length > 1 ? (
          <ScrollView horizontal contentContainerStyle={styles.chips} showsHorizontalScrollIndicator={false} style={styles.chipScroll}>
            <Chip active={!classFilter} label="Tüm sınıflar" onPress={() => setClassFilter("")} />
            {classes.map((option) => (
              <Chip
                key={option.classId}
                active={classFilter === option.classId}
                label={option.className}
                onPress={() => setClassFilter(option.classId)}
              />
            ))}
          </ScrollView>
        ) : null}

        {listQ.isLoading ? <LoadingBlock /> : null}
        {listQ.isError ? <ErrorState message={listQ.error.message} onRetry={() => void listQ.refetch()} /> : null}

        {!listQ.isLoading && !listQ.isError && visible.length === 0 ? (
          <View style={styles.empty}>
            <View style={styles.emptyIcon}>
              <ClipboardCheck color={colors.primaryText} size={24} strokeWidth={2.1} />
            </View>
            <Text style={styles.emptyTitle}>
              {assignments.length === 0 ? "Henüz ödev vermediniz" : scope === "active" ? "Süresi devam eden ödev yok" : "Süresi dolan ödev yok"}
            </Text>
            <Text style={styles.emptyText}>Sağ alttaki düğmeyle sınıfınıza yeni bir ödev verebilirsiniz.</Text>
          </View>
        ) : null}

        <TabletColumns>
          {visible.map((item) => (
            <AssignmentCard
              key={item.id}
              item={item}
              onPress={() => router.push(`/(app)/teacher/homework/${encodeURIComponent(item.id)}` as never)}
            />
          ))}
        </TabletColumns>
      </PageSheet>

      <Pressable
        accessibilityLabel="Yeni ödev ver"
        accessibilityRole="button"
        onPress={() => setCreateOpen(true)}
        style={({ pressed }) => [
          styles.fab,
          { bottom: isTablet ? insets.bottom + 28 : tabBarClearance(insets.bottom) + 10 },
          platformShadow("0 10px 24px rgba(29,78,216,0.36)", {
            shadowColor: "#1d4ed8",
            shadowOffset: { width: 0, height: 8 },
            shadowOpacity: 0.32,
            shadowRadius: 14,
            elevation: 8
          }),
          pressed && styles.fabPressed
        ]}
      >
        <Plus color="#ffffff" size={20} strokeWidth={2.6} />
        <Text style={styles.fabText}>Yeni ödev</Text>
      </Pressable>

      <TeacherHomeworkCreateSheet
        classes={classes}
        initialClassId={classFilter || undefined}
        saving={createMut.isPending}
        visible={createOpen}
        onClose={() => setCreateOpen(false)}
        onSubmit={async (payload) => {
          await createMut.mutateAsync(payload);
        }}
      />
    </View>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text numberOfLines={1} style={styles.statLabel}>
        {label}
      </Text>
    </View>
  );
}

function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={[styles.chip, active && styles.chipActive]}
    >
      <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
    </Pressable>
  );
}

function AssignmentCard({ item, onPress }: { item: HomeworkAssignment; onPress: () => void }) {
  const total = item.studentCount;
  const ratio = total > 0 ? Math.min(1, item.submissionCount / total) : 0;
  const toGrade = Math.max(0, item.submissionCount - item.gradedCount);
  const remaining = daysUntil(item.dueDate);
  const closed = remaining !== null && remaining < 0;
  const today = remaining === 0;
  const tone = accentFor(item.className ?? "");

  return (
    <Pressable
      accessibilityLabel={`${item.className ?? ""} ${item.course}, ${item.title}`}
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <View style={styles.cardTop}>
        <View style={[styles.classTag, { backgroundColor: tone.bg }]}>
          <Text style={[styles.classTagText, { color: tone.fg }]}>{item.className ?? "Sınıf"}</Text>
        </View>
        <Text numberOfLines={1} style={styles.course}>
          {item.course || "Ödev"}
        </Text>
        {today ? (
          <View style={styles.todayTag}>
            <Text style={styles.todayTagText}>Bugün</Text>
          </View>
        ) : null}
        <ChevronRight color={colors.textMuted} size={18} strokeWidth={2.2} />
      </View>

      <Text numberOfLines={2} style={styles.cardTitle}>
        {item.title}
      </Text>

      <View style={styles.dueRow}>
        <CalendarClock color={closed ? colors.textMuted : colors.primaryText} size={14} strokeWidth={2.2} />
        <Text style={[styles.dueText, !closed && { color: colors.primaryText }]}>
          {formatDueDate(item.dueDate)} · {closed ? "süre doldu" : dueRelativeLabel(item.dueDate)}
        </Text>
      </View>

      <View style={styles.progressTrack}>
        <View style={[styles.progressFill, { width: `${Math.round(ratio * 100)}%` }]} />
      </View>

      <View style={styles.cardFoot}>
        <Text style={styles.footText}>
          <Text style={styles.footStrong}>{item.submissionCount}</Text>/{total} teslim
        </Text>
        {toGrade > 0 ? (
          <View style={styles.gradeTag}>
            <Text style={styles.gradeTagText}>{toGrade} değerlendirilecek</Text>
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  stats: { flexDirection: "row", gap: 8 },
  stat: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 18,
    backgroundColor: "rgba(255,255,255,0.16)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.22)",
    gap: 1
  },
  statValue: { fontSize: 24, fontWeight: "700", color: "#ffffff", letterSpacing: -0.5 },
  statLabel: { fontSize: 11.5, fontWeight: "600", color: "rgba(255,255,255,0.88)" },
  toggle: {
    flexDirection: "row",
    padding: 4,
    borderRadius: 16,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border
  },
  toggleBtn: { flex: 1, minHeight: 40, alignItems: "center", justifyContent: "center", borderRadius: 12 },
  toggleBtnActive: { backgroundColor: colors.primary },
  toggleText: { fontSize: 13.5, fontWeight: "600", color: colors.textMuted },
  toggleTextActive: { color: "#ffffff" },
  chipScroll: { flexGrow: 0 },
  chips: { gap: 8 },
  chip: {
    minHeight: 36,
    paddingHorizontal: 14,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 999,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border
  },
  chipActive: { backgroundColor: colors.primarySoft, borderColor: colors.primaryBorder },
  chipText: { fontSize: 13, fontWeight: "500", color: colors.textSecondary },
  chipTextActive: { color: colors.primaryText, fontWeight: "600" },
  empty: {
    alignItems: "center",
    gap: 6,
    paddingVertical: 32,
    paddingHorizontal: 22,
    borderRadius: 22,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border
  },
  emptyIcon: {
    width: 54,
    height: 54,
    borderRadius: 27,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.primarySoft,
    marginBottom: 4
  },
  emptyTitle: { fontSize: 16, fontWeight: "600", color: colors.text },
  emptyText: { fontSize: 13.5, lineHeight: 19, color: colors.textMuted, textAlign: "center" },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    gap: 10
  },
  pressed: { opacity: 0.7 },
  cardTop: { flexDirection: "row", alignItems: "center", gap: 8 },
  classTag: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: 8 },
  classTagText: { fontSize: 12.5, fontWeight: "700" },
  course: { flex: 1, fontSize: 13, fontWeight: "500", color: colors.textMuted },
  todayTag: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999, backgroundColor: "rgba(252, 62, 30, 0.12)" },
  todayTagText: { fontSize: 11.5, fontWeight: "700", color: "#fc3e1e" },
  cardTitle: { fontSize: 17, lineHeight: 23, fontWeight: "600", color: colors.text, letterSpacing: -0.2 },
  dueRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  dueText: { fontSize: 13, fontWeight: "500", color: colors.textMuted },
  progressTrack: { height: 6, borderRadius: 999, backgroundColor: themed("#eef1f6", "#222c40"), overflow: "hidden" },
  progressFill: { height: "100%", borderRadius: 999, backgroundColor: colors.primary },
  cardFoot: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  footText: { fontSize: 13, color: colors.textMuted },
  footStrong: { fontWeight: "700", color: colors.text },
  gradeTag: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: colors.warningSoft },
  gradeTagText: { fontSize: 12, fontWeight: "600", color: colors.warning },
  fab: {
    position: "absolute",
    right: 18,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 54,
    paddingLeft: 18,
    paddingRight: 22,
    borderRadius: 27,
    backgroundColor: colors.primary
  },
  fabPressed: { opacity: 0.9, transform: [{ scale: 0.97 }] },
  fabText: { fontSize: 15, fontWeight: "600", color: "#ffffff" }
});
