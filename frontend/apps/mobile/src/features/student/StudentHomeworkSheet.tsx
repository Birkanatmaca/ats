import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2 } from "lucide-react-native";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { HomeworkDetailContent } from "@/features/homework/HomeworkDetailContent";
import { HomeworkStatusPill } from "@/features/homework/HomeworkStatusPill";
import { HOMEWORK_CONTENT_LIMIT } from "@/features/homework/homeworkUtils";
import { api } from "@/shared/api/client";
import { queryKeys } from "@/shared/api/queryKeys";
import type { StudentHomeworkItem } from "@/shared/api/types";
import { colors, radius, roleColors } from "@/shared/theme/colors";
import { BottomSheet } from "@/shared/ui/BottomSheet";

type Props = {
  /** null → kapalı */
  item: StudentHomeworkItem | null;
  onClose: () => void;
};

export function StudentHomeworkSheet({ item, onClose }: Props) {
  const queryClient = useQueryClient();
  // Kapanış animasyonu sırasında içerik kaybolmasın diye son açık ödevi tut.
  const [shown, setShown] = useState<StudentHomeworkItem | null>(item);
  const [content, setContent] = useState("");
  const [resubmitting, setResubmitting] = useState(false);
  const [justSubmitted, setJustSubmitted] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const assignmentId = item?.assignment.id ?? null;

  useEffect(() => {
    if (item) setShown(item);
  }, [item]);

  useEffect(() => {
    // Yeni bir ödev açıldığında formu sıfırla.
    setContent("");
    setResubmitting(false);
    setJustSubmitted(false);
    setLocalError(null);
  }, [assignmentId]);

  const submitMut = useMutation({
    mutationFn: (payload: { assignmentId: string; content: string }) =>
      api.submitStudentHomework(payload.assignmentId, payload.content),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.studentHomework });
      setResubmitting(false);
      setContent("");
      setJustSubmitted(true);
    },
    onError: (error) => {
      setLocalError(error instanceof Error ? error.message : "Ödev teslim edilemedi.");
    }
  });

  if (!shown) return null;

  const { assignment, status, submission } = shown;
  const hasSubmission = Boolean(submission);
  const editing = !hasSubmission || resubmitting;
  const trimmed = content.trim();
  const tooLong = content.length > HOMEWORK_CONTENT_LIMIT;
  const canSubmit = trimmed.length > 0 && !tooLong && !submitMut.isPending;

  function submit() {
    if (!trimmed) {
      setLocalError("Teslim etmek için çalışmanı yaz.");
      return;
    }
    if (tooLong) {
      setLocalError(`En fazla ${HOMEWORK_CONTENT_LIMIT} karakter yazabilirsin.`);
      return;
    }
    setLocalError(null);
    submitMut.mutate({ assignmentId: assignment.id, content: trimmed });
  }

  function startResubmit() {
    setContent(submission?.content ?? "");
    setJustSubmitted(false);
    setLocalError(null);
    setResubmitting(true);
  }

  const footer = editing ? (
    <View style={styles.footerRow}>
      {resubmitting ? (
        <Pressable
          disabled={submitMut.isPending}
          onPress={() => {
            setResubmitting(false);
            setLocalError(null);
          }}
          style={({ pressed }) => [styles.secondaryBtn, pressed && styles.pressed]}
        >
          <Text style={styles.secondaryBtnText}>Vazgeç</Text>
        </Pressable>
      ) : null}
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: !canSubmit }}
        disabled={!canSubmit}
        onPress={submit}
        style={({ pressed }) => [styles.primaryBtn, !canSubmit && styles.btnDisabled, pressed && styles.pressed]}
      >
        {submitMut.isPending ? (
          <ActivityIndicator color={colors.text} />
        ) : (
          <Text style={styles.primaryBtnText}>{resubmitting ? "Yeniden teslim et" : "Teslim et"}</Text>
        )}
      </Pressable>
    </View>
  ) : (
    <View style={styles.footerRow}>
      <Pressable onPress={startResubmit} style={({ pressed }) => [styles.secondaryBtn, pressed && styles.pressed]}>
        <Text style={styles.secondaryBtnText}>Yeniden teslim et</Text>
      </Pressable>
      <Pressable onPress={onClose} style={({ pressed }) => [styles.primaryBtn, pressed && styles.pressed]}>
        <Text style={styles.primaryBtnText}>Tamam</Text>
      </Pressable>
    </View>
  );

  return (
    <BottomSheet
      avoidKeyboard
      footer={footer}
      headerAccessory={<HomeworkStatusPill status={status} />}
      subtitle={[assignment.course, assignment.className].filter(Boolean).join(" · ")}
      title={assignment.title}
      visible={Boolean(item)}
      onClose={onClose}
    >
      <ScrollView
        bounces={false}
        contentContainerStyle={styles.body}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {justSubmitted ? (
          <View style={styles.successBanner}>
            <CheckCircle2 color={colors.success} size={18} strokeWidth={2.4} />
            <Text style={styles.successText}>Ödevin teslim edildi. Öğretmenin değerlendirince bildirim alacaksın.</Text>
          </View>
        ) : null}

        <HomeworkDetailContent hideSubmission={resubmitting} item={shown} submissionTitle="Teslimin" />

        {editing ? (
          <View style={styles.form}>
            {resubmitting ? (
              <View style={styles.warnBanner}>
                <AlertTriangle color={colors.warning} size={18} strokeWidth={2.4} />
                <Text style={styles.warnText}>
                  {status === "graded"
                    ? "Yeniden teslim edersen önceki teslimin silinir; öğretmeninin verdiği puan ve geri bildirim sıfırlanır."
                    : "Yeniden teslim edersen yeni metin önceki tesliminin yerine geçer."}
                </Text>
              </View>
            ) : status === "overdue" ? (
              <View style={styles.warnBanner}>
                <AlertTriangle color={colors.warning} size={18} strokeWidth={2.4} />
                <Text style={styles.warnText}>Teslim tarihi geçti. Yine de teslim edebilirsin; geç teslim olarak işaretlenir.</Text>
              </View>
            ) : null}

            <Text style={styles.formLabel}>Çalışman</Text>
            <TextInput
              accessibilityLabel="Ödev teslim metni"
              multiline
              onChangeText={(text) => {
                setContent(text);
                if (localError) setLocalError(null);
              }}
              placeholder="Cevabını ve çözüm adımlarını buraya yaz…"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, tooLong && styles.inputError]}
              value={content}
            />
            <View style={styles.formFoot}>
              <Text style={styles.hint}>Bu aşamada yalnızca metin teslim edilebilir.</Text>
              <Text style={[styles.counter, tooLong && { color: colors.danger }]}>
                {content.length}/{HOMEWORK_CONTENT_LIMIT}
              </Text>
            </View>
            {localError ? <Text style={styles.errorText}>{localError}</Text> : null}
          </View>
        ) : null}
      </ScrollView>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: 20, paddingBottom: 16, gap: 16 },
  successBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 12,
    borderRadius: radius.md,
    backgroundColor: colors.successSoft
  },
  successText: { flex: 1, fontSize: 13, fontWeight: "600", color: colors.success, lineHeight: 18 },
  warnBanner: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    padding: 12,
    borderRadius: radius.md,
    backgroundColor: colors.warningSoft
  },
  warnText: { flex: 1, fontSize: 13, fontWeight: "500", color: colors.text, lineHeight: 18 },
  form: { gap: 8 },
  formLabel: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.textMuted,
    letterSpacing: 0.4,
    textTransform: "uppercase"
  },
  input: {
    minHeight: 140,
    maxHeight: 260,
    textAlignVertical: "top",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    lineHeight: 22,
    color: colors.text,
    backgroundColor: colors.background
  },
  inputError: { borderColor: colors.danger },
  formFoot: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  hint: { flex: 1, fontSize: 12, color: colors.textMuted },
  counter: { fontSize: 12, fontWeight: "600", color: colors.textMuted },
  errorText: { fontSize: 13, fontWeight: "600", color: colors.danger },
  footerRow: { flexDirection: "row", gap: 10 },
  secondaryBtn: {
    flex: 1,
    minHeight: 50,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.background
  },
  secondaryBtnText: { fontSize: 15, fontWeight: "600", color: colors.text },
  primaryBtn: {
    flex: 1,
    minHeight: 50,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: roleColors.student.main
  },
  primaryBtnText: { fontSize: 15, fontWeight: "700", color: colors.text },
  btnDisabled: { opacity: 0.45 },
  pressed: { opacity: 0.85 }
});
