import { useLocalSearchParams } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { api } from "@/shared/api/client";
import { queryKeys } from "@/shared/api/queryKeys";
import type { AttendanceRecord, ClassAttendanceStudent } from "@/shared/api/types";
import { colors, radius } from "@/shared/theme/colors";
import { ErrorState } from "@/shared/ui/ErrorState";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import { PageSheet } from "@/shared/ui/PageSheet";
import { SearchBar } from "@/shared/ui/SearchBar";
import { SheetStats } from "@/shared/ui/SheetStats";
import { attendanceLabel } from "@/shared/utils/labels";

type Status = AttendanceRecord["status"];
const statuses: Status[] = ["present", "absent", "late", "excused"];

const statusColors: Record<Status, string> = {
  present: colors.success,
  absent: colors.danger,
  late: colors.warning,
  excused: colors.accent,
  unknown: colors.textMuted
};

function todayIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function studentName(student: ClassAttendanceStudent) {
  return `${student.firstName} ${student.lastName}`.trim();
}

export function PrincipalClassAttendanceScreen() {
  const { classId, date: dateParam, sectionName, className: classNameParam } = useLocalSearchParams<{
    classId: string;
    date?: string;
    sectionName?: string;
    className?: string;
  }>();
  const date = dateParam && dateParam.length >= 10 ? dateParam.slice(0, 10) : todayIso();
  const queryClient = useQueryClient();
  const [records, setRecords] = useState<ClassAttendanceStudent[]>([]);
  const [search, setSearch] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [messageTone, setMessageTone] = useState<"ok" | "error" | null>(null);
  const [dirty, setDirty] = useState(false);

  const sheetQ = useQuery({
    queryKey: queryKeys.principalClassAttendance(classId, date),
    queryFn: () => api.principalClassAttendance(classId, date),
    enabled: Boolean(classId)
  });

  useEffect(() => {
    if (sheetQ.data?.students) {
      setRecords(sheetQ.data.students);
      setDirty(false);
    }
  }, [sheetQ.data]);

  const saveMutation = useMutation({
    mutationFn: () =>
      api.savePrincipalClassAttendance(
        classId,
        date,
        records.map((r) => ({ studentId: r.studentId, status: r.status }))
      ),
    onSuccess: (saved) => {
      setRecords(saved.students);
      setDirty(false);
      setMessage("Yoklama kaydedildi.");
      setMessageTone("ok");
      void queryClient.invalidateQueries({ queryKey: queryKeys.principalAttendanceToday(date) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.principalClassAttendance(classId, date) });
    },
    onError: (err) => {
      setMessage(err instanceof Error ? err.message : "Kayıt başarısız.");
      setMessageTone("error");
    }
  });

  const filteredRecords = useMemo(() => {
    const q = search.trim().toLocaleLowerCase("tr-TR");
    if (!q) return records;
    return records.filter(
      (r) =>
        studentName(r).toLocaleLowerCase("tr-TR").includes(q) ||
        r.schoolNumber.toLocaleLowerCase("tr-TR").includes(q)
    );
  }, [records, search]);

  const stats = useMemo(() => {
    let present = 0;
    let absent = 0;
    let unset = 0;
    for (const record of records) {
      if (record.status === "present") present++;
      else if (record.status === "absent" || record.status === "late") absent++;
      else if (record.status === "unknown") unset++;
    }
    return { present, absent, unset, total: records.length };
  }, [records]);

  const updateStatus = useCallback((studentId: string, status: Status) => {
    setRecords((current) =>
      current.map((r) => (r.studentId === studentId ? { ...r, status } : r))
    );
    setDirty(true);
    setMessage(null);
    setMessageTone(null);
  }, []);

  const markAllPresent = () => {
    setRecords((current) => current.map((r) => ({ ...r, status: "present" as const })));
    setDirty(true);
    setMessage(null);
    setMessageTone(null);
  };

  const displayClassName = sheetQ.data?.className ?? classNameParam ?? "Sınıf";
  const displaySection = sectionName ? `Şube ${sectionName}` : "Yoklama";
  const canEdit = sheetQ.data?.canEdit ?? false;

  const subtitle = `${displaySection} · ${date}`;

  if (sheetQ.isLoading) {
    return (
      <PageSheet layout="stack" subtitle={subtitle} title={displayClassName}>
        <LoadingBlock />
      </PageSheet>
    );
  }

  return (
    <PageSheet
      header={
        sheetQ.isError ? undefined : (
          <SheetStats
            items={[
              { label: "Geldi", value: stats.present },
              { label: "Devamsız", value: stats.absent },
              { label: "İşaretlenmedi", value: stats.unset, alert: stats.unset > 0 }
            ]}
          />
        )
      }
      layout="stack"
      refreshing={sheetQ.isRefetching}
      subtitle={subtitle}
      title={displayClassName}
      onRefresh={() => void sheetQ.refetch()}
    >
      {sheetQ.isError ? <ErrorState message={sheetQ.error.message} onRetry={() => void sheetQ.refetch()} /> : null}

      {!sheetQ.isError ? (
        <>
          {sheetQ.data?.message ? <Text style={styles.info}>{sheetQ.data.message}</Text> : null}
          {message ? <Text style={messageTone === "error" ? styles.error : styles.ok}>{message}</Text> : null}

          <SearchBar onChangeText={setSearch} placeholder="Öğrenci ara..." value={search} />

          {canEdit ? (
            <View style={styles.actions}>
              <Pressable accessibilityRole="button" onPress={markAllPresent} style={styles.secondaryBtn}>
                <Text style={styles.secondaryBtnText}>Hepsi geldi</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ disabled: saveMutation.isPending || !dirty, busy: saveMutation.isPending }}
                disabled={saveMutation.isPending || !dirty}
                onPress={() => saveMutation.mutate()}
                style={[styles.primaryBtn, (!dirty || saveMutation.isPending) && styles.primaryBtnDisabled]}
              >
                {saveMutation.isPending ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.primaryBtnText}>Kaydet</Text>
                )}
              </Pressable>
            </View>
          ) : (
            <Text style={styles.readonly}>Bu sınıf için yoklama düzenleme kullanılamıyor.</Text>
          )}

          {filteredRecords.map((record) => (
            <View key={record.studentId} style={styles.studentRow}>
              <View style={styles.studentInfo}>
                <Text style={styles.studentName}>{studentName(record)}</Text>
                <Text style={styles.studentNo}>No {record.schoolNumber || "—"}</Text>
              </View>
              <View style={styles.statusRow}>
                {statuses.map((status) => (
                  <Pressable
                    accessibilityRole="button"
                    key={status}
                    accessibilityLabel={`${studentName(record)}: ${attendanceLabel(status)}`}
                    accessibilityState={{ selected: record.status === status, disabled: !canEdit }}
                    disabled={!canEdit}
                    onPress={() => updateStatus(record.studentId, status)}
                    style={[
                      styles.statusBtn,
                      record.status === status && {
                        backgroundColor: statusColors[status],
                        borderColor: statusColors[status]
                      },
                      !canEdit && styles.statusBtnDisabled
                    ]}
                  >
                    <Text
                      style={[
                        styles.statusBtnText,
                        record.status === status && styles.statusBtnTextActive
                      ]}
                    >
                      {attendanceLabel(status).slice(0, 3)}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>
          ))}

          {filteredRecords.length === 0 ? (
            <Text style={styles.empty}>Bu sınıfta öğrenci bulunamadı.</Text>
          ) : null}
        </>
      ) : null}
    </PageSheet>
  );
}

const styles = StyleSheet.create({
  info: { fontSize: 13, color: colors.textMuted, paddingHorizontal: 4 },
  ok: { fontSize: 13, color: colors.success, paddingHorizontal: 4 },
  error: { fontSize: 13, color: colors.danger, paddingHorizontal: 4 },
  actions: { flexDirection: "row", gap: 10 },
  secondaryBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    minHeight: 46,
    alignItems: "center",
    justifyContent: "center"
  },
  secondaryBtnText: { fontWeight: "600", color: colors.text },
  primaryBtn: {
    flex: 1,
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    minHeight: 46,
    alignItems: "center",
    justifyContent: "center"
  },
  primaryBtnDisabled: { opacity: 0.55 },
  primaryBtnText: { fontWeight: "600", color: "#fff" },
  readonly: { fontSize: 13, color: colors.textMuted, paddingHorizontal: 4 },
  studentRow: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: 14,
    gap: 10
  },
  studentInfo: { gap: 2 },
  studentName: { fontSize: 15, fontWeight: "600", color: colors.text },
  studentNo: { fontSize: 12, color: colors.textMuted },
  statusRow: { flexDirection: "row", gap: 6 },
  statusBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    minHeight: 40,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surfaceAlt
  },
  statusBtnDisabled: { opacity: 0.5 },
  statusBtnText: { fontSize: 11, fontWeight: "600", color: colors.textMuted },
  statusBtnTextActive: { color: "#fff" },
  empty: { fontSize: 14, color: colors.textMuted, textAlign: "center", marginTop: 20 }
});
