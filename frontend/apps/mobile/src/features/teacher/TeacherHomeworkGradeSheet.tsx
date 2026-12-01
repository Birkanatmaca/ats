import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { HomeworkStatusPill } from "@/features/homework/HomeworkStatusPill";
import { formatDateTime, formatScore, parseScoreInput, rosterStatusLabel } from "@/features/homework/homeworkUtils";
import type { GradeHomeworkInput, HomeworkRosterEntry } from "@/shared/api/types";
import { colors, radius } from "@/shared/theme/colors";
import { BottomSheet } from "@/shared/ui/BottomSheet";

type Props = {
  /** null → kapalı */
  entry: HomeworkRosterEntry | null;
  saving: boolean;
  onClose: () => void;
  onSave: (submissionId: string, payload: GradeHomeworkInput) => Promise<void>;
};

export function TeacherHomeworkGradeSheet({ entry, saving, onClose, onSave }: Props) {
  const [shown, setShown] = useState<HomeworkRosterEntry | null>(entry);
  const [scoreInput, setScoreInput] = useState("");
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState<string | null>(null);

  const submissionId = entry?.submission?.id ?? null;

  useEffect(() => {
    if (entry) setShown(entry);
  }, [entry]);

  useEffect(() => {
    if (!entry?.submission) return;
    const { score, feedback: existing } = entry.submission;
    setScoreInput(score === undefined || score === null ? "" : formatScore(score));
    setFeedback(existing ?? "");
    setError(null);
    // Yalnızca farklı bir teslim açıldığında formu doldur.
  }, [submissionId]);

  const submission = shown?.submission;
  if (!shown || !submission) return null;

  const parsed = parseScoreInput(scoreInput);
  const hadScore = submission.score !== undefined && submission.score !== null;

  async function handleSave() {
    if (!submission) return;
    if (!parsed.ok) return setError(parsed.message);
    const trimmed = feedback.trim();
    if (parsed.value === null && !trimmed && !hadScore && !submission.feedback) {
      return setError("Puan veya geri bildirim girin.");
    }
    const payload: GradeHomeworkInput = { feedback: trimmed };
    // Puan alanı boşaltıldıysa mevcut puanı temizle; hiç puan yoksa alanı gönderme.
    if (parsed.value !== null) payload.score = parsed.value;
    else if (hadScore) payload.score = null;
    setError(null);
    try {
      await onSave(submission.id, payload);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Değerlendirme kaydedilemedi.");
    }
  }

  return (
    <BottomSheet
      avoidKeyboard
      footer={
        <View style={styles.footerRow}>
          <Pressable disabled={saving} onPress={onClose} style={({ pressed }) => [styles.secondaryBtn, pressed && styles.pressed]}>
            <Text style={styles.secondaryBtnText}>Vazgeç</Text>
          </Pressable>
          <Pressable
            disabled={saving}
            onPress={() => void handleSave()}
            style={({ pressed }) => [styles.primaryBtn, saving && styles.btnDisabled, pressed && styles.pressed]}
          >
            {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryBtnText}>Kaydet</Text>}
          </Pressable>
        </View>
      }
      headerAccessory={<HomeworkStatusPill label={rosterStatusLabel(shown.status)} status={shown.status} />}
      subtitle={`No ${shown.studentNumber} · Teslim: ${formatDateTime(submission.submittedAt)}`}
      title={shown.studentName}
      visible={Boolean(entry)}
      onClose={onClose}
    >
      <ScrollView bounces={false} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {error ? (
          <View style={styles.errorCard}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        <View style={styles.section}>
          <View style={styles.sectionHead}>
            <Text style={styles.label}>Öğrencinin teslimi</Text>
            {submission.late ? (
              <View style={styles.lateTag}>
                <Text style={styles.lateTagText}>Geç teslim</Text>
              </View>
            ) : null}
          </View>
          <View style={styles.submissionBox}>
            <Text selectable style={styles.submissionText}>
              {submission.content}
            </Text>
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.label}>Puan (0–100, isteğe bağlı)</Text>
          <View style={styles.scoreRow}>
            <TextInput
              accessibilityLabel="Puan"
              keyboardType="decimal-pad"
              maxLength={5}
              onChangeText={(text) => {
                setScoreInput(text);
                if (error) setError(null);
              }}
              placeholder="—"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, styles.scoreInput, !parsed.ok && styles.inputError]}
              value={scoreInput}
            />
            <Text style={styles.scoreMax}>/ 100</Text>
          </View>
          {!parsed.ok ? <Text style={styles.hintError}>{parsed.message}</Text> : null}
        </View>

        <View style={styles.section}>
          <Text style={styles.label}>Geri bildirim</Text>
          <TextInput
            accessibilityLabel="Geri bildirim"
            multiline
            onChangeText={(text) => {
              setFeedback(text);
              if (error) setError(null);
            }}
            placeholder="Öğrenciye ve velisine görünecek kısa bir not…"
            placeholderTextColor={colors.textMuted}
            style={[styles.input, styles.textArea]}
            value={feedback}
          />
          <Text style={styles.hint}>Kaydettiğinizde öğrenci ve velisi bildirim alır.</Text>
        </View>
      </ScrollView>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: 20, paddingBottom: 12, gap: 16 },
  errorCard: { backgroundColor: colors.dangerSoft, borderRadius: 12, padding: 12 },
  errorText: { color: colors.danger, fontSize: 13, fontWeight: "600" },
  section: { gap: 8 },
  sectionHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  label: { fontSize: 12, fontWeight: "600", color: colors.textMuted, textTransform: "uppercase", letterSpacing: 0.4 },
  hint: { fontSize: 12, color: colors.textMuted },
  hintError: { fontSize: 12, color: colors.danger, fontWeight: "500" },
  lateTag: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill, backgroundColor: colors.dangerSoft },
  lateTagText: { fontSize: 11, fontWeight: "600", color: colors.danger },
  submissionBox: {
    padding: 12,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border
  },
  submissionText: { fontSize: 15, lineHeight: 22, color: colors.text },
  scoreRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  input: {
    minHeight: 46,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    color: colors.text,
    backgroundColor: colors.background
  },
  inputError: { borderColor: colors.danger },
  scoreInput: { width: 96, fontSize: 22, fontWeight: "700", textAlign: "center" },
  scoreMax: { fontSize: 16, fontWeight: "600", color: colors.textMuted },
  textArea: { minHeight: 100, textAlignVertical: "top" },
  footerRow: { flexDirection: "row", gap: 10 },
  secondaryBtn: {
    flex: 1,
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.background
  },
  secondaryBtnText: { fontSize: 14, fontWeight: "600", color: colors.text },
  primaryBtn: {
    flex: 1,
    minHeight: 48,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.primary
  },
  primaryBtnText: { fontSize: 14, fontWeight: "600", color: "#fff" },
  btnDisabled: { opacity: 0.5 },
  pressed: { opacity: 0.88 }
});
