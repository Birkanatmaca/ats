import { useQuery } from "@tanstack/react-query";
import { Check, ChevronLeft, Search, X } from "lucide-react-native";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { api } from "@/shared/api/client";
import type { TeacherSchoolStudent } from "@/shared/api/types";
import { accentFor, colors } from "@/shared/theme/colors";
import { BottomSheet } from "@/shared/ui/BottomSheet";
import { observationCategories } from "@/shared/utils/labels";

type Props = {
  visible: boolean;
  saving: boolean;
  onClose: () => void;
  onSubmit: (payload: { studentId: string; category: string; note: string }) => Promise<void>;
};

function initials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toLocaleUpperCase("tr-TR") ?? "")
    .join("");
}

/** Yazmayı bıraktıktan kısa süre sonra değeri günceller; her tuşta sunucuya gidilmez. */
function useDebounced(value: string, ms = 250) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return debounced;
}

/**
 * Yeni gözlem: iki adım.
 * 1) Okuldaki tüm öğrenciler arasında ad ya da numarayla arayıp öğrenciyi seç.
 * 2) Kategoriyi seç, gözlemi yaz, kaydet.
 */
export function TeacherObservationCreateSheet({ visible, saving, onClose, onSubmit }: Props) {
  const [student, setStudent] = useState<TeacherSchoolStudent | null>(null);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<string>("participation");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const query = useDebounced(search.trim());

  useEffect(() => {
    if (!visible) return;
    setStudent(null);
    setSearch("");
    setCategory("participation");
    setNote("");
    setError(null);
  }, [visible]);

  const resultsQ = useQuery({
    queryKey: ["teacher.schoolStudents", query],
    queryFn: () => api.teacherSchoolStudents(query),
    enabled: visible && !student,
    staleTime: 60_000
  });
  const results = resultsQ.data ?? [];
  const canSubmit = Boolean(student && note.trim().length >= 3);

  async function submit() {
    if (!student) return;
    if (note.trim().length < 3) {
      setError("En az 3 karakterlik bir gözlem yazın.");
      return;
    }
    setError(null);
    try {
      await onSubmit({ studentId: student.id, category, note: note.trim() });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gözlem kaydedilemedi.");
    }
  }

  return (
    <BottomSheet
      avoidKeyboard
      footer={
        student ? (
          <Pressable
            accessibilityRole="button"
            disabled={!canSubmit || saving}
            onPress={() => void submit()}
            style={({ pressed }) => [styles.save, (!canSubmit || saving) && styles.saveDisabled, pressed && styles.pressed]}
          >
            {saving ? <ActivityIndicator color="#ffffff" /> : <Text style={styles.saveText}>Gözlemi kaydet</Text>}
          </Pressable>
        ) : undefined
      }
      subtitle={student ? "Kategoriyi seçin ve gözleminizi yazın" : "Okuldaki tüm öğrenciler arasında arayın"}
      title={student ? "Gözlemi yaz" : "Öğrenci seç"}
      visible={visible}
      onClose={onClose}
    >
      {student ? (
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <View style={styles.selected}>
            <View style={[styles.avatar, { backgroundColor: accentFor(student.fullName).bg }]}>
              <Text style={[styles.avatarText, { color: accentFor(student.fullName).fg }]}>{initials(student.fullName)}</Text>
            </View>
            <View style={styles.rowCopy}>
              <Text numberOfLines={1} style={styles.name}>
                {student.fullName}
              </Text>
              <Text numberOfLines={1} style={styles.meta}>
                {[student.className, student.schoolNumber ? `No ${student.schoolNumber}` : ""].filter(Boolean).join(" · ")}
              </Text>
            </View>
            <Pressable
              accessibilityLabel="Başka öğrenci seç"
              accessibilityRole="button"
              hitSlop={8}
              onPress={() => setStudent(null)}
              style={({ pressed }) => [styles.change, pressed && styles.pressed]}
            >
              <ChevronLeft color={colors.primaryText} size={15} strokeWidth={2.4} />
              <Text style={styles.changeText}>Değiştir</Text>
            </Pressable>
          </View>

          <Text style={styles.label}>Kategori</Text>
          <View style={styles.chips}>
            {observationCategories.map((item) => {
              const active = item.value === category;
              const tone = accentFor(item.value);
              return (
                <Pressable
                  key={item.value}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: active }}
                  onPress={() => setCategory(item.value)}
                  style={[styles.chip, active && { backgroundColor: tone.bg, borderColor: tone.fg }]}
                >
                  {active ? <Check color={tone.fg} size={13} strokeWidth={3} /> : null}
                  <Text style={[styles.chipText, active && { color: tone.fg, fontWeight: "600" }]}>{item.label}</Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={styles.label}>Gözlem</Text>
          <TextInput
            multiline
            maxLength={1200}
            onChangeText={setNote}
            placeholder="Ne gözlemlediniz? Kısa ve olay odaklı yazın."
            placeholderTextColor={colors.textMuted}
            style={styles.note}
            textAlignVertical="top"
            value={note}
          />
          <Text style={styles.counter}>{note.length}/1200</Text>
          {error ? <Text style={styles.error}>{error}</Text> : null}
        </ScrollView>
      ) : (
        <View style={styles.body}>
          <View style={styles.search}>
            <Search color={colors.textMuted} size={18} strokeWidth={2.2} />
            <TextInput
              autoCapitalize="words"
              autoCorrect={false}
              onChangeText={setSearch}
              placeholder="Ad, soyad ya da okul numarası"
              placeholderTextColor={colors.textMuted}
              style={styles.searchInput}
              value={search}
            />
            {search ? (
              <Pressable accessibilityLabel="Aramayı temizle" hitSlop={8} onPress={() => setSearch("")}>
                <X color={colors.textMuted} size={17} strokeWidth={2.2} />
              </Pressable>
            ) : null}
          </View>

          <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} style={styles.results}>
            {resultsQ.isLoading ? (
              <ActivityIndicator color={colors.primary} style={styles.loading} />
            ) : resultsQ.isError ? (
              <Text style={styles.empty}>Öğrenciler yüklenemedi. Yeniden deneyin.</Text>
            ) : results.length === 0 ? (
              <Text style={styles.empty}>
                {query ? `"${query}" ile eşleşen öğrenci bulunamadı.` : "Okulda kayıtlı öğrenci bulunamadı."}
              </Text>
            ) : (
              results.map((item, index) => (
                <Pressable
                  key={item.id}
                  accessibilityLabel={`${item.fullName}, ${item.className}`}
                  accessibilityRole="button"
                  onPress={() => setStudent(item)}
                  style={({ pressed }) => [styles.row, index > 0 && styles.rowDivider, pressed && styles.pressed]}
                >
                  <View style={[styles.avatar, { backgroundColor: accentFor(item.fullName).bg }]}>
                    <Text style={[styles.avatarText, { color: accentFor(item.fullName).fg }]}>{initials(item.fullName)}</Text>
                  </View>
                  <View style={styles.rowCopy}>
                    <Text numberOfLines={1} style={styles.name}>
                      {item.fullName}
                    </Text>
                    <Text numberOfLines={1} style={styles.meta}>
                      {[item.className, item.schoolNumber ? `No ${item.schoolNumber}` : ""].filter(Boolean).join(" · ")}
                    </Text>
                  </View>
                </Pressable>
              ))
            )}
            {results.length >= 30 ? <Text style={styles.hint}>İlk 30 sonuç gösteriliyor; aramayı daraltın.</Text> : null}
          </ScrollView>
        </View>
      )}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: 20, paddingBottom: 12, gap: 12 },
  search: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 50,
    paddingHorizontal: 14,
    borderRadius: 16,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border
  },
  searchInput: { flex: 1, fontSize: 15, color: colors.text, paddingVertical: 10 },
  results: { maxHeight: 360 },
  loading: { paddingVertical: 28 },
  empty: { fontSize: 14, color: colors.textMuted, textAlign: "center", paddingVertical: 28, lineHeight: 20 },
  hint: { fontSize: 12, color: colors.textMuted, textAlign: "center", paddingVertical: 12 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 60, paddingVertical: 8 },
  rowDivider: { borderTopWidth: 1, borderTopColor: colors.border },
  avatar: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center" },
  avatarText: { fontSize: 14, fontWeight: "700" },
  rowCopy: { flex: 1, minWidth: 0, gap: 1 },
  name: { fontSize: 15.5, fontWeight: "600", color: colors.text },
  meta: { fontSize: 12.5, color: colors.textMuted },
  selected: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 12,
    borderRadius: 18,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border
  },
  change: { flexDirection: "row", alignItems: "center", gap: 2, minHeight: 36, paddingHorizontal: 6 },
  changeText: { fontSize: 13, fontWeight: "600", color: colors.primaryText },
  label: { fontSize: 13, fontWeight: "600", color: colors.textSecondary, marginTop: 4 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    minHeight: 38,
    paddingHorizontal: 13,
    borderRadius: 999,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border
  },
  chipText: { fontSize: 13, fontWeight: "500", color: colors.textSecondary },
  note: {
    minHeight: 130,
    padding: 14,
    borderRadius: 16,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    fontSize: 15,
    lineHeight: 21,
    color: colors.text
  },
  counter: { alignSelf: "flex-end", fontSize: 11.5, color: colors.textMuted, marginTop: -6 },
  error: { fontSize: 13, color: colors.danger, fontWeight: "500" },
  save: { minHeight: 52, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: colors.primary },
  saveDisabled: { opacity: 0.45 },
  saveText: { fontSize: 15.5, fontWeight: "600", color: "#ffffff" },
  pressed: { opacity: 0.6 }
});
