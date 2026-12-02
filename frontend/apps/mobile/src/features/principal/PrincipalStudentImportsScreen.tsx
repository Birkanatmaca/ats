import { useQuery } from "@tanstack/react-query";
import { ChevronRight, FileSpreadsheet } from "lucide-react-native";
import { useRouter } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { api } from "@/shared/api/client";
import { queryKeys } from "@/shared/api/queryKeys";
import type { StudentImportJob } from "@/shared/api/types";
import { colors, radius } from "@/shared/theme/colors";
import { EmptyState } from "@/shared/ui/EmptyState";
import { ErrorState } from "@/shared/ui/ErrorState";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import { PageSheet } from "@/shared/ui/PageSheet";
import { formatDate } from "@/shared/utils/labels";
import { themed } from "@/shared/theme/dynamic";

const STATUS_LABELS: Record<StudentImportJob["status"], string> = {
  draft: "Taslak",
  validating: "Doğrulanıyor",
  ready: "Onay bekliyor",
  importing: "Aktarılıyor",
  completed: "Tamamlandı",
  failed: "Başarısız",
  cancelled: "İptal"
};

const STATUS_TONES: Record<StudentImportJob["status"], { bg: string; text: string }> = {
  draft: { bg: themed("#eef1f6", "#222c40"), text: themed("#46506a", "#b9c2d6") },
  validating: { bg: colors.infoSoft, text: themed("#0284c7", "#38bdf8") },
  ready: { bg: themed("#fff7ed", "rgba(245, 158, 11, 0.14)"), text: themed("#c2410c", "#fdba74") },
  importing: { bg: colors.infoSoft, text: themed("#0284c7", "#38bdf8") },
  completed: { bg: colors.successSoft, text: themed("#047857", "#6ee7b7") },
  failed: { bg: colors.dangerSoft, text: themed("#dc2626", "#fca5a5") },
  cancelled: { bg: themed("#eef1f6", "#222c40"), text: themed("#5b6480", "#9aa5bd") }
};

export function PrincipalStudentImportsScreen() {
  const router = useRouter();
  const query = useQuery({
    queryKey: queryKeys.studentImportJobs,
    queryFn: () => api.listStudentImportJobs()
  });

  return (
    <PageSheet
      layout="stack"
      refreshing={query.isRefetching}
      subtitle="Öğrenci listesi aktarımları"
      title="Import geçmişi"
      onRefresh={() => void query.refetch()}
    >
      <View style={styles.hintCard}>
        <FileSpreadsheet color={colors.accent} size={18} strokeWidth={2.2} />
        <Text style={styles.hintText}>
          Excel/CSV yükleme web panelinden yapılır. Burada import işlerini inceleyip onaylayabilirsiniz.
        </Text>
      </View>

      {query.isLoading ? <LoadingBlock /> : null}
      {query.isError ? <ErrorState message={query.error.message} onRetry={() => void query.refetch()} /> : null}

      {!query.isLoading && !query.isError && (query.data?.length ?? 0) === 0 ? (
        <EmptyState title="Import geçmişi yok" message="Web panelinden öğrenci listesi yüklediğinizde işlemler burada görünür." />
      ) : null}

      {!query.isLoading && !query.isError && (query.data?.length ?? 0) > 0 ? (
        <>
          <Text accessibilityRole="header" style={styles.sectionTitle}>
            Import işleri
          </Text>
          {(query.data ?? []).map((job) => (
            <ImportJobRow key={job.id} job={job} onPress={() => router.push(`/(app)/principal/student-imports/${job.id}` as never)} />
          ))}
        </>
      ) : null}
    </PageSheet>
  );
}

function ImportJobRow({ job, onPress }: { job: StudentImportJob; onPress: () => void }) {
  const tone = STATUS_TONES[job.status] ?? STATUS_TONES.draft;

  return (
    <Pressable
      accessibilityLabel={`${job.fileName}, ${STATUS_LABELS[job.status]}`}
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
    >
      <View style={styles.rowMain}>
        <Text numberOfLines={1} style={styles.fileName}>
          {job.fileName}
        </Text>
        <Text style={styles.meta}>
          {formatDate(job.createdAt)} · {job.totalRows} satır · {job.validRows} geçerli
        </Text>
        {job.errorRows > 0 ? <Text style={styles.errorMeta}>{job.errorRows} hatalı satır</Text> : null}
      </View>
      <View style={[styles.statusBadge, { backgroundColor: tone.bg }]}>
        <Text style={[styles.statusText, { color: tone.text }]}>{STATUS_LABELS[job.status]}</Text>
      </View>
      <ChevronRight color={colors.textMuted} size={18} strokeWidth={2.1} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  hintCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    backgroundColor: colors.primarySoft,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    padding: 14
  },
  hintText: { flex: 1, fontSize: 13.5, lineHeight: 19, color: colors.primaryText },
  sectionTitle: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.textMuted,
    textTransform: "uppercase",
    letterSpacing: 0.5,
    paddingHorizontal: 4,
    marginTop: 8
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 64,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14
  },
  rowPressed: { opacity: 0.8 },
  rowMain: { flex: 1, gap: 3, minWidth: 0 },
  fileName: { fontSize: 15, fontWeight: "600", color: colors.text },
  meta: { fontSize: 12.5, color: colors.textMuted },
  errorMeta: { fontSize: 12.5, color: colors.danger, fontWeight: "500" },
  statusBadge: { borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 6 },
  statusText: { fontSize: 12, fontWeight: "600" }
});
