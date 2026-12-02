import { useLocalSearchParams, useRouter } from "expo-router";
import { ChevronRight, DoorOpen, Search, Users } from "lucide-react-native";
import { useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { sortSections } from "@/features/principal/classUtils";
import { usePrincipalRoster } from "@/features/principal/usePrincipalRoster";
import { colors, radius } from "@/shared/theme/colors";
import { ErrorState } from "@/shared/ui/ErrorState";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import { PageSheet } from "@/shared/ui/PageSheet";
import { SheetStats } from "@/shared/ui/SheetStats";
import { themed } from "@/shared/theme/dynamic";

export function PrincipalClassDetailScreen() {
  const router = useRouter();
  const { classId } = useLocalSearchParams<{ classId: string }>();
  const query = usePrincipalRoster();
  const [search, setSearch] = useState("");

  const schoolClass = useMemo(
    () => (query.data?.classes ?? []).find((item) => item.id === classId) ?? null,
    [query.data?.classes, classId]
  );

  const sections = useMemo(() => {
    const q = search.trim().toLocaleLowerCase("tr-TR");
    return sortSections((query.data?.sections ?? []).filter((item) => item.classId === classId)).filter(
      (item) => !q || item.name.toLocaleLowerCase("tr-TR").includes(q) || item.advisor.toLocaleLowerCase("tr-TR").includes(q)
    );
  }, [query.data?.sections, classId, search]);

  const studentCountBySection = useMemo(() => {
    const map = new Map<string, number>();
    for (const student of query.data?.students ?? []) {
      if (student.classId !== classId) continue;
      if (!student.sectionId) continue;
      map.set(student.sectionId, (map.get(student.sectionId) ?? 0) + 1);
    }
    return map;
  }, [query.data?.students, classId]);

  const classStudentCount = useMemo(
    () => (query.data?.students ?? []).filter((item) => item.classId === classId).length,
    [query.data?.students, classId]
  );

  const unassignedCount = useMemo(() => {
    return (query.data?.students ?? []).filter((item) => item.classId === classId && !item.sectionId).length;
  }, [query.data?.students, classId]);

  if (!schoolClass && !query.isLoading) {
    return (
      <PageSheet layout="stack" title="Sınıf">
        <ErrorState message="Sınıf kaydı bulunamadı." onRetry={() => router.back()} />
      </PageSheet>
    );
  }

  return (
    <PageSheet
      header={
        schoolClass ? (
          <SheetStats
            items={[
              { label: "Şube", value: sections.length },
              { label: "Öğrenci", value: classStudentCount }
            ]}
          />
        ) : undefined
      }
      layout="stack"
      refreshing={query.isRefetching}
      subtitle="Şube listesi ve öğrenci dağılımı"
      title={schoolClass?.name ?? "Sınıf"}
      onRefresh={() => void query.refetch()}
    >
      {query.isLoading ? <LoadingBlock /> : null}
      {query.isError ? <ErrorState message={query.error.message} onRetry={() => void query.refetch()} /> : null}

      {!query.isLoading && !query.isError && schoolClass ? (
        <>
          <View style={styles.searchWrap}>
            <Search color={colors.textMuted} size={18} strokeWidth={2} />
            <TextInput
              accessibilityLabel="Şube veya danışman ara"
              onChangeText={setSearch}
              placeholder="Şube veya danışman ara..."
              placeholderTextColor={colors.textMuted}
              style={styles.searchInput}
              value={search}
            />
          </View>

          {unassignedCount > 0 ? (
            <View style={styles.notice}>
              <Text style={styles.noticeText}>{unassignedCount} öğrenci henüz şubeye atanmamış.</Text>
            </View>
          ) : null}

          <View style={styles.sectionHead}>
            <Text accessibilityRole="header" style={styles.sectionTitle}>
              Şubeler
            </Text>
            <Text style={styles.sectionMeta}>{sections.length} kayıt</Text>
          </View>

          {sections.length === 0 ? (
            <View style={styles.emptyCard}>
              <View style={styles.emptyIcon}>
                <DoorOpen color={colors.accent} size={22} strokeWidth={2} />
              </View>
              <Text style={styles.emptyTitle}>Henüz şube yok</Text>
              <Text style={styles.emptyHint}>Bu sınıfa bağlı şube tanımlandığında burada listelenir.</Text>
            </View>
          ) : (
            sections.map((section) => {
              const studentCount = studentCountBySection.get(section.id) ?? 0;
              const fillRate = section.capacity > 0 ? Math.round((studentCount / section.capacity) * 100) : null;

              return (
                <Pressable
                  key={section.id}
                  accessibilityLabel={`${section.name} şubesi, ${studentCount} öğrenci`}
                  accessibilityRole="button"
                  onPress={() => router.push(`/(app)/principal/classes/${classId}/${section.id}`)}
                  style={({ pressed }) => [styles.sectionRow, pressed && styles.pressed]}
                >
                  <View style={styles.sectionIconWrap}>
                    <DoorOpen color={colors.accent} size={18} strokeWidth={2.2} />
                  </View>

                  <View style={styles.sectionMain}>
                    <Text style={styles.sectionName}>{section.name} şubesi</Text>
                    <Text numberOfLines={1} style={styles.sectionAdvisor}>
                      {section.advisor ? `Danışman: ${section.advisor}` : "Danışman atanmadı"}
                    </Text>
                    <View style={styles.sectionMetaRow}>
                      <View style={styles.metaChip}>
                        <Users color={colors.textMuted} size={12} strokeWidth={2.2} />
                        <Text style={styles.metaChipText}>
                          {studentCount}
                          {section.capacity > 0 ? ` / ${section.capacity}` : ""} öğrenci
                        </Text>
                      </View>
                      {fillRate !== null ? (
                        <View style={[styles.fillBadge, fillRate >= 90 && styles.fillBadgeWarn]}>
                          <Text style={[styles.fillBadgeText, fillRate >= 90 && styles.fillBadgeTextWarn]}>%{fillRate}</Text>
                        </View>
                      ) : null}
                    </View>
                  </View>

                  <ChevronRight color={colors.textMuted} size={18} strokeWidth={2.1} />
                </Pressable>
              );
            })
          )}
        </>
      ) : null}
    </PageSheet>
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
  notice: {
    backgroundColor: colors.primarySoft,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    paddingHorizontal: 14,
    paddingVertical: 12
  },
  noticeText: { fontSize: 13, color: colors.primaryText, fontWeight: "500" },
  sectionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12
  },
  sectionIconWrap: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center"
  },
  sectionMain: { flex: 1, gap: 4, minWidth: 0 },
  sectionName: { fontSize: 15, fontWeight: "600", color: colors.text },
  sectionAdvisor: { fontSize: 12.5, color: colors.textMuted },
  sectionMetaRow: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 8, marginTop: 2 },
  metaChip: { flexDirection: "row", alignItems: "center", gap: 4 },
  metaChipText: { fontSize: 12.5, color: colors.textMuted, fontWeight: "500" },
  fillBadge: {
    borderRadius: radius.pill,
    paddingHorizontal: 8,
    paddingVertical: 3,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border
  },
  fillBadgeWarn: { backgroundColor: colors.warningSoft, borderColor: themed("#fed7aa", "rgba(245, 158, 11, 0.4)") },
  fillBadgeText: { fontSize: 11, fontWeight: "600", color: colors.accent },
  fillBadgeTextWarn: { color: colors.warning }
});
