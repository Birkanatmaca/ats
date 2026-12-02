import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SUPPORT_TYPES, supportTypeMeta } from "@/features/shared/supportMeta";
import { accents, colors, radius } from "@/shared/theme/colors";
import { BottomSheet } from "@/shared/ui/BottomSheet";

type Props = {
  visible: boolean;
  saving: boolean;
  /** Açılışta seçili gelecek talep türü. */
  initialType?: string;
  onClose: () => void;
  onSubmit: (payload: { type: string; subject: string; message: string }) => Promise<void>;
};

// Backend sınırları bayt cinsindendir (konu 180, mesaj 2500); Türkçe harfler iki bayt tutabildiği için pay bırakılır.
const SUBJECT_MAX = 90;
const MESSAGE_MAX = 1200;

/** Yeni destek talebi: tür, konu ve mesaj. */
export function SupportCreateSheet({ visible, saving, initialType, onClose, onSubmit }: Props) {
  const [type, setType] = useState("support");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setType(initialType ?? "support");
    setSubject("");
    setMessage("");
    setError(null);
    // Yalnızca açılışta sıfırla.
  }, [visible]);

  const meta = supportTypeMeta(type);
  const canSubmit = Boolean(subject.trim() && message.trim()) && !saving;

  async function handleSubmit() {
    if (!subject.trim()) return setError("Talebinize kısa bir konu yazın.");
    if (!message.trim()) return setError("Mesaj alanı boş bırakılamaz.");
    setError(null);
    try {
      await onSubmit({ type, subject: subject.trim(), message: message.trim() });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Talep gönderilemedi. Yeniden deneyin.");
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
            {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryBtnText}>Talebi gönder</Text>}
          </Pressable>
        </View>
      }
      headerAccessory={
        <View style={[styles.headerIcon, { backgroundColor: accents[meta.accent].bg }]}>
          <meta.icon color={accents[meta.accent].fg} size={22} strokeWidth={2.1} />
        </View>
      }
      subtitle="OGTA destek ekibine iletilir"
      title="Yeni destek talebi"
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
            {SUPPORT_TYPES.map((item) => {
              const active = item.value === type;
              const tone = accents[item.accent];
              return (
                <Pressable
                  key={item.value}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => setType(item.value)}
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
        </View>

        <View style={styles.section}>
          <Text style={styles.label}>Konu</Text>
          <TextInput
            accessibilityLabel="Konu"
            maxLength={SUBJECT_MAX}
            onChangeText={setSubject}
            placeholder={meta.subjectPlaceholder}
            placeholderTextColor={colors.textMuted}
            returnKeyType="next"
            style={styles.input}
            value={subject}
          />
        </View>

        <View style={styles.section}>
          <View style={styles.labelRow}>
            <Text style={styles.label}>Mesaj</Text>
            <Text style={styles.counter}>
              {message.length}/{MESSAGE_MAX}
            </Text>
          </View>
          <TextInput
            accessibilityLabel="Mesaj"
            maxLength={MESSAGE_MAX}
            multiline
            onChangeText={setMessage}
            placeholder={meta.messagePlaceholder}
            placeholderTextColor={colors.textMuted}
            style={[styles.input, styles.textArea]}
            textAlignVertical="top"
            value={message}
          />
        </View>

        <Text style={styles.note}>
          Talebinizin durumu değiştiğinde bildirim alırsınız. Acil durumlarda okulunuzla doğrudan iletişime geçin.
        </Text>
      </ScrollView>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: 20, paddingBottom: 12, gap: 16 },
  headerIcon: { width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  errorCard: { backgroundColor: colors.dangerSoft, borderRadius: 12, padding: 12 },
  errorText: { color: colors.danger, fontSize: 13, fontWeight: "600" },
  section: { gap: 8 },
  labelRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  label: { fontSize: 12, fontWeight: "600", color: colors.textMuted, textTransform: "uppercase", letterSpacing: 0.4 },
  counter: { fontSize: 12, color: colors.textMuted },
  note: { fontSize: 12.5, lineHeight: 18, color: colors.textMuted },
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
  textArea: { minHeight: 132, lineHeight: 21 },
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
    flex: 1.4,
    minHeight: 48,
    borderRadius: radius.md - 2,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.primary
  },
  primaryBtnText: { fontSize: 14, fontWeight: "600", color: "#fff" },
  btnDisabled: { opacity: 0.5 },
  pressed: { opacity: 0.88 }
});
