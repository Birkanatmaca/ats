import { useRouter } from "expo-router";
import { CalendarDays, ChevronLeft, ChevronRight, DoorOpen, Search } from "lucide-react-native";
import { useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { getClassTone, sortSections } from "@/features/principal/classUtils";
import { PrincipalPendingAttendanceCard } from "@/features/principal/PrincipalPendingAttendanceCard";
import { usePrincipalRoster } from "@/features/principal/usePrincipalRoster";
import { api } from "@/shared/api/client";
import { queryKeys } from "@/shared/api/queryKeys";
import { colors, radius } from "@/shared/theme/colors";
import { ErrorState } from "@/shared/ui/ErrorState";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import { PageSheet } from "@/shared/ui/PageSheet";
import { SheetStats } from "@/shared/ui/SheetStats";

function todayIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function shiftDate(iso: string, days: number) {
  const [y, m, d] = iso.split("-").map(Number);
  const next = new Date(y, m - 1, d + days);
  return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}-${String(next.getDate()).padStart(2, "0")}`;
}

function formatDisplayDate(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("tr-TR", {
    weekday: "long",
    day: "numeric",
    month: "long"
  });
}

function isToday(iso: string) {
  return iso === todayIso();
}

export function PrincipalAttendanceScreen() {
  const router = useRouter();
  const [date, setDate] = useState(todayIso());
  const [search, setSearch] = useState("");
  const rosterQ = usePrincipalRoster();
  const reportQ = useQuery({
    queryKey: queryKeys.principalAttendanceToday(date),
    queryFn: () => api.attendanceToday(date)
  });
  const summaryQ = useQuery({
    queryKey: queryKeys.principalSummary,
    queryFn: () => api.dashboard(),
    enabled: isToday(date)
  });

  const classNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of rosterQ.data?.classes ?? []) {
      map.set(item.id, item.name);
    }
    return map;
  }, [rosterQ.data?.classes]);

  const sectionRows = useMemo(() => {
    const statusByStudent = new Map((reportQ.data?.records ?? []).map((r) => [r.studentId, r.status]));
    const studentsBySection = new Map<string, number>();
    const recordedBySection = new Map<string, number>();
    const absentBySection = new Map<string, number>();

    for (const student of rosterQ.data?.students ?? []) {
      if (!student.sectionId) continue;
      studentsBySection.set(student.sectionId, (studentsBySection.get(student.sectionId) ?? 0) + 1);
      const status = statusByStudent.get(student.id);
      if (!status || status === "unknown") continue;
      recordedBySection.set(student.sectionId, (recordedBySection.get(student.sectionId) ?? 0) + 1);
      if (status === "absent" || status === "late") {
        absentBySection.set(student.sectionId, (absentBySection.get(student.sectionId) ?? 0) + 1);
      }
    }

    const q = search.trim().toLocaleLowerCase("tr-TR");
    return sortSections(rosterQ.data?.sections ?? [])
      .map((section) => {
        const total = studentsBySection.get(section.id) ?? 0;
        const recorded = recordedBySection.get(section.id) ?? 0;
        const absent = absentBySection.get(section.id) ?? 0;
        const pct = total ? Math.round((recorded / total) * 100) : 0;
        const className = classNameById.get(section.classId) ?? section.gradeLevel;
        return { section, className, total, recorded, absent, pct };
      })
      .filter((row) => {
        if (!q) return true;
        return (
          row.className.toLocaleLowerCase("tr-TR").includes(q) ||
          row.section.name.toLocaleLowerCase("tr-TR").includes(q) ||
          row.section.gradeLevel.toLocaleLowerCase("tr-TR").includes(q)
        );
      });
  }, [rosterQ.data, reportQ.data, search, classNameById]);

  const stats = useMemo(() => {
    const totalStudents = sectionRows.reduce((sum, row) => sum + row.total, 0);
    const recorded = sectionRows.reduce((sum, row) => sum + row.recorded, 0);
    const absent = sectionRows.reduce((sum, row) => sum + row.absent, 0);
    const pct = totalStudents ? Math.round((recorded / totalStudents) * 100) : 0;
    const present = Math.max(recorded - absent, 0);
    return { sections: sectionRows.length, totalStudents, recorded, absent, present, pct };
  }, [sectionRows]);

  const refreshing = rosterQ.isRefetching || reportQ.isRefetching;
  const onRefresh = () => {
    void rosterQ.refetch();
    void reportQ.refetch();
    if (isToday(date)) {
      void summaryQ.refetch();
    }
  };

  if (rosterQ.isLoading || reportQ.isLoading) {
    return (
      <PageSheet layout="stack" subtitle={formatDisplayDate(date)} title="Yoklama">
        <LoadingBlock />
      </PageSheet>
    );
  }

  return (
    <PageSheet
      header={
        <SheetStats
          items={[
            { label: "Geldi", value: stats.present },
            { label: "Devamsız", value: stats.absent },
            { label: "Şube", value: stats.sections },
            { label: "Tamamlanan", value: `%${stats.pct}` }
          ]}
        />
      }
      layout="stack"
      refreshing={refreshing}
      subtitle="Günlük yoklama özeti"
      title="Yoklama"
      onRefresh={onRefresh}
    >
      {isToday(date) ? <PrincipalPendingAttendanceCard summary={summaryQ.data} /> : null}

      <View style={styles.dateRow}>
        <Pressable accessibilityRole="button" accessibilityLabel="Önceki gün" onPress={() => setDate((current) => shiftDate(current, -1))} style={styles.dateNavBtn}>
          <ChevronLeft color={colors.primary} size={20} />
        </Pressable>
        <View style={styles.dateCenter}>
          <CalendarDays color={colors.primary} size={16} />
          <Text style={styles.dateLabel}>{formatDisplayDate(date)}</Text>
          {isToday(date) ? <View style={styles.todayBadge}><Text style={styles.todayBadgeText}>Bugün</Text></View> : null}
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Sonraki gün" onPress={() => setDate((current) => shiftDate(current, 1))} style={styles.dateNavBtn}>
          <ChevronRight color={colors.primary} size={20} />
        </Pressable>
      </View>

      {!isToday(date) ? (
        <Pressable accessibilityRole="button" onPress={() => setDate(todayIso())} style={styles.todayJump}>
          <Text style={styles.todayJumpText}>Bugüne dön</Text>
        </Pressable>
      ) : null}

      <View style={styles.progressCard}>
        <View style={styles.progressHead}>
          <Text style={styles.progressTitle}>Yoklama durumu</Text>
          <Text style={styles.progressPct}>%{stats.pct}</Text>
        </View>
        <View style={styles.statsProgressTrack}>
          <View style={[styles.statsProgressFill, { width: `${stats.pct}%` }]} />
        </View>
        <Text style={styles.statsProgressCaption}>
          {stats.recorded}/{stats.totalStudents} öğrenci işaretlendi
        </Text>
      </View>

      <View style={styles.searchWrap}>
        <Search color={colors.textMuted} size={18} />
        <TextInput
          accessibilityLabel="Sınıf veya şube ara"
          onChangeText={setSearch}
          placeholder="Sınıf veya şube ara..."
          placeholderTextColor={colors.textMuted}
          style={styles.searchInput}
          value={search}
        />
      </View>

      {reportQ.isError ? <ErrorState message={reportQ.error.message} onRetry={onRefresh} /> : null}
      {rosterQ.isError ? <ErrorState message={rosterQ.error.message} onRetry={onRefresh} /> : null}

      <Text accessibilityRole="header" style={styles.sectionHeading}>Şube listesi</Text>

      {sectionRows.map(({ section, className, total, recorded, absent, pct }) => {
        const tone = getClassTone(className);
        return (
          <Pressable
            accessibilityRole="button"
            key={section.id}
            accessibilityLabel={`${className} ${section.name} şubesi, ${recorded}/${total} işaretlendi, ${absent} devamsız`}
            onPress={() =>
              router.push({
                pathname: "/(app)/principal/attendance/[classId]",
                params: { classId: section.classId, date, sectionName: section.name, className }
              })
            }
            style={({ pressed }) => [styles.sectionCard, pressed && styles.sectionCardPressed]}
          >
            <View style={[styles.sectionBadge, { backgroundColor: tone.badge }]}>
              <Text style={[styles.sectionBadgeText, { color: tone.color }]}>{section.name}</Text>
            </View>
            <View style={styles.sectionBody}>
              <Text style={styles.sectionTitle}>{className}</Text>
              <Text style={styles.sectionMeta}>
                {recorded}/{total} işaretlendi · {absent} devamsız
              </Text>
              <View style={styles.progressTrack}>
                <View style={[styles.progressFill, { width: `${pct}%`, backgroundColor: tone.color }]} />
              </View>
            </View>
            <DoorOpen color={colors.textMuted} size={18} />
          </Pressable>
        );
      })}

      {sectionRows.length === 0 ? (
        <View style={styles.emptyWrap}>
          <Text style={styles.emptyTitle}>Şube bulunamadı</Text>
          <Text style={styles.emptyText}>Arama kriterlerinizi değiştirin veya sınıf kayıtlarını kontrol edin.</Text>
        </View>
      ) : null}
    </PageSheet>
  );
}

const styles = StyleSheet.create({
  progressCard: {
    gap: 8,
    padding: 14,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface
  },
  progressHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  progressTitle: { flex: 1, fontSize: 15, fontWeight: "600", color: colors.text },
  progressPct: { fontSize: 15, fontWeight: "700", color: colors.success },
  statsProgressTrack: { height: 8, borderRadius: radius.pill, backgroundColor: colors.border, overflow: "hidden" },
  statsProgressFill: { height: "100%", borderRadius: radius.pill, backgroundColor: colors.success },
  statsProgressCaption: { fontSize: 12.5, color: colors.textMuted },
  dateRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8
  },
  dateNavBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center"
  },
  dateCenter: {
    flex: 1,
    minHeight: 40,
    borderRadius: 14,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 12
  },
  dateLabel: { fontSize: 13, fontWeight: "600", color: colors.text, flexShrink: 1 },
  todayBadge: {
    backgroundColor: colors.accentLight,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3
  },
  todayBadgeText: { fontSize: 10, fontWeight: "600", color: colors.accent },
  todayJump: { alignSelf: "flex-start", minHeight: 40, justifyContent: "center", paddingHorizontal: 4 },
  todayJumpText: { color: colors.accent, fontWeight: "600", fontSize: 13 },
  searchWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    paddingHorizontal: 14,
    minHeight: 46
  },
  searchInput: { flex: 1, fontSize: 15, color: colors.text, paddingVertical: 10 },
  sectionHeading: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.textMuted,
    textTransform: "uppercase",
    letterSpacing: 0.5,
    paddingHorizontal: 4
  },
  sectionCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: 14
  },
  sectionCardPressed: { opacity: 0.92 },
  sectionBadge: {
    width: 42,
    height: 42,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center"
  },
  sectionBadgeText: { fontSize: 16, fontWeight: "600" },
  sectionBody: { flex: 1, gap: 4 },
  sectionTitle: { fontSize: 16, fontWeight: "600", color: colors.text },
  sectionMeta: { fontSize: 12, color: colors.textMuted },
  progressTrack: {
    height: 6,
    borderRadius: 999,
    backgroundColor: colors.border,
    overflow: "hidden",
    marginTop: 4
  },
  progressFill: { height: "100%", borderRadius: 999 },
  emptyWrap: {
    alignItems: "center",
    paddingVertical: 28,
    paddingHorizontal: 16,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface
  },
  emptyTitle: { fontSize: 16, fontWeight: "600", color: colors.text },
  emptyText: { fontSize: 13, color: colors.textMuted, textAlign: "center", marginTop: 6, lineHeight: 18 }
});
