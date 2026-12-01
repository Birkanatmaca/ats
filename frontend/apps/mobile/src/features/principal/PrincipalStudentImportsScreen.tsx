import { useQuery } from "@tanstack/react-query";
import { ChevronRight, FileSpreadsheet } from "lucide-react-native";
import { useRouter } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { api } from "@/shared/api/client";
import { queryKeys } from "@/shared/api/queryKeys";
import type { StudentImportJob } from "@/shared/api/types";
import { colors } from "@/shared/theme/colors";
import { DetailBackBar } from "@/shared/ui/DetailBackBar";
import { EmptyState } from "@/shared/ui/EmptyState";
import { ErrorState } from "@/shared/ui/ErrorState";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import { Screen } from "@/shared/ui/Screen";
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
  validating: { bg: themed("#f0f9ff", "rgba(14, 165, 233, 0.14)"), text: themed("#0284c7", "#38bdf8") },
  ready: { bg: themed("#fff7ed", "rgba(245, 158, 11, 0.14)"), text: themed("#c2410c", "#fdba74") },
  importing: { bg: themed("#f0f9ff", "rgba(14, 165, 233, 0.14)"), text: themed("#0284c7", "#38bdf8") },
  completed: { bg: themed("#ecfdf5", "rgba(16, 185, 129, 0.14)"), text: themed("#047857", "#6ee7b7") },
  failed: { bg: themed("#fef2f2", "rgba(239, 68, 68, 0.14)"), text: themed("#dc2626", "#fca5a5") },
  cancelled: { bg: themed("#eef1f6", "#222c40"), text: themed("#5b6480", "#9aa5bd") }
};

export function PrincipalStudentImportsScreen() {
  const router = useRouter();
  const query = useQuery({
    queryKey: queryKeys.studentImportJobs,
    queryFn: () => api.listStudentImportJobs()
  });

  return (
    <Screen refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
      <DetailBackBar label="Öğrenci import geçmişi" />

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
        <View style={styles.list}>
          {(query.data ?? []).map((job) => (
            <ImportJobRow key={job.id} job={job} onPress={() => router.push(`/(app)/principal/student-imports/${job.id}` as never)} />
          ))}
        </View>
      ) : null}
    </Screen>
  );
}

function ImportJobRow({ job, onPress }: { job: StudentImportJob; onPress: () => void }) {
  const tone = STATUS_TONES[job.status] ?? STATUS_TONES.draft;

  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}>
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
      <ChevronRight color={colors.textMuted} size={18} strokeWidth={2.2} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  hintCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    backgroundColor: colors.accentLight,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14
  },
  hintText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
    color: colors.primaryLight,
    fontWeight: "400"
  },
  list: {
    gap: 8
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14,
    paddingVertical: 12
  },
  rowPressed: {
    backgroundColor: colors.accentLight
  },
  rowMain: {
    flex: 1,
    gap: 3,
    minWidth: 0
  },
  fileName: {
    fontSize: 15,
    fontWeight: "600",
    color: colors.text
  },
  meta: {
    fontSize: 12,
    color: colors.textMuted,
    fontWeight: "400"
  },
  errorMeta: {
    fontSize: 12,
    color: colors.danger,
    fontWeight: "500"
  },
  statusBadge: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6
  },
  statusText: {
    fontSize: 11,
    fontWeight: "600"
  }
});
