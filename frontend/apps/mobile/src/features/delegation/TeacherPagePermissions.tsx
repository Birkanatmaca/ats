import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ActivityIndicator, Platform, StyleSheet, Switch, Text, View } from "react-native";
import { Alert } from "@/shared/ui/alert";
import { DELEGATED_PAGES, teacherPagesKey } from "@/features/delegation/delegatedPages";
import { api } from "@/shared/api/client";
import type { DelegatedPage, DelegatedPagesResult } from "@/shared/api/types";
import { accents, colors, radius } from "@/shared/theme/colors";

/**
 * Müdürün bir öğretmene ya da personele yönetim sayfası açtığı bölüm. Anahtar çevrilince hemen kaydedilir;
 * öğretmen o sayfayı kendi "Daha Fazla" menüsünde görür ve müdür gibi kullanır.
 */
export function TeacherPagePermissions({ teacherId, teacherName }: { teacherId: string; teacherName: string }) {
  const queryClient = useQueryClient();
  const key = teacherPagesKey(teacherId);
  const query = useQuery({ queryKey: key, queryFn: () => api.teacherDelegatedPages(teacherId) });

  const saveMut = useMutation({
    mutationFn: (pages: DelegatedPage[]) => api.setTeacherDelegatedPages(teacherId, pages),
    onMutate: async (pages) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<DelegatedPagesResult>(key);
      if (previous) queryClient.setQueryData(key, { ...previous, pages });
      return { previous };
    },
    onError: (error, _pages, context) => {
      if (context?.previous) queryClient.setQueryData(key, context.previous);
      Alert.alert("Kaydedilemedi", error instanceof Error ? error.message : "Sayfa yetkisi kaydedilemedi.");
    },
    onSuccess: (data) => queryClient.setQueryData(key, data)
  });

  const granted = query.data?.pages ?? [];
  const firstName = teacherName.trim().split(/\s+/)[0] || "Öğretmen";

  function toggle(page: DelegatedPage, value: boolean) {
    saveMut.mutate(value ? [...granted.filter((item) => item !== page), page] : granted.filter((item) => item !== page));
  }

  return (
    <View style={styles.section}>
      <View style={styles.head}>
        <Text style={styles.title}>Sayfa yetkileri</Text>
        <Text style={styles.count}>{granted.length > 0 ? `${granted.length} sayfa açık` : "Yetki yok"}</Text>
      </View>
      <Text style={styles.hint}>
        Açtığınız sayfalar {firstName} adlı kişinin menüsünde görünür ve o sayfada sizin gibi işlem yapabilir. Öğretmen ve personel
        yönetimi ile yetki verme devredilemez.
      </Text>

      {query.isLoading ? (
        <ActivityIndicator color={colors.accent} style={styles.loading} />
      ) : query.isError ? (
        <Text style={styles.error}>{query.error.message}</Text>
      ) : (
        <View style={styles.list}>
          {DELEGATED_PAGES.map((page, index) => {
            const tone = accents[page.accent];
            return (
              <View key={page.key} style={[styles.row, index > 0 && styles.divider]}>
                <View style={[styles.icon, { backgroundColor: tone.bg }]}>
                  <page.icon color={tone.fg} size={18} strokeWidth={2.1} />
                </View>
                <View style={styles.copy}>
                  <Text style={styles.label}>{page.label}</Text>
                  <Text style={styles.rowHint}>{page.grantHint}</Text>
                </View>
                <Switch
                  accessibilityLabel={`${page.label} yetkisi`}
                  ios_backgroundColor={colors.border}
                  onValueChange={(value) => toggle(page.key, value)}
                  thumbColor={Platform.OS === "android" ? "#ffffff" : undefined}
                  trackColor={{ false: colors.border, true: colors.primary }}
                  value={granted.includes(page.key)}
                />
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 8 },
  head: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 8 },
  title: { fontSize: 15, fontWeight: "600", color: colors.text },
  count: { fontSize: 12.5, fontWeight: "600", color: colors.textMuted },
  hint: { fontSize: 12.5, lineHeight: 18, color: colors.textMuted },
  loading: { paddingVertical: 16 },
  error: { fontSize: 13, color: colors.danger },
  list: { borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.background, overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 12, paddingVertical: 10, minHeight: 62 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  icon: { width: 36, height: 36, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  copy: { flex: 1, minWidth: 0, gap: 1 },
  label: { fontSize: 14.5, fontWeight: "600", color: colors.text },
  rowHint: { fontSize: 12, lineHeight: 16, color: colors.textMuted }
});
