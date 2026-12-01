import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { CalendarClock, Check, ChevronRight, MessageSquareText, Trash2 } from "lucide-react-native";
import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { HomeworkStatusPill } from "@/features/homework/HomeworkStatusPill";
import {
  dueRelativeLabel,
  formatDateTime,
  formatDueDate,
  formatScore,
  rosterStatusLabel
} from "@/features/homework/homeworkUtils";
import { TeacherHomeworkGradeSheet } from "@/features/teacher/TeacherHomeworkGradeSheet";
import { api } from "@/shared/api/client";
import { queryKeys } from "@/shared/api/queryKeys";
import type { GradeHomeworkInput, HomeworkCheckInput, HomeworkCheckStatus, HomeworkRosterEntry } from "@/shared/api/types";
import { accentFor, colors } from "@/shared/theme/colors";
import { BottomSheet } from "@/shared/ui/BottomSheet";
import { ErrorState } from "@/shared/ui/ErrorState";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import { PageSheet } from "@/shared/ui/PageSheet";
import { platformShadow } from "@/shared/ui/platformShadow";

type Tab = "check" | "submissions";
type Draft = { status: HomeworkCheckStatus | ""; note: string };

/** Ödev kontrolü seçenekleri: öğretmen sınıfta her öğrenci için birini işaretler. */
export const CHECK_OPTIONS: { value: HomeworkCheckStatus; label: string; color: string; soft: string }[] = [
  { value: "done", label: "Tamamlandı", color: "#12a67c", soft: "rgba(18, 166, 124, 0.14)" },
  { value: "partial", label: "Yarım", color: "#e8930c", soft: "rgba(232, 147, 12, 0.16)" },
  { value: "missing", label: "Yapılmadı", color: "#e5484d", soft: "rgba(229, 72, 77, 0.14)" }
];

function initials(name: string | undefined) {
  return (name ?? "")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toLocaleUpperCase("tr-TR") ?? "")
    .join("");
}

/**
 * Tek ödevin sayfası. İki sekme:
 *  - Kontrol: öğretmen sınıfta her öğrencinin ödevini tamamlandı / yarım / yapılmadı diye işaretler, not düşer.
 *  - Teslimler: uygulamadan gönderilen teslimler okunur ve puanlanır.
 */
export function TeacherHomeworkDetailScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const params = useLocalSearchParams<{ assignmentId: string }>();
  const assignmentId = Array.isArray(params.assignmentId) ? params.assignmentId[0] : (params.assignmentId ?? "");

  const [tab, setTab] = useState<Tab>("check");
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [noteOpen, setNoteOpen] = useState<string | null>(null);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [gradingId, setGradingId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const rosterQ = useQuery({
    queryKey: queryKeys.homeworkRoster(assignmentId),
    queryFn: () => api.homeworkRoster(assignmentId),
    enabled: Boolean(assignmentId)
  });
  const roster = rosterQ.data;
  const entries = useMemo(() => roster?.entries ?? [], [roster]);

  // Sunucudaki kayıt değişince (ilk yükleme, kaydetme) taslak ona eşitlenir.
  useEffect(() => {
    if (!roster) return;
    const next: Record<string, Draft> = {};
    for (const entry of roster.entries) {
      next[entry.studentId] = { status: entry.check?.status ?? "", note: entry.check?.note ?? "" };
    }
    setDrafts(next);
  }, [roster]);

  const changed = useMemo(
    () =>
      entries.filter((entry) => {
        const draft = drafts[entry.studentId];
        if (!draft || !draft.status) return false;
        return draft.status !== (entry.check?.status ?? "") || draft.note.trim() !== (entry.check?.note ?? "");
      }),
    [drafts, entries]
  );
  const markedCount = entries.filter((entry) => drafts[entry.studentId]?.status).length;

  const saveMut = useMutation({
    mutationFn: (checks: HomeworkCheckInput[]) => api.saveHomeworkChecks(assignmentId, checks),
    onSuccess: (saved, checks) => {
      queryClient.setQueryData(queryKeys.homeworkRoster(assignmentId), saved);
      setSaveError(null);
      setSaveMessage(`${checks.length} öğrencinin kontrolü kaydedildi.`);
    },
    onError: (error) => {
      setSaveMessage(null);
      setSaveError(error instanceof Error ? error.message : "Kontrol kaydedilemedi.");
    }
  });

  const gradeMut = useMutation({
    mutationFn: ({ submissionId, payload }: { submissionId: string; payload: GradeHomeworkInput }) =>
      api.gradeHomeworkSubmission(submissionId, payload),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.homeworkRoster(assignmentId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.homeworkAssignments });
    }
  });

  const deleteMut = useMutation({
    mutationFn: () => api.deleteHomeworkAssignment(assignmentId),
    onSuccess: async () => {
      setConfirmDelete(false);
      await queryClient.invalidateQueries({ queryKey: queryKeys.homeworkAssignments });
      queryClient.removeQueries({ queryKey: queryKeys.homeworkRoster(assignmentId) });
      if (router.canGoBack()) router.back();
      else router.replace("/(app)/teacher/(tabs)/homework" as never);
    },
    onError: (error) => setDeleteError(error instanceof Error ? error.message : "Ödev silinemedi.")
  });

  function setStatus(studentId: string, status: HomeworkCheckStatus) {
    setSaveMessage(null);
    setDrafts((current) => {
      const draft = current[studentId] ?? { status: "", note: "" };
      // Aynı düğmeye yeniden dokunmak, daha önce kaydedilmemiş bir seçimi geri alır.
      const saved = entries.find((entry) => entry.studentId === studentId)?.check;
      const next = draft.status === status && !saved ? "" : status;
      return { ...current, [studentId]: { ...draft, status: next } };
    });
  }

  function markAll(status: HomeworkCheckStatus) {
    setSaveMessage(null);
    setDrafts((current) => {
      const next = { ...current };
      for (const entry of entries) {
        const draft = next[entry.studentId] ?? { status: "", note: "" };
        if (!draft.status) next[entry.studentId] = { ...draft, status };
      }
      return next;
    });
  }

  function save() {
    const checks = changed.map((entry) => {
      const draft = drafts[entry.studentId];
      return { studentId: entry.studentId, status: draft.status as HomeworkCheckStatus, note: draft.note.trim() };
    });
    if (checks.length > 0) saveMut.mutate(checks);
  }

  const gradingEntry = entries.find((entry) => entry.studentId === gradingId) ?? null;
  const summary = roster?.summary;

  const header = summary ? (
    <View style={styles.stats}>
      <Stat label="tamamladı" value={summary.checkedDone} />
      <Stat label="yarım" value={summary.checkedPartial} />
      <Stat label="yapmadı" value={summary.checkedMissing} />
      <Stat label="teslim" value={`${summary.submitted}/${summary.total}`} />
    </View>
  ) : null;

  return (
    <View style={styles.root}>
      <PageSheet
        header={header}
        layout="stack"
        refreshing={rosterQ.isRefetching}
        subtitle={
          roster
            ? `${roster.assignment.className ?? "Sınıf"} · ${roster.assignment.course || "Ödev"} · ${formatDueDate(roster.assignment.dueDate)}`
            : undefined
        }
        title={roster?.assignment.title ?? "Ödev"}
        onRefresh={() => void rosterQ.refetch()}
      >
        {rosterQ.isLoading ? <LoadingBlock /> : null}
        {rosterQ.isError ? <ErrorState message={rosterQ.error.message} onRetry={() => void rosterQ.refetch()} /> : null}

        {roster ? (
          <>
            <View style={styles.card}>
              <View style={styles.dueRow}>
                <CalendarClock color={colors.primaryText} size={15} strokeWidth={2.2} />
                <Text style={styles.dueText}>
                  Son teslim {formatDueDate(roster.assignment.dueDate)} · {dueRelativeLabel(roster.assignment.dueDate)}
                </Text>
              </View>
              {roster.assignment.description ? (
                <Text style={styles.description}>{roster.assignment.description}</Text>
              ) : (
                <Text style={styles.muted}>Bu ödev için açıklama yazılmamış.</Text>
              )}
            </View>

            <View accessibilityRole="tablist" style={styles.toggle}>
              {(["check", "submissions"] as const).map((value) => {
                const selected = tab === value;
                return (
                  <Pressable
                    key={value}
                    accessibilityRole="tab"
                    accessibilityState={{ selected }}
                    onPress={() => setTab(value)}
                    style={[styles.toggleBtn, selected && styles.toggleBtnActive]}
                  >
                    <Text style={[styles.toggleText, selected && styles.toggleTextActive]}>
                      {value === "check" ? `Kontrol (${markedCount}/${entries.length})` : `Teslimler (${roster.summary.submitted})`}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {entries.length === 0 ? <Text style={styles.muted}>Bu sınıfta kayıtlı öğrenci bulunamadı.</Text> : null}

            {tab === "check" && entries.length > 0 ? (
              <>
                <View style={styles.listHead}>
                  <Text style={styles.listTitle}>Ödev kontrolü</Text>
                  {markedCount < entries.length ? (
                    <Pressable
                      accessibilityRole="button"
                      hitSlop={6}
                      onPress={() => markAll("done")}
                      style={({ pressed }) => [styles.allDone, pressed && styles.pressed]}
                    >
                      <Check color="#12a67c" size={15} strokeWidth={2.6} />
                      <Text style={styles.allDoneText}>Kalanlar tamamladı</Text>
                    </Pressable>
                  ) : null}
                </View>

                {saveMessage ? (
                  <View style={[styles.note, { backgroundColor: colors.successSoft }]}>
                    <Check color={colors.success} size={16} strokeWidth={2.6} />
                    <Text style={[styles.noteText, { color: colors.success }]}>{saveMessage}</Text>
                  </View>
                ) : null}
                {saveError ? (
                  <View style={[styles.note, { backgroundColor: colors.dangerSoft }]}>
                    <Text style={[styles.noteText, { color: colors.danger }]}>{saveError}</Text>
                  </View>
                ) : null}

                <View style={styles.students}>
                  {entries.map((entry, index) => {
                    const draft = drafts[entry.studentId] ?? { status: "", note: "" };
                    const person = accentFor(entry.studentName);
                    const showNote = noteOpen === entry.studentId || draft.note.length > 0;
                    return (
                      <View key={entry.studentId} style={[styles.student, index > 0 && styles.studentDivider]}>
                        <View style={styles.studentHead}>
                          <View style={[styles.avatar, { backgroundColor: person.bg }]}>
                            <Text style={[styles.avatarText, { color: person.fg }]}>{initials(entry.studentName)}</Text>
                          </View>
                          <View style={styles.studentCopy}>
                            <Text numberOfLines={1} style={styles.studentName}>
                              {entry.studentName}
                            </Text>
                            <Text style={styles.studentNo}>
                              No {entry.studentNumber}
                              {entry.submission ? " · uygulamadan teslim etti" : ""}
                            </Text>
                          </View>
                          <Pressable
                            accessibilityLabel={`${entry.studentName} için not ${showNote ? "alanını kapat" : "ekle"}`}
                            accessibilityRole="button"
                            hitSlop={8}
                            onPress={() => setNoteOpen((current) => (current === entry.studentId ? null : entry.studentId))}
                            style={[styles.noteBtn, showNote && styles.noteBtnActive]}
                          >
                            <MessageSquareText color={showNote ? colors.primaryText : colors.textMuted} size={17} strokeWidth={2.1} />
                          </Pressable>
                        </View>

                        <View accessibilityRole="radiogroup" style={styles.options}>
                          {CHECK_OPTIONS.map((option) => {
                            const selected = draft.status === option.value;
                            return (
                              <Pressable
                                key={option.value}
                                accessibilityLabel={`${entry.studentName}: ${option.label}`}
                                accessibilityRole="radio"
                                accessibilityState={{ selected }}
                                onPress={() => setStatus(entry.studentId, option.value)}
                                style={[styles.option, selected && { backgroundColor: option.color, borderColor: option.color }]}
                              >
                                <Text style={[styles.optionText, selected && styles.optionTextSelected]}>{option.label}</Text>
                              </Pressable>
                            );
                          })}
                        </View>

                        {showNote ? (
                          <TextInput
                            multiline
                            maxLength={500}
                            onChangeText={(value) => {
                              setSaveMessage(null);
                              setDrafts((current) => ({ ...current, [entry.studentId]: { ...draft, note: value } }));
                            }}
                            placeholder="Kısa not (ör. son iki soru eksik)"
                            placeholderTextColor={colors.textMuted}
                            style={styles.noteInput}
                            textAlignVertical="top"
                            value={draft.note}
                          />
                        ) : null}
                      </View>
                    );
                  })}
                </View>
              </>
            ) : null}

            {tab === "submissions" && entries.length > 0 ? (
              <>
                <View style={styles.listHead}>
                  <Text style={styles.listTitle}>Uygulamadan teslimler</Text>
                  <Text style={styles.listCount}>
                    {roster.summary.graded}/{roster.summary.submitted} değerlendirildi
                  </Text>
                </View>
                <View style={styles.students}>
                  {entries.map((entry, index) => (
                    <SubmissionRow key={entry.studentId} divider={index > 0} entry={entry} onPress={() => setGradingId(entry.studentId)} />
                  ))}
                </View>
              </>
            ) : null}

            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setDeleteError(null);
                setConfirmDelete(true);
              }}
              style={({ pressed }) => [styles.deleteBtn, pressed && styles.pressed]}
            >
              <Trash2 color={colors.danger} size={17} strokeWidth={2.2} />
              <Text style={styles.deleteBtnText}>Ödevi sil</Text>
            </Pressable>
            {/* Sabit kaydet çubuğunun altında kalmasın. */}
            {changed.length > 0 ? <View style={styles.footerSpacer} /> : null}
          </>
        ) : null}
      </PageSheet>

      {tab === "check" && changed.length > 0 ? (
        <View style={[styles.footer, { bottom: insets.bottom + 16 }]}>
          <Pressable
            accessibilityRole="button"
            disabled={saveMut.isPending}
            onPress={save}
            style={({ pressed }) => [
              styles.saveBtn,
              platformShadow("0 10px 24px rgba(29,78,216,0.34)", {
                shadowColor: "#1d4ed8",
                shadowOffset: { width: 0, height: 8 },
                shadowOpacity: 0.3,
                shadowRadius: 14,
                elevation: 8
              }),
              saveMut.isPending && styles.disabled,
              pressed && styles.pressed
            ]}
          >
            {saveMut.isPending ? (
              <ActivityIndicator color="#fff" size="small" />
            ) : (
              <>
                <Check color="#fff" size={18} strokeWidth={2.6} />
                <Text style={styles.saveBtnText}>Kontrolü kaydet · {changed.length} öğrenci</Text>
              </>
            )}
          </Pressable>
        </View>
      ) : null}

      <TeacherHomeworkGradeSheet
        entry={gradingEntry}
        saving={gradeMut.isPending}
        onClose={() => setGradingId(null)}
        onSave={async (submissionId, payload) => {
          await gradeMut.mutateAsync({ submissionId, payload });
        }}
      />

      <BottomSheet
        footer={
          <View style={styles.footerRow}>
            <Pressable
              disabled={deleteMut.isPending}
              onPress={() => setConfirmDelete(false)}
              style={({ pressed }) => [styles.secondaryBtn, pressed && styles.pressed]}
            >
              <Text style={styles.secondaryBtnText}>Vazgeç</Text>
            </Pressable>
            <Pressable
              disabled={deleteMut.isPending}
              onPress={() => deleteMut.mutate()}
              style={({ pressed }) => [styles.dangerBtn, pressed && styles.pressed]}
            >
              {deleteMut.isPending ? <ActivityIndicator color="#fff" /> : <Text style={styles.dangerBtnText}>Evet, sil</Text>}
            </Pressable>
          </View>
        }
        subtitle={roster?.assignment.title}
        title="Ödev silinsin mi?"
        visible={confirmDelete}
        onClose={() => setConfirmDelete(false)}
      >
        <View style={styles.confirmBody}>
          <Text style={styles.confirmText}>
            {roster && (roster.summary.submitted > 0 || roster.summary.checked > 0)
              ? "Bu ödevle birlikte öğrenci teslimleri, puanlar, geri bildirimler ve kontrol kayıtları da silinir. Bu işlem geri alınamaz."
              : "Ödev öğrencilerin listesinden kaldırılır. Bu işlem geri alınamaz."}
          </Text>
          {deleteError ? <Text style={styles.errorText}>{deleteError}</Text> : null}
        </View>
      </BottomSheet>
    </View>
  );
}

function Stat({ label, value }: { label: string; value: number | string }) {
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

function SubmissionRow({ entry, divider, onPress }: { entry: HomeworkRosterEntry; divider: boolean; onPress: () => void }) {
  const { submission } = entry;
  const hasScore = submission?.score !== undefined && submission?.score !== null;
  const label = entry.status === "overdue" ? `${rosterStatusLabel(entry.status)} · süre doldu` : rosterStatusLabel(entry.status);
  const person = accentFor(entry.studentName);

  return (
    <Pressable
      accessibilityHint={submission ? "Teslimi okumak ve değerlendirmek için dokunun" : undefined}
      accessibilityLabel={`${entry.studentName}, ${label}`}
      accessibilityRole="button"
      disabled={!submission}
      onPress={onPress}
      style={({ pressed }) => [styles.student, styles.submissionRow, divider && styles.studentDivider, pressed && styles.pressed]}
    >
      <View style={[styles.avatar, { backgroundColor: person.bg }]}>
        <Text style={[styles.avatarText, { color: person.fg }]}>{initials(entry.studentName)}</Text>
      </View>
      <View style={styles.studentCopy}>
        <Text numberOfLines={1} style={styles.studentName}>
          {entry.studentName}
        </Text>
        <Text numberOfLines={1} style={styles.studentNo}>
          No {entry.studentNumber}
          {submission ? ` · ${formatDateTime(submission.submittedAt)}` : ""}
        </Text>
        <View style={styles.tags}>
          <HomeworkStatusPill label={label} status={entry.status} />
          {submission?.late ? (
            <View style={styles.lateTag}>
              <Text style={styles.lateTagText}>Geç teslim</Text>
            </View>
          ) : null}
        </View>
      </View>
      {hasScore ? (
        <View style={styles.score}>
          <Text style={styles.scoreValue}>{formatScore(submission?.score)}</Text>
          <Text style={styles.scoreMax}>/100</Text>
        </View>
      ) : null}
      {submission ? <ChevronRight color={colors.textMuted} size={18} strokeWidth={2.2} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  stats: { flexDirection: "row", gap: 6 },
  stat: {
    flex: 1,
    paddingVertical: 11,
    paddingHorizontal: 10,
    borderRadius: 16,
    backgroundColor: "rgba(255,255,255,0.16)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.22)",
    gap: 1
  },
  statValue: { fontSize: 21, fontWeight: "700", color: "#ffffff", letterSpacing: -0.4 },
  statLabel: { fontSize: 11.5, fontWeight: "600", color: "rgba(255,255,255,0.88)" },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    gap: 10
  },
  dueRow: { flexDirection: "row", alignItems: "center", gap: 7 },
  dueText: { fontSize: 13.5, fontWeight: "600", color: colors.primaryText },
  description: { fontSize: 14.5, lineHeight: 21, color: colors.textSecondary },
  muted: { fontSize: 13.5, color: colors.textMuted },
  toggle: {
    flexDirection: "row",
    padding: 4,
    borderRadius: 16,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border
  },
  toggleBtn: { flex: 1, minHeight: 40, alignItems: "center", justifyContent: "center", borderRadius: 12 },
  toggleBtnActive: { backgroundColor: colors.primary },
  toggleText: { fontSize: 13.5, fontWeight: "600", color: colors.textMuted },
  toggleTextActive: { color: "#ffffff" },
  listHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 2, marginTop: 4 },
  listTitle: { fontSize: 16, fontWeight: "600", color: colors.text, letterSpacing: -0.2 },
  listCount: { fontSize: 13, fontWeight: "500", color: colors.textMuted },
  allDone: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: 34,
    paddingHorizontal: 12,
    borderRadius: 999,
    backgroundColor: colors.successSoft
  },
  allDoneText: { fontSize: 13, fontWeight: "600", color: colors.success },
  note: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 16 },
  noteText: { flex: 1, fontSize: 13.5, fontWeight: "500", lineHeight: 19 },
  students: {
    backgroundColor: colors.surface,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14
  },
  student: { paddingVertical: 14, gap: 12 },
  submissionRow: { flexDirection: "row", alignItems: "center" },
  studentDivider: { borderTopWidth: 1, borderTopColor: colors.border },
  studentHead: { flexDirection: "row", alignItems: "center", gap: 12 },
  avatar: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  avatarText: { fontSize: 13.5, fontWeight: "700" },
  studentCopy: { flex: 1, minWidth: 0, gap: 1 },
  studentName: { fontSize: 15.5, fontWeight: "600", color: colors.text },
  studentNo: { fontSize: 12.5, color: colors.textMuted },
  noteBtn: {
    width: 38,
    height: 38,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border
  },
  noteBtnActive: { backgroundColor: colors.primarySoft, borderColor: colors.primaryBorder },
  options: { flexDirection: "row", gap: 6 },
  option: {
    flex: 1,
    minHeight: 42,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 13,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border
  },
  optionText: { fontSize: 13.5, fontWeight: "600", color: colors.textSecondary },
  optionTextSelected: { color: "#ffffff" },
  noteInput: {
    minHeight: 64,
    padding: 12,
    borderRadius: 14,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    fontSize: 14.5,
    lineHeight: 20,
    color: colors.text
  },
  tags: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 5 },
  lateTag: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999, backgroundColor: colors.warningSoft },
  lateTagText: { fontSize: 11.5, fontWeight: "600", color: colors.warning },
  score: { flexDirection: "row", alignItems: "baseline" },
  scoreValue: { fontSize: 20, fontWeight: "700", color: colors.text },
  scoreMax: { fontSize: 12, color: colors.textMuted },
  deleteBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    minHeight: 48,
    borderRadius: 16,
    backgroundColor: colors.dangerSoft,
    marginTop: 4
  },
  deleteBtnText: { fontSize: 14.5, fontWeight: "600", color: colors.danger },
  footerSpacer: { height: 64 },
  footer: { position: "absolute", left: 16, right: 16 },
  saveBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    minHeight: 54,
    borderRadius: 18,
    backgroundColor: colors.primary
  },
  saveBtnText: { fontSize: 15, fontWeight: "600", color: "#ffffff" },
  disabled: { opacity: 0.5 },
  pressed: { opacity: 0.7 },
  footerRow: { flexDirection: "row", gap: 10 },
  secondaryBtn: {
    flex: 1,
    minHeight: 50,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 16,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border
  },
  secondaryBtnText: { fontSize: 15, fontWeight: "600", color: colors.text },
  dangerBtn: { flex: 1, minHeight: 50, alignItems: "center", justifyContent: "center", borderRadius: 16, backgroundColor: colors.danger },
  dangerBtnText: { fontSize: 15, fontWeight: "600", color: "#ffffff" },
  confirmBody: { paddingHorizontal: 20, paddingBottom: 12, gap: 10 },
  confirmText: { fontSize: 14.5, lineHeight: 21, color: colors.textSecondary },
  errorText: { fontSize: 13, fontWeight: "500", color: colors.danger }
});
