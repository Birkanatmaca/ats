import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { isoToTurkishDateInput, parseTurkishDateInput, toIsoDate } from "@/features/homework/homeworkUtils";
import { GRADE_TYPES, gradeTypeMeta, suggestGradeName } from "@/features/teacher/grades/gradeTypes";
import type { AcademicAssessment, AcademicAssessmentType } from "@/shared/api/types";
import { accents, colors, radius } from "@/shared/theme/colors";
import { BottomSheet } from "@/shared/ui/BottomSheet";

export type GradeItemPayload = {
  name: string;
  assessmentType: AcademicAssessmentType;
  maxScore: number;
  assessmentDate: string;
};

type Props = {
  visible: boolean;
  saving: boolean;
  /** Doluysa düzenleme, boşsa yeni kalem. */
  editing?: AcademicAssessment | null;
  /** Yeni kalemde önce seçili gelecek tür. */
  initialType?: AcademicAssessmentType;
  /** "5/A · Matematik" */
  contextLabel: string;
  /** Aynı sınıf ve dersteki kalemler; ad önerisi için. */
  existing: AcademicAssessment[];
  onClose: () => void;
  onSubmit: (payload: GradeItemPayload) => Promise<void>;
};

const MAX_SCORE_PRESETS = [100, 50, 20, 10];

/** Not kalemi ekleme ve düzenleme: tür, ad, tarih ve tam puan. */
export function TeacherGradeItemSheet({ visible, saving, editing, initialType, contextLabel, existing, onClose, onSubmit }: Props) {
  const [type, setType] = useState<AcademicAssessmentType>("exam");
  const [name, setName] = useState("");
  // Ad elle değiştirilmediyse tür değişince öneri de değişir.
  const [nameTouched, setNameTouched] = useState(false);
  const [dateInput, setDateInput] = useState("");
  const [maxInput, setMaxInput] = useState("100");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    const startType = editing?.assessmentType ?? initialType ?? "exam";
    setType(startType);
    setName(editing?.name ?? suggestGradeName(startType, existing));
    setNameTouched(Boolean(editing));
    setDateInput(isoToTurkishDateInput(editing?.assessmentDate.slice(0, 10) ?? toIsoDate(new Date())));
    setMaxInput(String(editing?.maxScore ?? 100));
    setError(null);
    // Yalnızca açılışta sıfırla; liste arka planda yenilenirse form silinmesin.
  }, [visible]);

  const meta = gradeTypeMeta(type);
  const dateIso = parseTurkishDateInput(dateInput);
  const maxScore = Number(maxInput.replace(",", "."));
  const maxValid = Number.isFinite(maxScore) && maxScore > 0 && maxScore <= 1000;
  const canSubmit = Boolean(name.trim() && dateIso && maxValid) && !saving;

  function pickType(next: AcademicAssessmentType) {
    setType(next);
    if (!nameTouched) setName(suggestGradeName(next, existing));
  }

  async function handleSubmit() {
    if (!name.trim()) return setError("Not kalemine bir ad verin.");
    if (!dateIso) return setError("Tarihi GG.AA.YYYY biçiminde girin.");
    if (!maxValid) return setError("Tam puan 1 ile 1000 arasında olmalı.");
    setError(null);
    try {
      await onSubmit({ name: name.trim(), assessmentType: type, maxScore, assessmentDate: dateIso });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Not kalemi kaydedilemedi.");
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
            disabled={!canSubmit}
            onPress={() => void handleSubmit()}
            style={({ pressed }) => [styles.primaryBtn, !canSubmit && styles.btnDisabled, pressed && styles.pressed]}
          >
            {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryBtnText}>{editing ? "Kaydet" : "Ekle"}</Text>}
          </Pressable>
        </View>
      }
      headerAccessory={
        <View style={[styles.headerIcon, { backgroundColor: accents[meta.accent].bg }]}>
          <meta.icon color={accents[meta.accent].fg} size={22} strokeWidth={2.1} />
        </View>
      }
      subtitle={contextLabel}
      title={editing ? "Not kalemini düzenle" : "Yeni not kalemi"}
      visible={visible}
      onClose={onClose}
    >
      <ScrollView bounces={false} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {error ? (
          <View style={styles.errorCard}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        <View style={styles.section}>
          <Text style={styles.label}>Tür</Text>
          <View style={styles.typeGrid}>
            {GRADE_TYPES.map((item) => {
              const active = item.type === type;
              const tone = accents[item.accent];
              return (
                <Pressable
                  key={item.type}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => pickType(item.type)}
                  style={[styles.typeTile, active && { borderColor: tone.fg, backgroundColor: tone.bg }]}
                >
                  <item.icon color={active ? tone.fg : colors.textMuted} size={18} strokeWidth={2.1} />
                  <Text numberOfLines={1} style={[styles.typeText, active && { color: tone.fg }]}>
                    {item.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={styles.hint}>{meta.hint}</Text>
        </View>

        <View style={styles.section}>
          <Text style={styles.label}>Ad</Text>
          <TextInput
            accessibilityLabel="Not kalemi adı"
            maxLength={120}
            onChangeText={(value) => {
              setName(value);
              setNameTouched(true);
            }}
            placeholder="Ör. 1. Performans ödevi"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            value={name}
          />
        </View>

        <View style={styles.row}>
          <View style={[styles.section, styles.flex]}>
            <Text style={styles.label}>{meta.dateLabel}</Text>
            <TextInput
              accessibilityLabel={`${meta.dateLabel}, gün ay yıl`}
              keyboardType="numbers-and-punctuation"
              maxLength={10}
              onChangeText={setDateInput}
              placeholder="GG.AA.YYYY"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, dateInput.length > 0 && !dateIso && styles.inputError]}
              value={dateInput}
            />
          </View>
          <View style={[styles.section, styles.maxField]}>
            <Text style={styles.label}>Tam puan</Text>
            <TextInput
              accessibilityLabel="Tam puan"
              keyboardType="decimal-pad"
              maxLength={5}
              onChangeText={setMaxInput}
              placeholder="100"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, styles.inputCenter, maxInput.length > 0 && !maxValid && styles.inputError]}
              value={maxInput}
            />
          </View>
        </View>

        <View style={styles.chipRow}>
          {MAX_SCORE_PRESETS.map((preset) => {
            const active = maxValid && maxScore === preset;
            return (
              <Pressable
                key={preset}
                accessibilityLabel={`Tam puan ${preset}`}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => setMaxInput(String(preset))}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{preset} üzerinden</Text>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: 20, paddingBottom: 12, gap: 16 },
  flex: { flex: 1 },
  headerIcon: { width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  errorCard: { backgroundColor: colors.dangerSoft, borderRadius: 12, padding: 12 },
  errorText: { color: colors.danger, fontSize: 13, fontWeight: "600" },
  section: { gap: 8 },
  row: { flexDirection: "row", gap: 12 },
  maxField: { width: 104 },
  label: { fontSize: 12, fontWeight: "600", color: colors.textMuted, textTransform: "uppercase", letterSpacing: 0.4 },
  hint: { fontSize: 13, color: colors.textMuted, lineHeight: 18 },
  typeGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  typeTile: {
    flexGrow: 1,
    flexBasis: "47%",
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background
  },
  typeText: { flex: 1, fontSize: 13.5, fontWeight: "600", color: colors.textSecondary },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    minHeight: 40,
    justifyContent: "center",
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background
  },
  chipActive: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  chipText: { fontSize: 13, fontWeight: "600", color: colors.textSecondary },
  chipTextActive: { color: colors.primaryText },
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
  inputCenter: { textAlign: "center", fontWeight: "600" },
  inputError: { borderColor: colors.danger },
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
  primaryBtn: { flex: 1, minHeight: 48, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: colors.primary },
  primaryBtnText: { fontSize: 14, fontWeight: "600", color: "#fff" },
  btnDisabled: { opacity: 0.5 },
  pressed: { opacity: 0.88 }
});
