import { TabletColumns } from "@/shared/ui/TabletColumns";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  Plus,
  Search,
  School,
  SlidersHorizontal,
  Users
} from "lucide-react-native";
import { useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { PrincipalStudentModal } from "@/features/principal/PrincipalStudentModal";
import { api } from "@/shared/api/client";
import { queryKeys } from "@/shared/api/queryKeys";
import type { PrincipalRosterStudent, StudentFormPayload } from "@/shared/api/types";
import { colors, radius } from "@/shared/theme/colors";
import { ErrorState } from "@/shared/ui/ErrorState";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import { PageSheet } from "@/shared/ui/PageSheet";
import { SheetStats } from "@/shared/ui/SheetStats";
import { themed } from "@/shared/theme/dynamic";

const PAGE_SIZE = 12;

type StatusFilter = "" | "active" | "passive";

/**
 * `embedded`: yetki verilmiş öğretmenin kendi kabuğunda açılır; geri düğmesi çıkar ve
 * yalnızca müdür ekranlarına giden "Import geçmişi" satırı gizlenir.
 */
export function PrincipalStudentsScreen({ embedded = false }: { embedded?: boolean }) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [filterClassId, setFilterClassId] = useState("");
  const [filterStatus, setFilterStatus] = useState<StatusFilter>("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [classDropdownOpen, setClassDropdownOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<"create" | "manage">("manage");
  const [selectedStudent, setSelectedStudent] = useState<PrincipalRosterStudent | null>(null);

  const query = useQuery({ queryKey: queryKeys.principalRoster, queryFn: () => api.principalRoster() });

  const classNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of query.data?.classes ?? []) {
      map.set(item.id, item.name);
    }
    return map;
  }, [query.data?.classes]);

  const sectionLabelById = useMemo(() => {
    const map = new Map<string, string>();
    for (const section of query.data?.sections ?? []) {
      const className = classNameById.get(section.classId) ?? "—";
      map.set(section.id, `${className} / ${section.name}`);
    }
    return map;
  }, [query.data?.sections, classNameById]);

  const stats = useMemo(() => {
    const students = query.data?.students ?? [];
    const active = students.filter((item) => item.status === "active").length;
    return {
      total: students.length,
      active
    };
  }, [query.data?.students]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const students = [...(query.data?.students ?? [])].sort((a, b) => {
      const classA = classNameById.get(a.classId) ?? "";
      const classB = classNameById.get(b.classId) ?? "";
      if (classA !== classB) return classA.localeCompare(classB, "tr");
      return `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`, "tr");
    });

    return students.filter((item) => {
      if (filterClassId && item.classId !== filterClassId) return false;
      if (filterStatus && item.status !== filterStatus) return false;
      if (!q) return true;

      const blob = `${item.schoolNumber} ${item.firstName} ${item.lastName} ${item.guardianName} ${item.guardianPhone} ${
        classNameById.get(item.classId) ?? ""
      } ${sectionLabelById.get(item.sectionId) ?? ""}`.toLowerCase();
      return blob.includes(q);
    });
  }, [query.data?.students, search, filterClassId, filterStatus, classNameById, sectionLabelById]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const hasActiveFilters = Boolean(search.trim() || filterClassId || filterStatus);
  const activeFilterCount = Number(Boolean(filterClassId)) + Number(Boolean(filterStatus));
  const selectedClassLabel = filterClassId ? (classNameById.get(filterClassId) ?? "Sınıf") : "Tüm sınıflar";

  useEffect(() => {
    setPage(1);
  }, [search, filterClassId, filterStatus]);

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  const paginated = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, page]);

  const existingSchoolNumbers = useMemo(
    () => (query.data?.students ?? []).map((item) => item.schoolNumber),
    [query.data?.students]
  );

  const activeRate = stats.total > 0 ? Math.round((stats.active / stats.total) * 100) : 0;

  const invalidate = () => void queryClient.invalidateQueries({ queryKey: queryKeys.principalRoster });

  const createMut = useMutation({
    mutationFn: (payload: StudentFormPayload) => api.createStudent(payload),
    onSuccess: invalidate
  });

  const updateMut = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: StudentFormPayload }) => api.patchStudent(id, payload),
    onSuccess: invalidate
  });

  const deactivateMut = useMutation({
    mutationFn: (id: string) => api.patchStudent(id, { status: "passive" }),
    onSuccess: invalidate
  });

  function openCreate() {
    setModalMode("create");
    setSelectedStudent(null);
    setModalOpen(true);
  }

  function openManage(student: PrincipalRosterStudent) {
    setModalMode("manage");
    setSelectedStudent(student);
    setModalOpen(true);
  }

  function clearFilters() {
    setSearch("");
    setFilterClassId("");
    setFilterStatus("");
    setClassDropdownOpen(false);
  }

  function toggleFilters() {
    setFiltersOpen((current) => {
      if (current) setClassDropdownOpen(false);
      return !current;
    });
  }

  function selectClass(classId: string) {
    setFilterClassId(classId);
    setClassDropdownOpen(false);
  }

  return (
    <>
      <PageSheet
        header={
          <SheetStats
            items={[
              { label: "Toplam kayıt", value: stats.total },
              { label: "Aktif oran", value: `%${activeRate}` }
            ]}
          />
        }
        layout={embedded ? "stack" : "tab"}
        refreshing={query.isRefetching}
        subtitle="Kayıt, sınıf ve devamsızlık yönetimi"
        title="Öğrenciler"
        trailing={
          <Pressable
            accessibilityLabel="Öğrenci ekle"
            accessibilityRole="button"
            hitSlop={8}
            onPress={openCreate}
            style={({ pressed }) => [styles.barBtn, pressed && styles.pressed]}
          >
            <Plus color="#ffffff" size={22} strokeWidth={2.3} />
          </Pressable>
        }
        onRefresh={() => void query.refetch()}
      >
        {embedded ? null : (
          <Pressable
            accessibilityLabel="Import geçmişi"
            accessibilityRole="button"
            onPress={() => router.push("/(app)/principal/student-imports" as never)}
            style={({ pressed }) => [styles.linkRow, pressed && styles.pressed]}
          >
            <View style={styles.linkIcon}>
              <FileSpreadsheet color={colors.accent} size={19} strokeWidth={2.1} />
            </View>
            <View style={styles.linkCopy}>
              <Text style={styles.linkTitle}>Import geçmişi</Text>
              <Text numberOfLines={1} style={styles.linkHint}>
                Toplu öğrenci aktarımlarını inceleyin
              </Text>
            </View>
            <ChevronRight color={colors.textMuted} size={18} strokeWidth={2.1} />
          </Pressable>
        )}

        {query.isLoading ? <LoadingBlock /> : null}
        {query.isError ? <ErrorState message={query.error.message} onRetry={() => void query.refetch()} /> : null}

        {!query.isLoading && !query.isError ? (
          <>
            <View style={styles.filtersCard}>
              <View style={styles.searchFilterRow}>
                <View style={styles.searchWrap}>
                  <Search color={colors.textMuted} size={18} strokeWidth={2} />
                  <TextInput
                    accessibilityLabel="Öğrenci ara"
                    onChangeText={setSearch}
                    placeholder="Ad, numara veya sınıf ara..."
                    placeholderTextColor={colors.textMuted}
                    style={styles.searchInput}
                    value={search}
                  />
                </View>

                <Pressable
                  accessibilityLabel={activeFilterCount > 0 ? `Filtreler, ${activeFilterCount} etkin` : "Filtreler"}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: filtersOpen }}
                  onPress={toggleFilters}
                  style={({ pressed }) => [styles.filterBtn, filtersOpen && styles.filterBtnActive, pressed && styles.pressed]}
                >
                  <SlidersHorizontal
                    color={filtersOpen || activeFilterCount > 0 ? colors.accent : colors.textMuted}
                    size={18}
                    strokeWidth={2.2}
                  />
                  {activeFilterCount > 0 ? (
                    <View style={styles.filterBadge}>
                      <Text style={styles.filterBadgeText}>{activeFilterCount}</Text>
                    </View>
                  ) : null}
                </Pressable>
              </View>

              {filtersOpen ? (
                <View style={styles.filtersPanel}>
                  <Text style={styles.filterLabel}>Sınıf</Text>
                  <View style={styles.dropdownWrap}>
                    <Pressable
                      accessibilityLabel={`Sınıf filtresi: ${selectedClassLabel}`}
                      accessibilityRole="button"
                      accessibilityState={{ expanded: classDropdownOpen }}
                      onPress={() => setClassDropdownOpen((current) => !current)}
                      style={({ pressed }) => [styles.dropdownTrigger, pressed && styles.dropdownTriggerPressed]}
                    >
                      <Text numberOfLines={1} style={styles.dropdownTriggerText}>
                        {selectedClassLabel}
                      </Text>
                      <ChevronDown
                        color={colors.textMuted}
                        size={18}
                        strokeWidth={2.2}
                        style={classDropdownOpen ? { transform: [{ rotate: "180deg" }] } : undefined}
                      />
                    </Pressable>

                    {classDropdownOpen ? (
                      <View style={styles.dropdownMenu}>
                        <DropdownOption
                          active={!filterClassId}
                          isLast={!(query.data?.classes ?? []).length}
                          label="Tüm sınıflar"
                          onPress={() => selectClass("")}
                        />
                        {(query.data?.classes ?? []).map((item, index, items) => (
                          <DropdownOption
                            key={item.id}
                            active={filterClassId === item.id}
                            isLast={index === items.length - 1}
                            label={item.name}
                            onPress={() => selectClass(item.id)}
                          />
                        ))}
                      </View>
                    ) : null}
                  </View>

                  <Text style={styles.filterLabel}>Durum</Text>
                  <View style={styles.statusRow}>
                    <FilterChip active={!filterStatus} label="Tümü" onPress={() => setFilterStatus("")} />
                    <FilterChip active={filterStatus === "active"} label="Aktif" onPress={() => setFilterStatus("active")} />
                    <FilterChip active={filterStatus === "passive"} label="Pasif" onPress={() => setFilterStatus("passive")} />
                  </View>

                  {hasActiveFilters ? (
                    <Pressable accessibilityRole="button" onPress={clearFilters} style={({ pressed }) => [styles.clearBtn, pressed && styles.pressed]}>
                      <Text style={styles.clearBtnText}>Filtreleri temizle</Text>
                    </Pressable>
                  ) : null}
                </View>
              ) : null}
            </View>

            <View style={styles.sectionHead}>
              <Text accessibilityRole="header" style={styles.sectionTitle}>
                Öğrenci listesi
              </Text>
              <Text style={styles.sectionMeta}>
                {filtered.length} sonuç · sayfa {page}/{totalPages}
              </Text>
            </View>

            {paginated.length === 0 ? (
              <View style={styles.emptyCard}>
                <View style={styles.emptyIcon}>
                  <Users color={colors.accent} size={22} strokeWidth={2} />
                </View>
                <Text style={styles.emptyTitle}>{stats.total === 0 ? "Henüz öğrenci yok" : "Öğrenci bulunamadı"}</Text>
                <Text style={styles.emptyHint}>
                  {stats.total === 0
                    ? "İlk öğrenciyi eklemek için sağ üstteki artı düğmesini kullanın."
                    : "Arama veya filtre kriterlerini değiştirin."}
                </Text>
              </View>
            ) : (
              <TabletColumns>
                {paginated.map((student) => (
                  <StudentRow
                    key={student.id}
                    className={classNameById.get(student.classId) ?? "—"}
                    onOpen={() => openManage(student)}
                    student={student}
                  />
                ))}
              </TabletColumns>
            )}

            {filtered.length > 0 ? (
              <View style={styles.pagination}>
                <Pressable
                  accessibilityLabel="Önceki sayfa"
                  accessibilityRole="button"
                  accessibilityState={{ disabled: page <= 1 }}
                  disabled={page <= 1}
                  hitSlop={6}
                  onPress={() => setPage((current) => Math.max(1, current - 1))}
                  style={[styles.pageBtn, page <= 1 && styles.pageBtnDisabled]}
                >
                  <ChevronLeft color={page <= 1 ? colors.textMuted : colors.accent} size={18} strokeWidth={2.4} />
                </Pressable>
                <View style={styles.pageCenter}>
                  <Text style={styles.pageLabel}>
                    Sayfa {page} / {totalPages}
                  </Text>
                  <Text style={styles.pageMeta}>Her sayfada {PAGE_SIZE} öğrenci</Text>
                </View>
                <Pressable
                  accessibilityLabel="Sonraki sayfa"
                  accessibilityRole="button"
                  accessibilityState={{ disabled: page >= totalPages }}
                  disabled={page >= totalPages}
                  hitSlop={6}
                  onPress={() => setPage((current) => Math.min(totalPages, current + 1))}
                  style={[styles.pageBtn, page >= totalPages && styles.pageBtnDisabled]}
                >
                  <ChevronRight color={page >= totalPages ? colors.textMuted : colors.accent} size={18} strokeWidth={2.4} />
                </Pressable>
              </View>
            ) : null}
          </>
        ) : null}
      </PageSheet>

      <PrincipalStudentModal
        classes={query.data?.classes ?? []}
        existingSchoolNumbers={existingSchoolNumbers}
        mode={modalMode}
        onClose={() => setModalOpen(false)}
        onCreate={async (payload) => {
          await createMut.mutateAsync(payload);
        }}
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

function DropdownOption({
  label,
  active,
  isLast,
  onPress
}: {
  label: string;
  active: boolean;
  isLast?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={[styles.dropdownOption, !isLast && styles.dropdownOptionDivider, active && styles.dropdownOptionActive]}
    >
      <Text style={[styles.dropdownOptionText, active && styles.dropdownOptionTextActive]}>{label}</Text>
    </Pressable>
  );
}

function StudentRow({
  student,
  className,
  onOpen
}: {
  student: PrincipalRosterStudent;
  className: string;
  onOpen: () => void;
}) {
  const initials = `${student.firstName[0] ?? ""}${student.lastName[0] ?? ""}`.toUpperCase();
  const isActive = student.status === "active";

  return (
    <View style={styles.studentRow}>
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
        <View style={styles.rowBadges}>
          <View style={styles.classBadge}>
            <School color={colors.accent} size={11} strokeWidth={2.2} />
            <Text numberOfLines={1} style={styles.classBadgeText}>
              {className}
            </Text>
          </View>
          <View style={[styles.statusBadge, isActive ? styles.statusBadgeActive : styles.statusBadgePassive]}>
            <Text style={[styles.statusBadgeText, isActive ? styles.statusBadgeTextActive : styles.statusBadgeTextPassive]}>
              {isActive ? "Aktif" : "Pasif"}
            </Text>
          </View>
        </View>
      </View>

      <Pressable
        accessibilityLabel={`${student.firstName} ${student.lastName} kaydını aç`}
        accessibilityRole="button"
        hitSlop={6}
        onPress={onOpen}
        style={({ pressed }) => [styles.openBtn, pressed && styles.openBtnPressed]}
      >
        <Text style={styles.openBtnText}>Aç</Text>
        <ChevronRight color={colors.accent} size={14} strokeWidth={2.5} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.8 },
  barBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.18)"
  },
  linkRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 64,
    padding: 12,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface
  },
  linkIcon: {
    width: 40,
    height: 40,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.accentLight
  },
  linkCopy: { flex: 1, minWidth: 0, gap: 2 },
  linkTitle: { fontSize: 15, fontWeight: "600", color: colors.text },
  linkHint: { fontSize: 12.5, color: colors.textMuted },
  filtersCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12,
    gap: 12
  },
  searchFilterRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  filtersPanel: {
    gap: 10,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: colors.border
  },
  filterBtn: {
    width: 48,
    height: 48,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceAlt,
    alignItems: "center",
    justifyContent: "center"
  },
  filterBtnActive: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  filterBadge: {
    position: "absolute",
    top: -4,
    right: -4,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
    borderWidth: 2,
    borderColor: colors.surface
  },
  filterBadgeText: { color: "#ffffff", fontSize: 10, fontWeight: "600" },
  clearBtn: {
    alignSelf: "flex-start",
    minHeight: 40,
    justifyContent: "center",
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border
  },
  clearBtnText: { fontSize: 13, fontWeight: "600", color: colors.accent },
  searchWrap: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 12,
    minHeight: 48
  },
  searchInput: { flex: 1, fontSize: 15, color: colors.text, paddingVertical: 10 },
  filterLabel: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.textMuted,
    letterSpacing: 0.5,
    textTransform: "uppercase"
  },
  dropdownWrap: { position: "relative", zIndex: 20 },
  dropdownTrigger: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14,
    minHeight: 48
  },
  dropdownTriggerPressed: { backgroundColor: colors.primarySoft },
  dropdownTriggerText: { flex: 1, fontSize: 15, fontWeight: "500", color: colors.text },
  dropdownMenu: {
    marginTop: 6,
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden"
  },
  dropdownOption: { minHeight: 44, justifyContent: "center", paddingHorizontal: 14, paddingVertical: 10 },
  dropdownOptionDivider: { borderBottomWidth: 1, borderBottomColor: colors.border },
  dropdownOptionActive: { backgroundColor: colors.primarySoft },
  dropdownOptionText: { fontSize: 14, fontWeight: "500", color: colors.text },
  dropdownOptionTextActive: { color: colors.primaryText, fontWeight: "600" },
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
  studentMain: { flex: 1, gap: 3, minWidth: 0 },
  studentName: { fontSize: 15, fontWeight: "600", color: colors.text },
  studentMeta: { fontSize: 12.5, color: colors.textMuted },
  rowBadges: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 2 },
  classBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    maxWidth: "100%",
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.pill,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: colors.border
  },
  classBadgeText: { fontSize: 11, fontWeight: "600", color: colors.primaryText, flexShrink: 1 },
  statusBadge: { borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 4 },
  statusBadgeActive: { backgroundColor: colors.successSoft },
  statusBadgePassive: { backgroundColor: colors.dangerSoft },
  statusBadgeText: { fontSize: 11, fontWeight: "600" },
  statusBadgeTextActive: { color: colors.success },
  statusBadgeTextPassive: { color: colors.danger },
  openBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
    minHeight: 40,
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.pill,
    paddingLeft: 14,
    paddingRight: 10,
    borderWidth: 1,
    borderColor: colors.border
  },
  openBtnPressed: { opacity: 0.85, backgroundColor: colors.primarySoft },
  openBtnText: { color: colors.accent, fontSize: 13, fontWeight: "600" },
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
  pagination: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    padding: 10,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface
  },
  pageBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border
  },
  pageBtnDisabled: { opacity: 0.45 },
  pageCenter: { flex: 1, alignItems: "center", gap: 2 },
  pageLabel: { fontSize: 13.5, fontWeight: "600", color: colors.text },
  pageMeta: { fontSize: 12, color: colors.textMuted }
});
