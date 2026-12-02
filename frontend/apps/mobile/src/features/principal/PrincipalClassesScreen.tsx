import { TabletColumns } from "@/shared/ui/TabletColumns";
import { useRouter } from "expo-router";
import { ChevronRight, LayoutGrid, Search, Users, UsersRound } from "lucide-react-native";
import { useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { getClassTone, sortClasses } from "@/features/principal/classUtils";
import { usePrincipalRoster } from "@/features/principal/usePrincipalRoster";
import { colors, radius } from "@/shared/theme/colors";
import { ErrorState } from "@/shared/ui/ErrorState";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import { PageSheet } from "@/shared/ui/PageSheet";
import { SheetStats } from "@/shared/ui/SheetStats";

export function PrincipalClassesScreen() {
  const router = useRouter();
  const query = usePrincipalRoster();
  const [search, setSearch] = useState("");

  const sectionCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const section of query.data?.sections ?? []) {
      map.set(section.classId, (map.get(section.classId) ?? 0) + 1);
    }
    return map;
  }, [query.data?.sections]);

  const studentCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const student of query.data?.students ?? []) {
      map.set(student.classId, (map.get(student.classId) ?? 0) + 1);
    }
    return map;
  }, [query.data?.students]);

  const stats = useMemo(
    () => ({
      classes: query.data?.classes.length ?? 0,
      sections: query.data?.sections.length ?? 0,
      students: query.data?.students.length ?? 0
    }),
    [query.data]
  );

  const filteredClasses = useMemo(() => {
    const q = search.trim().toLocaleLowerCase("tr-TR");
    return sortClasses(query.data?.classes ?? []).filter((item) => !q || item.name.toLocaleLowerCase("tr-TR").includes(q));
  }, [query.data?.classes, search]);

  return (
    <PageSheet
      header={
        <SheetStats
          items={[
            { label: "Sınıf", value: stats.classes },
            { label: "Şube", value: stats.sections },
            { label: "Öğrenci", value: stats.students }
          ]}
        />
      }
      refreshing={query.isRefetching}
      subtitle="Sınıf ve şube yapısını yönetin"
      title="Sınıflar"
      onRefresh={() => void query.refetch()}
    >
      {query.isLoading ? <LoadingBlock /> : null}
      {query.isError ? <ErrorState message={query.error.message} onRetry={() => void query.refetch()} /> : null}

      {!query.isLoading && !query.isError ? (
        <>
          <View style={styles.searchWrap}>
            <Search color={colors.textMuted} size={18} strokeWidth={2} />
            <TextInput
              accessibilityLabel="Sınıf ara"
              onChangeText={setSearch}
              placeholder="Sınıf ara..."
              placeholderTextColor={colors.textMuted}
              style={styles.searchInput}
              value={search}
            />
          </View>

          <View style={styles.sectionHead}>
            <Text accessibilityRole="header" style={styles.sectionTitle}>
              Sınıf listesi
            </Text>
            <Text style={styles.sectionMeta}>{filteredClasses.length} sınıf</Text>
          </View>

          {filteredClasses.length === 0 ? (
            <View style={styles.emptyCard}>
              <View style={styles.emptyIcon}>
                <LayoutGrid color={colors.accent} size={22} strokeWidth={2} />
              </View>
              <Text style={styles.emptyTitle}>{stats.classes === 0 ? "Henüz sınıf yok" : "Sınıf bulunamadı"}</Text>
              <Text style={styles.emptyHint}>
                {stats.classes === 0 ? "Okul yapılandırması tamamlandığında sınıflar burada görünür." : "Arama kriterini değiştirin."}
              </Text>
            </View>
          ) : (
            <TabletColumns>
              {filteredClasses.map((item) => {
                const tone = getClassTone(item.name);
                const sectionCount = sectionCounts.get(item.id) ?? 0;
                const studentCount = studentCounts.get(item.id) ?? 0;

                return (
                  <Pressable
                    key={item.id}
                    accessibilityLabel={`${item.name}, ${sectionCount} şube, ${studentCount} öğrenci`}
                    accessibilityRole="button"
                    onPress={() => router.push(`/(app)/principal/classes/${item.id}`)}
                    style={({ pressed }) => [styles.classRow, pressed && styles.pressed]}
                  >
                    <View style={[styles.classBadge, { backgroundColor: tone.badge }]}>
                      <Text style={[styles.classBadgeText, { color: tone.color }]}>{tone.label}</Text>
                    </View>

                    <View style={styles.classMain}>
                      <Text numberOfLines={1} style={styles.className}>
                        {item.name}
                      </Text>
                      <View style={styles.classMetaRow}>
                        <View style={styles.metaChip}>
                          <UsersRound color={colors.textMuted} size={12} strokeWidth={2.2} />
                          <Text style={styles.metaChipText}>{sectionCount} şube</Text>
                        </View>
                        <View style={styles.metaChip}>
                          <Users color={colors.textMuted} size={12} strokeWidth={2.2} />
                          <Text style={styles.metaChipText}>{studentCount} öğrenci</Text>
                        </View>
                      </View>
                    </View>

                    <ChevronRight color={colors.textMuted} size={18} strokeWidth={2.1} />
                  </Pressable>
                );
              })}
            </TabletColumns>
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
  classRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 68,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12
  },
  classBadge: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center"
  },
  classBadgeText: { fontSize: 16, fontWeight: "600" },
  classMain: { flex: 1, gap: 6, minWidth: 0 },
  className: { fontSize: 16, fontWeight: "600", color: colors.text },
  classMetaRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  metaChip: { flexDirection: "row", alignItems: "center", gap: 4 },
  metaChipText: { fontSize: 12.5, color: colors.textMuted, fontWeight: "500" }
});
