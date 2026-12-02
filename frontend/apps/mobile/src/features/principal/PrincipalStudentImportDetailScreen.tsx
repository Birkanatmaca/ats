import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, Users } from "lucide-react-native";
import { useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { api } from "@/shared/api/client";
import { queryKeys } from "@/shared/api/queryKeys";
import type { StudentImportRow } from "@/shared/api/types";
import { colors, radius } from "@/shared/theme/colors";
import { ErrorState } from "@/shared/ui/ErrorState";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import { PageSheet } from "@/shared/ui/PageSheet";
import { SheetStats } from "@/shared/ui/SheetStats";
import { themed } from "@/shared/theme/dynamic";

export function PrincipalStudentImportDetailScreen() {
  const { jobId } = useLocalSearchParams<{ jobId: string }>();
  const queryClient = useQueryClient();
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  const jobQuery = useQuery({
    queryKey: queryKeys.studentImportJob(jobId ?? ""),
    queryFn: () => api.getStudentImportJob(jobId ?? ""),
    enabled: Boolean(jobId)
  });

  const rowsQuery = useQuery({
    queryKey: [...queryKeys.studentImportJob(jobId ?? ""), "rows"],
    queryFn: () => api.listStudentImportRows(jobId ?? ""),
    enabled: Boolean(jobId)
  });

  const previewQuery = useQuery({
    queryKey: [...queryKeys.studentImportJob(jobId ?? ""), "preview"],
    queryFn: () => api.previewStudentImportJob(jobId ?? ""),
    enabled: Boolean(jobId) && jobQuery.data?.status === "ready"
  });

  const problemRows = useMemo(
    () => (rowsQuery.data ?? []).filter((row) => row.status === "error" || row.status === "warning"),
    [rowsQuery.data]
  );

  const commitMut = useMutation({
    mutationFn: () => api.commitStudentImportJob(jobId ?? ""),
    onSuccess: async (result) => {
      setActionSuccess(`${result.createdStudents} öğrenci eklendi.`);
      setActionError(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.studentImportJobs }),
        queryClient.invalidateQueries({ queryKey: queryKeys.studentImportJob(jobId ?? "") }),
        queryClient.invalidateQueries({ queryKey: queryKeys.principalRoster })
      ]);
    },
    onError: (error) => {
      setActionError(error instanceof Error ? error.message : "Commit başarısız.");
      setActionSuccess(null);
    }
  });

  const rollbackMut = useMutation({
    mutationFn: () => api.rollbackStudentImportJob(jobId ?? ""),
    onSuccess: async () => {
      setActionSuccess("Import geri alındı; eklenen öğrenciler pasifleştirildi.");
      setActionError(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.studentImportJobs }),
        queryClient.invalidateQueries({ queryKey: queryKeys.studentImportJob(jobId ?? "") }),
        queryClient.invalidateQueries({ queryKey: queryKeys.principalRoster })
      ]);
    },
    onError: (error) => {
      setActionError(error instanceof Error ? error.message : "Geri alma başarısız.");
      setActionSuccess(null);
    }
  });

  const loading = jobQuery.isLoading || rowsQuery.isLoading;
  const error = jobQuery.error ?? rowsQuery.error;
  const job = jobQuery.data;

  return (
    <PageSheet
      header={
        job ? (
          <SheetStats
            items={[
              { label: "Geçerli", value: job.validRows },
              { label: "Uyarı", value: job.warningRows },
              { label: "Hata", value: job.errorRows, alert: job.errorRows > 0 }
            ]}
          />
        ) : undefined
      }
      layout="stack"
      refreshing={jobQuery.isRefetching || rowsQuery.isRefetching}
      subtitle={job?.fileName}
      title="Import detayı"
      onRefresh={() => void Promise.all([jobQuery.refetch(), rowsQuery.refetch()])}
    >
      {loading ? <LoadingBlock /> : null}
      {error ? <ErrorState message={error.message} onRetry={() => void Promise.all([jobQuery.refetch(), rowsQuery.refetch()])} /> : null}

      {!loading && !error && jobQuery.data ? (
        <>
          <View style={styles.summaryCard}>
            <Text style={styles.fileName}>{jobQuery.data.fileName}</Text>
            {previewQuery.data ? (
              <Text style={styles.previewLine}>
                Onay sonrası {previewQuery.data.studentsToCreate} öğrenci
                {previewQuery.data.guardiansToInvite > 0 ? `, ${previewQuery.data.guardiansToInvite} veli daveti` : ""} oluşturulacak.
              </Text>
            ) : null}
          </View>

          {actionError ? (
            <View style={styles.bannerError}>
              <AlertTriangle color={colors.danger} size={16} />
              <Text style={styles.bannerErrorText}>{actionError}</Text>
            </View>
          ) : null}
          {actionSuccess ? (
            <View style={styles.bannerSuccess}>
              <CheckCircle2 color={themed("#047857", "#6ee7b7")} size={16} />
              <Text style={styles.bannerSuccessText}>{actionSuccess}</Text>
            </View>
          ) : null}

          {jobQuery.data.status === "ready" ? (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: commitMut.isPending, busy: commitMut.isPending }}
              disabled={commitMut.isPending}
              onPress={() => commitMut.mutate()}
              style={({ pressed }) => [styles.primaryBtn, pressed && styles.primaryBtnPressed, commitMut.isPending && styles.btnDisabled]}
            >
              <Users color="#fff" size={18} strokeWidth={2.2} />
              <Text style={styles.primaryBtnText}>{commitMut.isPending ? "Aktarılıyor..." : "Onayla ve aktar"}</Text>
            </Pressable>
          ) : null}

          {jobQuery.data.status === "completed" ? (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: rollbackMut.isPending, busy: rollbackMut.isPending }}
              disabled={rollbackMut.isPending}
              onPress={() => rollbackMut.mutate()}
              style={({ pressed }) => [styles.secondaryBtn, pressed && styles.secondaryBtnPressed, rollbackMut.isPending && styles.btnDisabled]}
            >
              <Text style={styles.secondaryBtnText}>{rollbackMut.isPending ? "Geri alınıyor..." : "Importu geri al"}</Text>
            </Pressable>
          ) : null}

          <View style={styles.sectionHead}>
            <Text accessibilityRole="header" style={styles.sectionTitle}>
              Hata ve uyarı satırları
            </Text>
            <Text style={styles.sectionMeta}>{problemRows.length} kayıt</Text>
          </View>

          {problemRows.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyHint}>Hata veya uyarılı satır yok.</Text>
            </View>
          ) : (
            problemRows.map((row) => <ImportRowCard key={row.id} row={row} />)
          )}
        </>
      ) : null}
    </PageSheet>
  );
}

function ImportRowCard({ row }: { row: StudentImportRow }) {
  const isError = row.status === "error";
  return (
    <View style={[styles.rowCard, isError ? styles.rowCardError : styles.rowCardWarning]}>
      <View style={styles.rowCardHead}>
        <Text style={styles.rowNumber}>Satır {row.rowNumber}</Text>
        <Text style={[styles.rowStatus, isError ? styles.rowStatusError : styles.rowStatusWarning]}>{isError ? "Hata" : "Uyarı"}</Text>
      </View>
      <Text style={styles.rowStudent}>
        {row.normalizedData.firstName} {row.normalizedData.lastName} · No {row.normalizedData.schoolNumber || "—"}
      </Text>
      {row.normalizedData.className ? <Text style={styles.rowClass}>{row.normalizedData.className}</Text> : null}
      {row.errorMessages.length > 0 ? (
        <Text style={styles.rowMessages}>{row.errorMessages.join(" · ")}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  summaryCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    gap: 6
  },
  fileName: {
    fontSize: 17,
    fontWeight: "600",
    color: colors.text
  },
  previewLine: {
    marginTop: 4,
    fontSize: 13,
    color: colors.primaryText,
    fontWeight: "500",
    lineHeight: 18
  },
  bannerError: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.dangerSoft,
    borderRadius: radius.md,
    padding: 12,
    borderWidth: 1,
    borderColor: themed("#fecaca", "rgba(239, 68, 68, 0.4)")
  },
  bannerErrorText: {
    flex: 1,
    color: colors.danger,
    fontSize: 13,
    fontWeight: "500"
  },
  bannerSuccess: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.successSoft,
    borderRadius: radius.md,
    padding: 12,
    borderWidth: 1,
    borderColor: themed("#a7f3d0", "rgba(16, 185, 129, 0.4)")
  },
  bannerSuccessText: {
    flex: 1,
    color: themed("#047857", "#6ee7b7"),
    fontSize: 13,
    fontWeight: "500"
  },
  primaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    minHeight: 48,
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    paddingVertical: 14
  },
  primaryBtnPressed: {
    opacity: 0.92
  },
  primaryBtnText: {
    color: "#fff",
    fontSize: 15,
    fontWeight: "600"
  },
  secondaryBtn: {
    alignItems: "center",
    justifyContent: "center",
    minHeight: 48,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 13
  },
  secondaryBtnPressed: {
    opacity: 0.8
  },
  secondaryBtnText: {
    color: colors.danger,
    fontSize: 14,
    fontWeight: "600"
  },
  btnDisabled: {
    opacity: 0.6
  },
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
  sectionMeta: {
    fontSize: 12.5,
    color: colors.textMuted
  },
  emptyCard: {
    alignItems: "center",
    padding: 20,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface
  },
  emptyHint: {
    fontSize: 13.5,
    color: colors.textMuted,
    textAlign: "center"
  },
  rowCard: {
    borderRadius: radius.lg,
    borderWidth: 1,
    padding: 12,
    gap: 4
  },
  rowCardError: {
    backgroundColor: themed("#fff5f5", "rgba(239, 68, 68, 0.14)"),
    borderColor: themed("#fecaca", "rgba(239, 68, 68, 0.4)")
  },
  rowCardWarning: {
    backgroundColor: colors.warningSoft,
    borderColor: themed("#fde68a", "rgba(245, 158, 11, 0.4)")
  },
  rowCardHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between"
  },
  rowNumber: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.textMuted
  },
  rowStatus: {
    fontSize: 11,
    fontWeight: "600",
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
    overflow: "hidden"
  },
  rowStatusError: {
    color: colors.danger,
    backgroundColor: themed("#fee2e2", "rgba(239, 68, 68, 0.14)")
  },
  rowStatusWarning: {
    color: themed("#b45309", "#fbbf24"),
    backgroundColor: themed("#fef3c7", "rgba(245, 158, 11, 0.14)")
  },
  rowStudent: {
    fontSize: 14,
    fontWeight: "600",
    color: colors.text
  },
  rowClass: {
    fontSize: 12,
    color: colors.textMuted,
    fontWeight: "400"
  },
  rowMessages: {
    fontSize: 12,
    color: colors.danger,
    lineHeight: 17,
    fontWeight: "400"
  }
});
