import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { ChevronRight, Search, UserRound, Users } from "lucide-react-native";
import { useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { PrincipalStudentModal } from "@/features/principal/PrincipalStudentModal";
import { usePrincipalRoster } from "@/features/principal/usePrincipalRoster";
import { api } from "@/shared/api/client";
import { queryKeys } from "@/shared/api/queryKeys";
import type { PrincipalRosterStudent, StudentFormPayload } from "@/shared/api/types";
import { colors, radius } from "@/shared/theme/colors";
import { ErrorState } from "@/shared/ui/ErrorState";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import { PageSheet } from "@/shared/ui/PageSheet";
import { SheetStats } from "@/shared/ui/SheetStats";
import { themed } from "@/shared/theme/dynamic";

type StatusFilter = "" | "active" | "passive";

export function PrincipalSectionStudentsScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { classId, sectionId } = useLocalSearchParams<{ classId: string; sectionId: string }>();
  const query = usePrincipalRoster();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("");
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedStudent, setSelectedStudent] = useState<PrincipalRosterStudent | null>(null);

  const schoolClass = useMemo(
    () => (query.data?.classes ?? []).find((item) => item.id === classId) ?? null,
    [query.data?.classes, classId]
  );

  const section = useMemo(
    () => (query.data?.sections ?? []).find((item) => item.id === sectionId && item.classId === classId) ?? null,
    [query.data?.sections, classId, sectionId]
  );

  const sectionLabelById = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of query.data?.sections ?? []) {
      const className = (query.data?.classes ?? []).find((c) => c.id === item.classId)?.name ?? "—";
      map.set(item.id, `${className} / ${item.name}`);
    }
    return map;
  }, [query.data?.sections, query.data?.classes]);

  const students = useMemo(() => {
    const q = search.trim().toLocaleLowerCase("tr-TR");
    return (query.data?.students ?? [])
      .filter((item) => item.classId === classId && item.sectionId === sectionId)
      .filter((item) => !statusFilter || item.status === statusFilter)
      .filter((item) => {
        if (!q) return true;
        const blob = `${item.schoolNumber} ${item.firstName} ${item.lastName} ${item.guardianName} ${item.guardianPhone}`.toLocaleLowerCase("tr-TR");
        return blob.includes(q);
      })
      .sort((a, b) => `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`, "tr"));
  }, [query.data?.students, classId, sectionId, search, statusFilter]);

  const activeCount = useMemo(() => students.filter((item) => item.status === "active").length, [students]);

  const invalidate = () => void queryClient.invalidateQueries({ queryKey: queryKeys.principalRoster });

  const updateMut = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: StudentFormPayload }) => api.patchStudent(id, payload),
    onSuccess: invalidate
  });

  const deactivateMut = useMutation({
    mutationFn: (id: string) => api.patchStudent(id, { status: "passive" }),
    onSuccess: invalidate
  });

  if (!schoolClass || (!section && !query.isLoading)) {
    return (
      <PageSheet layout="stack" title="Şube">
        <ErrorState message="Sınıf veya şube bulunamadı." onRetry={() => router.back()} />
      </PageSheet>
    );
  }

  return (
    <>
      <PageSheet
        header={
          section ? (
            <SheetStats
              items={[
                { label: "Öğrenci", value: students.length },
                { label: "Aktif", value: activeCount },
                { label: "Kontenjan", value: section.capacity || "—" }
              ]}
            />
          ) : undefined
        }
        layout="stack"
        refreshing={query.isRefetching}
        subtitle={section ? (section.advisor ? `Danışman: ${section.advisor}` : "Danışman atanmadı") : undefined}
        title={section ? `${schoolClass.name} / ${section.name}` : schoolClass.name}
        onRefresh={() => void query.refetch()}
      >
        {query.isLoading ? <LoadingBlock /> : null}
        {query.isError ? <ErrorState message={query.error.message} onRetry={() => void query.refetch()} /> : null}

        {!query.isLoading && !query.isError && schoolClass && section ? (
          <>
            <View style={styles.searchWrap}>
              <Search color={colors.textMuted} size={18} strokeWidth={2} />
              <TextInput
                accessibilityLabel="Öğrenci ara"
                onChangeText={setSearch}
                placeholder="Ad, numara veya veli ara..."
                placeholderTextColor={colors.textMuted}
                style={styles.searchInput}
                value={search}
              />
            </View>

            <View style={styles.statusRow}>
              <FilterChip active={!statusFilter} label="Tümü" onPress={() => setStatusFilter("")} />
              <FilterChip active={statusFilter === "active"} label="Aktif" onPress={() => setStatusFilter("active")} />
              <FilterChip active={statusFilter === "passive"} label="Pasif" onPress={() => setStatusFilter("passive")} />
            </View>

            <View style={styles.sectionHead}>
              <Text accessibilityRole="header" style={styles.sectionTitle}>
                Öğrenciler
              </Text>
              <Text style={styles.sectionMeta}>{students.length} kayıt</Text>
            </View>

            {students.length === 0 ? (
              <View style={styles.emptyCard}>
                <View style={styles.emptyIcon}>
                  <Users color={colors.accent} size={22} strokeWidth={2} />
                </View>
                <Text style={styles.emptyTitle}>Öğrenci bulunamadı</Text>
                <Text style={styles.emptyHint}>Bu şubede filtreye uyan öğrenci kaydı yok.</Text>
              </View>
            ) : (
              students.map((student) => {
                const initials = `${student.firstName[0] ?? ""}${student.lastName[0] ?? ""}`.toUpperCase();
                const isActive = student.status === "active";

                return (
                  <Pressable
                    key={student.id}
                    accessibilityLabel={`${student.firstName} ${student.lastName}, No ${student.schoolNumber}, ${isActive ? "Aktif" : "Pasif"}`}
                    accessibilityRole="button"
                    onPress={() => {
                      setSelectedStudent(student);
                      setModalOpen(true);
                    }}
                    style={({ pressed }) => [styles.studentRow, pressed && styles.pressed]}
                  >
                    <View style={[styles.avatar, !isActive && styles.avatarPassive]}>
                      <Text style={styles.avatarText}>{initials || "?"}</Text>
                    </View>

                    <View style={styles.studentMain}>
                      <Text numberOfLines={1} style={styles.studentName}>
                        {student.firstName} {student.lastName}
                      </Text>
                      <Text numberOfLines={1} style={styles.studentMeta}>
                        No {student.schoolNumber}
                      </Text>
                      {student.guardianName ? (
                        <View style={styles.guardianRow}>
                          <UserRound color={colors.textMuted} size={11} strokeWidth={2.2} />
                          <Text numberOfLines={1} style={styles.guardianText}>
                            {student.guardianName}
                          </Text>
                        </View>
                      ) : null}
                    </View>

                    <View style={[styles.statusBadge, isActive ? styles.statusBadgeActive : styles.statusBadgePassive]}>
                      <Text style={[styles.statusBadgeText, isActive ? styles.statusBadgeTextActive : styles.statusBadgeTextPassive]}>
                        {isActive ? "Aktif" : "Pasif"}
                      </Text>
                    </View>

                    <ChevronRight color={colors.textMuted} size={16} strokeWidth={2.1} />
                  </Pressable>
                );
              })
            )}
          </>
        ) : null}
      </PageSheet>

      <PrincipalStudentModal
        classes={query.data?.classes ?? []}
        existingSchoolNumbers={(query.data?.students ?? []).map((item) => item.schoolNumber)}
        mode="manage"
        onClose={() => setModalOpen(false)}
        onCreate={async () => {}}
        onDeactivate={async (studentId) => {
          await deactivateMut.mutateAsync(studentId);
        }}
        onUpdate={async (studentId, payload) => {
          await updateMut.mutateAsync({ id: studentId, payload });
        }}
        sectionLabelById={sectionLabelById}
        student={selectedStudent}
        visible={modalOpen}
      />
    </>
  );
}

function FilterChip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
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

const styles = StyleSheet.create({
  pressed: { opacity: 0.8 },
  searchWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 12,
    minHeight: 48
  },
  searchInput: { flex: 1, fontSize: 15, color: colors.text, paddingVertical: 10 },
  sectionHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingHorizontal: 4,
    marginTop: 8
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.textMuted,
    textTransform: "uppercase",
    letterSpacing: 0.5
  },
  sectionMeta: { fontSize: 12.5, color: colors.textMuted },
  emptyCard: {
    alignItems: "center",
    gap: 8,
    paddingVertical: 28,
    paddingHorizontal: 24,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface
  },
  emptyIcon: {
    width: 52,
    height: 52,
    borderRadius: 18,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4
  },
  emptyTitle: { fontSize: 16, fontWeight: "600", color: colors.text, textAlign: "center" },
  emptyHint: { fontSize: 13.5, color: colors.textMuted, textAlign: "center", lineHeight: 19 },
  statusRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    minHeight: 40,
    justifyContent: "center",
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface
  },
  chipActive: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  chipText: { fontSize: 13, fontWeight: "600", color: colors.textSecondary },
  chipTextActive: { color: colors.primaryText },
  studentRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center"
  },
  avatarPassive: { backgroundColor: themed("#eef1f6", "#222c40") },
  avatarText: { color: colors.primaryText, fontSize: 15, fontWeight: "600" },
  studentMain: { flex: 1, gap: 2, minWidth: 0 },
  studentName: { fontSize: 15, fontWeight: "600", color: colors.text },
  studentMeta: { fontSize: 12.5, color: colors.textMuted },
  guardianRow: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 2 },
  guardianText: { fontSize: 12, color: colors.textMuted, flexShrink: 1 },
  statusBadge: { borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 4 },
  statusBadgeActive: { backgroundColor: colors.successSoft },
  statusBadgePassive: { backgroundColor: colors.dangerSoft },
  statusBadgeText: { fontSize: 11, fontWeight: "600" },
  statusBadgeTextActive: { color: colors.success },
  statusBadgeTextPassive: { color: colors.danger }
});
