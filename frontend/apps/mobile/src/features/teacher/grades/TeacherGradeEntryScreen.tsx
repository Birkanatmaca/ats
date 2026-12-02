import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";
import { useGradeScope, type GradeScope } from "@/features/teacher/grades/useGradeScope";
import { Check } from "lucide-react-native";
import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { formatGradeDate, formatGradeNumber, gradeTypeMeta, parseGradeScore } from "@/features/teacher/grades/gradeTypes";
import { api } from "@/shared/api/client";
import { queryKeys } from "@/shared/api/queryKeys";
import { accentFor, colors, radius } from "@/shared/theme/colors";
import { EmptyState } from "@/shared/ui/EmptyState";
import { ErrorState } from "@/shared/ui/ErrorState";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import { PageSheet } from "@/shared/ui/PageSheet";
import { platformShadow } from "@/shared/ui/platformShadow";

/** Bir not kaleminin öğrenci notları: sınıf listesi, her öğrenci için puan alanı ve altta kaydet çubuğu. */
export function TeacherGradeEntryScreen({ scope = "teacher" }: { scope?: GradeScope }) {
  const { assessmentId } = useLocalSearchParams<{ assessmentId: string }>();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const [scores, setScores] = useState<Record<string, string>>({});
  const [dirty, setDirty] = useState(false);
  const [message, setMessage] = useState<{ tone: "error" | "success"; text: string } | null>(null);

  const assessmentsQ = useQuery({ queryKey: queryKeys.academicAssessments, queryFn: () => api.academicAssessments() });
  const { studentsQ } = useGradeScope(scope);
  const resultsQ = useQuery({
    queryKey: queryKeys.academicAssessmentResults(assessmentId),
    queryFn: () => api.academicResults(assessmentId),
    enabled: Boolean(assessmentId)
  });

  const assessment = (assessmentsQ.data ?? []).find((item) => item.id === assessmentId);
  const maxScore = assessment?.maxScore ?? 100;
  const students = useMemo(
    () =>
      (studentsQ.data ?? [])
        .filter((student) => student.classId === assessment?.classId)
        .sort((a, b) => `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`, "tr")),
    [studentsQ.data, assessment?.classId]
  );
  const saved = useMemo(() => new Map((resultsQ.data ?? []).map((item) => [item.studentId, item.score])), [resultsQ.data]);

  // Kayıtlı notlar alanlara yerleşir; öğretmen yazmaya başladıysa üzerine yazılmaz.
  useEffect(() => {
    if (dirty || !resultsQ.data) return;
    setScores(Object.fromEntries(resultsQ.data.map((item) => [item.studentId, formatGradeNumber(item.score)])));
  }, [resultsQ.data, dirty]);

  const parsed = students.map((student) => ({ student, parse: parseGradeScore(scores[student.id] ?? "", maxScore) }));
  const filled = parsed.filter((row) => row.parse.ok && row.parse.value !== null);
  const invalidCount = parsed.filter((row) => !row.parse.ok).length;
  const average = filled.length > 0 ? filled.reduce((sum, row) => sum + (row.parse.ok ? (row.parse.value ?? 0) : 0), 0) / filled.length : null;
  const emptyCount = students.length - filled.length - invalidCount;

  function setScore(studentId: string, value: string) {
    setScores((current) => ({ ...current, [studentId]: value }));
    setDirty(true);
    setMessage(null);
  }

  function fillEmptyWithMax() {
    setScores((current) => {
      const next = { ...current };
      for (const student of students) {
        if (!(next[student.id] ?? "").trim()) next[student.id] = formatGradeNumber(maxScore);
      }
      return next;
    });
    setDirty(true);
    setMessage(null);
  }

  const saveMut = useMutation({
    mutationFn: async () => {
      if (invalidCount > 0) throw new Error(`Notlar 0 ile ${formatGradeNumber(maxScore)} arasında olmalı. Kırmızı alanları düzeltin.`);
      // Kayıtlı bir not boş bırakılarak silinemez; değiştirilmek isteniyorsa yeni değer yazılır.
      const cleared = students.filter((student) => saved.has(student.id) && !(scores[student.id] ?? "").trim());
      if (cleared.length > 0) {
        throw new Error("Kayıtlı bir not boş bırakılamaz. Yeni notu yazın ya da eski notu geri girin.");
      }
      const rows = filled.map((row) => ({ studentId: row.student.id, score: row.parse.ok ? (row.parse.value ?? 0) : 0, note: "" }));
      if (rows.length === 0) throw new Error("En az bir not girin.");
      return api.saveAcademicResults(assessmentId, rows);
    },
    onSuccess: async (rows) => {
      setDirty(false);
      setMessage({ tone: "success", text: `${rows.length} öğrencinin notu kaydedildi.` });
      await queryClient.invalidateQueries({ queryKey: queryKeys.academicAssessmentResults(assessmentId) });
      if (assessment?.classId) void queryClient.invalidateQueries({ queryKey: queryKeys.classAcademicSummary(assessment.classId) });
    },
    onError: (error) => setMessage({ tone: "error", text: error instanceof Error ? error.message : "Notlar kaydedilemedi." })
  });

  const loading = assessmentsQ.isLoading || studentsQ.isLoading || resultsQ.isLoading;
  const error = assessmentsQ.error ?? studentsQ.error ?? resultsQ.error;
  const meta = assessment ? gradeTypeMeta(assessment.assessmentType) : null;
  const refetchAll = () => {
    void assessmentsQ.refetch();
    void studentsQ.refetch();
    void resultsQ.refetch();
  };

  const header = assessment ? (
    <View style={styles.stats}>
      <Stat label="not girildi" value={`${filled.length}/${students.length}`} />
      <Stat label="ortalama" value={average === null ? "—" : formatGradeNumber(Math.round(average * 10) / 10)} />
      <Stat label="tam puan" value={formatGradeNumber(maxScore)} />
    </View>
  ) : undefined;

  return (
    <View style={styles.root}>
      <PageSheet
        header={header}
        layout="stack"
        refreshing={resultsQ.isRefetching}
        subtitle={assessment && meta ? `${assessment.className ?? ""} · ${assessment.subjectName} · ${meta.label}` : undefined}
        title={assessment?.name ?? "Not girişi"}
        onRefresh={refetchAll}
      >
        {loading ? <LoadingBlock /> : null}
        {!loading && error ? <ErrorState message={error.message} onRetry={refetchAll} /> : null}
        {!loading && !error && !assessment ? (
          <EmptyState message="Bu not kalemi silinmiş ya da size ait değil." title="Not kalemi bulunamadı" />
        ) : null}

        {!loading && !error && assessment && meta ? (
          <>
            <View style={styles.toolbar}>
              <Text style={styles.toolbarText}>
                {meta.dateLabel}: {formatGradeDate(assessment.assessmentDate)}
              </Text>
              {emptyCount > 0 ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={fillEmptyWithMax}
                  style={({ pressed }) => [styles.fillBtn, pressed && styles.pressed]}
                >
                  <Text style={styles.fillBtnText}>Boşlara tam puan ver</Text>
                </Pressable>
              ) : null}
            </View>

            {students.length === 0 ? (
              <EmptyState message="Bu sınıfta kayıtlı öğrenci görünmüyor." title="Öğrenci yok" />
            ) : (
              <View style={styles.list}>
                {parsed.map(({ student, parse }, index) => {
                  const value = scores[student.id] ?? "";
                  const hasValue = parse.ok && parse.value !== null;
                  const tone = accentFor(student.id);
                  return (
                    <View key={student.id} style={[styles.row, index > 0 && styles.rowDivider]}>
                      <View style={[styles.avatar, { backgroundColor: tone.bg }]}>
                        <Text style={[styles.avatarText, { color: tone.fg }]}>
                          {(student.firstName[0] ?? "").toLocaleUpperCase("tr-TR")}
                          {(student.lastName[0] ?? "").toLocaleUpperCase("tr-TR")}
                        </Text>
                      </View>
                      <View style={styles.rowCopy}>
                        <Text numberOfLines={1} style={styles.studentName}>
                          {student.firstName} {student.lastName}
                        </Text>
                        <Text style={styles.studentMeta}>{student.schoolNumber}</Text>
                      </View>
                      <View style={[styles.scoreBox, hasValue && styles.scoreBoxFilled, !parse.ok && styles.scoreBoxError]}>
                        <TextInput
                          accessibilityLabel={`${student.firstName} ${student.lastName} notu, en fazla ${formatGradeNumber(maxScore)}`}
                          keyboardType="decimal-pad"
                          maxLength={6}
                          onChangeText={(text) => setScore(student.id, text)}
                          placeholder="—"
                          placeholderTextColor={colors.textMuted}
                          selectTextOnFocus
                          style={styles.scoreInput}
                          value={value}
                        />
                      </View>
                    </View>
                  );
                })}
              </View>
            )}

            {message ? (
              <View accessibilityLiveRegion="polite" style={[styles.message, message.tone === "error" ? styles.messageError : styles.messageSuccess]}>
                <Text style={[styles.messageText, { color: message.tone === "error" ? colors.danger : colors.success }]}>{message.text}</Text>
              </View>
            ) : null}

            {/* Alttaki kaydet çubuğunun kapladığı yer kadar boşluk. */}
            <View style={styles.barSpacer} />
          </>
        ) : null}
      </PageSheet>

      {assessment && students.length > 0 ? (
        <View
          style={[
            styles.bar,
            { paddingBottom: insets.bottom + 12 },
            platformShadow("0 -8px 24px rgba(17, 26, 51, 0.10)", {
              shadowColor: "#111a33",
              shadowOffset: { width: 0, height: -6 },
              shadowOpacity: 0.1,
              shadowRadius: 16,
              elevation: 16
            })
          ]}
        >
          <Pressable
            accessibilityRole="button"
            disabled={!dirty || saveMut.isPending}
            onPress={() => saveMut.mutate()}
            style={({ pressed }) => [styles.saveBtn, (!dirty || saveMut.isPending) && styles.saveBtnDisabled, pressed && styles.pressed]}
          >
            {saveMut.isPending ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <>
                <Check color="#fff" size={18} strokeWidth={2.6} />
                <Text style={styles.saveText}>{dirty ? `Notları kaydet (${filled.length})` : "Notlar kayıtlı"}</Text>
              </>
            )}
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat}>
      <Text adjustsFontSizeToFit numberOfLines={1} style={styles.statValue}>
        {value}
      </Text>
      <Text numberOfLines={1} style={styles.statLabel}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  pressed: { opacity: 0.75 },
  stats: { flexDirection: "row", gap: 8 },
  stat: {
    flex: 1,
    minWidth: 0,
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: 16,
    backgroundColor: "rgba(255,255,255,0.16)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.26)",
    gap: 2
  },
  statValue: { fontSize: 21, fontWeight: "700", color: "#ffffff", letterSpacing: -0.4 },
  statLabel: { fontSize: 11.5, fontWeight: "600", color: "rgba(255,255,255,0.88)" },

  toolbar: { flexDirection: "row", alignItems: "center", gap: 10 },
  toolbarText: { flex: 1, fontSize: 13, fontWeight: "500", color: colors.textMuted },
  fillBtn: {
    minHeight: 38,
    justifyContent: "center",
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.primaryBorder
  },
  fillBtnText: { fontSize: 13, fontWeight: "600", color: colors.primaryText },

  list: {
    backgroundColor: colors.surface,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14
  },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 11 },
  rowDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  avatar: { width: 40, height: 40, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  avatarText: { fontSize: 13.5, fontWeight: "700" },
  rowCopy: { flex: 1, minWidth: 0, gap: 2 },
  studentName: { fontSize: 15, fontWeight: "600", color: colors.text },
  studentMeta: { fontSize: 12, color: colors.textMuted },
  scoreBox: {
    width: 76,
    height: 46,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.background,
    justifyContent: "center"
  },
  scoreBoxFilled: { borderColor: colors.primaryBorder, backgroundColor: colors.primarySoft },
  scoreBoxError: { borderColor: colors.danger, backgroundColor: colors.dangerSoft },
  scoreInput: { fontSize: 17, fontWeight: "700", color: colors.text, textAlign: "center", paddingVertical: 0, paddingHorizontal: 6 },

  message: { borderRadius: 14, padding: 12 },
  messageError: { backgroundColor: colors.dangerSoft },
  messageSuccess: { backgroundColor: colors.successSoft },
  messageText: { fontSize: 13.5, fontWeight: "600" },

  barSpacer: { height: 64 },
  bar: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingTop: 12,
    paddingHorizontal: 16,
    backgroundColor: colors.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border
  },
  saveBtn: {
    minHeight: 52,
    borderRadius: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: colors.primary
  },
  saveBtnDisabled: { opacity: 0.5 },
  saveText: { fontSize: 15.5, fontWeight: "600", color: "#fff" }
});
