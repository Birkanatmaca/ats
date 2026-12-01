import { BookOpen } from "lucide-react-native";
import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import {
  addDays,
  isoToTurkishDateInput,
  parseTurkishDateInput,
  toIsoDate,
  type TeacherClassOption
} from "@/features/homework/homeworkUtils";
import type { CreateHomeworkInput } from "@/shared/api/types";
import { colors, radius } from "@/shared/theme/colors";
import { BottomSheet } from "@/shared/ui/BottomSheet";

type Props = {
  visible: boolean;
  saving: boolean;
  classes: TeacherClassOption[];
  /** Listede seçili sınıf filtresi varsa onunla başla */
  initialClassId?: string;
  onClose: () => void;
  onSubmit: (payload: CreateHomeworkInput) => Promise<void>;
};

const DUE_PRESETS = [
  { label: "Yarın", days: 1 },
  { label: "3 gün", days: 3 },
  { label: "1 hafta", days: 7 },
  { label: "2 hafta", days: 14 }
];

export function TeacherHomeworkCreateSheet({ visible, saving, classes, initialClassId, onClose, onSubmit }: Props) {
  const [classId, setClassId] = useState("");
  const [course, setCourse] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [dueInput, setDueInput] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    const first = classes.find((item) => item.classId === initialClassId) ?? classes[0];
    setClassId(first?.classId ?? "");
    setCourse(first?.courses[0] ?? "");
    setTitle("");
    setDescription("");
    setDueInput(isoToTurkishDateInput(toIsoDate(addDays(new Date(), 7))));
    setError(null);
    // Yalnızca açılışta sıfırla; sınıf listesi arka planda yenilenirse form silinmesin.
  }, [visible]);

  const selectedClass = useMemo(() => classes.find((item) => item.classId === classId), [classes, classId]);
  const dueIso = parseTurkishDateInput(dueInput);
  const canSubmit = Boolean(classId && title.trim() && dueIso) && !saving;

  function pickClass(option: TeacherClassOption) {
    setClassId(option.classId);
    if (!option.courses.includes(course)) setCourse(option.courses[0] ?? "");
  }

  async function handleSubmit() {
    if (!classId) return setError("Sınıf seçin.");
    if (!title.trim()) return setError("Ödev başlığı girin.");
    if (!dueIso) return setError("Son teslim tarihini GG.AA.YYYY biçiminde girin.");
    setError(null);
    try {
      await onSubmit({
        classId,
        course: course.trim(),
        title: title.trim(),
        description: description.trim(),
        dueDate: dueIso
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ödev oluşturulamadı.");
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
            {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryBtnText}>Ödevi ver</Text>}
          </Pressable>
        </View>
      }
      headerAccessory={
        <View style={styles.headerIcon}>
          <BookOpen color={colors.primary} size={22} strokeWidth={2.2} />
        </View>
      }
      subtitle="Sınıftaki öğrenciler ve velileri bildirim alır"
      title="Yeni ödev"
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
          <Text style={styles.label}>Sınıf</Text>
          {classes.length === 0 ? (
            <Text style={styles.hint}>Ders programınızda sınıf bulunamadı. Ödev verebilmek için size atanmış bir ders olmalı.</Text>
          ) : (
            <View style={styles.chipRow}>
              {classes.map((option) => {
                const active = option.classId === classId;
                return (
                  <Pressable
                    key={option.classId}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => pickClass(option)}
                    style={[styles.chip, active && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>{option.className}</Text>
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>

        <View style={styles.section}>
          <Text style={styles.label}>Ders</Text>
          {selectedClass && selectedClass.courses.length > 0 ? (
            <View style={styles.chipRow}>
              {selectedClass.courses.map((name) => {
                const active = name === course;
                return (
                  <Pressable
                    key={name}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => setCourse(name)}
                    style={[styles.chip, active && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>{name}</Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}
          <TextInput
            accessibilityLabel="Ders adı"
            onChangeText={setCourse}
            placeholder="Ders adı (ör. Matematik)"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            value={course}
          />
        </View>

        <View style={styles.section}>
          <Text style={styles.label}>Başlık</Text>
          <TextInput
            accessibilityLabel="Ödev başlığı"
            maxLength={160}
            onChangeText={setTitle}
            placeholder="Ör. Kesirlerde toplama ve çıkarma"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            value={title}
          />
        </View>

        <View style={styles.section}>
          <Text style={styles.label}>Açıklama</Text>
          <TextInput
            accessibilityLabel="Ödev açıklaması"
            multiline
            onChangeText={setDescription}
            placeholder="Sayfa, alıştırma numaraları, beklentiler…"
            placeholderTextColor={colors.textMuted}
            style={[styles.input, styles.textArea]}
            value={description}
          />
        </View>

        <View style={styles.section}>
          <Text style={styles.label}>Son teslim tarihi</Text>
          <View style={styles.chipRow}>
            {DUE_PRESETS.map((preset) => {
              const iso = toIsoDate(addDays(new Date(), preset.days));
              const active = dueIso === iso;
              return (
                <Pressable
                  key={preset.label}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => setDueInput(isoToTurkishDateInput(iso))}
                  style={[styles.chip, active && styles.chipActive]}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>{preset.label}</Text>
                </Pressable>
              );
            })}
          </View>
          <TextInput
            accessibilityLabel="Son teslim tarihi, gün ay yıl"
            keyboardType="numbers-and-punctuation"
            maxLength={10}
            onChangeText={setDueInput}
            placeholder="GG.AA.YYYY"
            placeholderTextColor={colors.textMuted}
            style={[styles.input, dueInput.length > 0 && !dueIso && styles.inputError]}
            value={dueInput}
          />
          {dueInput.length > 0 && !dueIso ? <Text style={styles.hintError}>Tarihi GG.AA.YYYY biçiminde girin.</Text> : null}
        </View>
      </ScrollView>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: 20, paddingBottom: 12, gap: 16 },
  headerIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.primaryBorder
  },
  errorCard: { backgroundColor: colors.dangerSoft, borderRadius: 12, padding: 12 },
  errorText: { color: colors.danger, fontSize: 13, fontWeight: "600" },
  section: { gap: 8 },
  label: { fontSize: 12, fontWeight: "600", color: colors.textMuted, textTransform: "uppercase", letterSpacing: 0.4 },
  hint: { fontSize: 13, color: colors.textMuted, lineHeight: 18 },
  hintError: { fontSize: 12, color: colors.danger, fontWeight: "500" },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: 16,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background
  },
  chipActive: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  chipText: { fontSize: 13, fontWeight: "600", color: colors.textSecondary },
  chipTextActive: { color: colors.primaryDark },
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
