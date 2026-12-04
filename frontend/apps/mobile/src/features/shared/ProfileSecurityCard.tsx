import { useRouter } from "expo-router";
import { KeyRound, MonitorSmartphone } from "lucide-react-native";
import { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { ApiError, api } from "@/shared/api/client";
import { useAuth } from "@/shared/auth/AuthContext";
import { clearOfflineQueueForSession, countPendingOfflineDrafts } from "@/features/teacher/offline/storage";
import { colors } from "@/shared/theme/colors";
import { themed } from "@/shared/theme/dynamic";
import { Alert } from "@/shared/ui/alert";

const MIN_PASSWORD_LENGTH = 8;
const LOGOUT_ALL_MESSAGE =
  "Bu hesabın açık olduğu tüm telefon, tablet ve tarayıcılardaki oturumlar kapatılacak. Devam edilsin mi?";

/** Profil ekranının güvenlik bölümü: şifre değiştirme ve tüm cihazlardan çıkış. */
export function ProfileSecurityCard() {
  const router = useRouter();
  const { session, signIn, signOutAll } = useAuth();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [repeatPassword, setRepeatPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [currentPasswordError, setCurrentPasswordError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [loggingOutAll, setLoggingOutAll] = useState(false);

  async function submitPassword() {
    setError(null);
    setCurrentPasswordError(null);
    setSuccess(null);
    if (!currentPassword) {
      setCurrentPasswordError("Mevcut şifrenizi girin.");
      return;
    }
    if (newPassword.length < MIN_PASSWORD_LENGTH) {
      setError(`Yeni şifre en az ${MIN_PASSWORD_LENGTH} karakter olmalı.`);
      return;
    }
    if (newPassword !== repeatPassword) {
      setError("Yeni şifreler eşleşmiyor.");
      return;
    }
    setSaving(true);
    try {
      // İlk giriş ekranıyla aynı yol: dönen yeni oturum signIn ile saklanır.
      const nextSession = await api.changePassword({ newPassword, currentPassword });
      await signIn(nextSession);
      setCurrentPassword("");
      setNewPassword("");
      setRepeatPassword("");
      setSuccess("Şifreniz değiştirildi.");
    } catch (err) {
      if (
        err instanceof ApiError &&
        (err.code === "INVALID_CURRENT_PASSWORD" || err.code === "CURRENT_PASSWORD_REQUIRED")
      ) {
        setCurrentPasswordError(err.message);
      } else {
        setError(err instanceof Error ? err.message : "Şifre değiştirilemedi.");
      }
    } finally {
      setSaving(false);
    }
  }

  async function confirmLogoutAll() {
    // Normal çıkıştaki gibi: bu cihazda bekleyen yoklama varsa kullanıcı önceden uyarılır.
    const pending = await countPendingOfflineDrafts(session);
    const message =
      pending > 0
        ? `${LOGOUT_ALL_MESSAGE}\n\n${pending} yoklama henüz senkronize edilmedi; bu cihazdaki bekleyen kayıtlar silinir.`
        : LOGOUT_ALL_MESSAGE;
    Alert.alert("Tüm cihazlardan çıkış", message, [
      { text: "Vazgeç", style: "cancel" },
      {
        text: "Tümünden çıkış yap",
        style: "destructive",
        onPress: () => {
          void (async () => {
            setLoggingOutAll(true);
            try {
              if (pending > 0) await clearOfflineQueueForSession(session);
              await signOutAll();
            } finally {
              router.replace("/(auth)/login");
            }
          })();
        }
      }
    ]);
  }

  return (
    <>
      <View style={styles.card}>
        <View style={styles.head}>
          <KeyRound color={colors.accent} size={16} strokeWidth={2.2} />
          <Text style={styles.title}>Şifre değiştir</Text>
        </View>

        {error ? (
          <Text accessibilityRole="alert" style={styles.errorText}>
            {error}
          </Text>
        ) : null}
        {success ? (
          <Text accessibilityLiveRegion="polite" style={styles.successText}>
            {success}
          </Text>
        ) : null}

        <View style={styles.field}>
          <Text style={styles.label}>Mevcut şifre</Text>
          <TextInput
            accessibilityLabel="Mevcut şifre"
            autoCapitalize="none"
            autoComplete="current-password"
            autoCorrect={false}
            onChangeText={(value) => {
              setCurrentPassword(value);
              setCurrentPasswordError(null);
            }}
            placeholderTextColor={colors.textMuted}
            secureTextEntry
            style={[styles.input, currentPasswordError ? styles.inputInvalid : null]}
            textContentType="password"
            value={currentPassword}
          />
          {currentPasswordError ? (
            <Text accessibilityRole="alert" style={styles.errorText}>
              {currentPasswordError}
            </Text>
          ) : null}
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>Yeni şifre</Text>
          <TextInput
            accessibilityHint={`En az ${MIN_PASSWORD_LENGTH} karakter`}
            accessibilityLabel="Yeni şifre"
            autoCapitalize="none"
            autoComplete="new-password"
            autoCorrect={false}
            onChangeText={setNewPassword}
            placeholder={`En az ${MIN_PASSWORD_LENGTH} karakter`}
            placeholderTextColor={colors.textMuted}
            secureTextEntry
            style={styles.input}
            textContentType="newPassword"
            value={newPassword}
          />
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>Yeni şifre (tekrar)</Text>
          <TextInput
            accessibilityLabel="Yeni şifre (tekrar)"
            autoCapitalize="none"
            autoComplete="new-password"
            autoCorrect={false}
            onChangeText={setRepeatPassword}
            onSubmitEditing={() => void submitPassword()}
            placeholderTextColor={colors.textMuted}
            returnKeyType="done"
            secureTextEntry
            style={styles.input}
            textContentType="newPassword"
            value={repeatPassword}
          />
        </View>

        <Pressable
          accessibilityLabel="Şifreyi güncelle"
          accessibilityRole="button"
          accessibilityState={{ disabled: saving, busy: saving }}
          disabled={saving}
          onPress={() => void submitPassword()}
          style={({ pressed }) => [styles.primaryBtn, (pressed || saving) && styles.btnDimmed]}
        >
          {saving ? <ActivityIndicator color="#fff" size="small" /> : <Text style={styles.primaryBtnText}>Şifreyi güncelle</Text>}
        </Pressable>
        <Text style={styles.hint}>Şifre değişince diğer cihazlardaki oturumlar kapanır.</Text>
      </View>

      <View style={styles.card}>
        <View style={styles.head}>
          <MonitorSmartphone color={colors.accent} size={16} strokeWidth={2.2} />
          <Text style={styles.title}>Oturumlar</Text>
        </View>
        <Text style={styles.hint}>
          Hesabınızı başka bir cihazda açık bıraktıysanız ya da cihazınızı kaybettiyseniz tüm oturumları kapatabilirsiniz.
          Bu cihazdan da çıkış yapılır.
        </Text>
        <Pressable
          accessibilityLabel="Tüm cihazlardan çıkış yap"
          accessibilityRole="button"
          accessibilityState={{ disabled: loggingOutAll, busy: loggingOutAll }}
          disabled={loggingOutAll}
          onPress={() => void confirmLogoutAll()}
          style={({ pressed }) => [styles.dangerBtn, (pressed || loggingOutAll) && styles.btnDimmed]}
        >
          {loggingOutAll ? (
            <ActivityIndicator color={colors.danger} size="small" />
          ) : (
            <Text style={styles.dangerBtnText}>Tüm cihazlardan çıkış yap</Text>
          )}
        </Pressable>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
    gap: 12,
    marginBottom: 12
  },
  head: { flexDirection: "row", alignItems: "center", gap: 8 },
  title: { fontSize: 15, fontWeight: "600", color: colors.text },
  field: { gap: 6 },
  label: { fontSize: 12, fontWeight: "600", color: colors.textMuted, textTransform: "uppercase", letterSpacing: 0.4 },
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
  inputInvalid: { borderColor: colors.danger },
  hint: { fontSize: 12, lineHeight: 17, color: colors.textMuted },
  errorText: { fontSize: 13, color: colors.danger, fontWeight: "600" },
  successText: { fontSize: 13, color: colors.success, fontWeight: "600" },
  primaryBtn: {
    minHeight: 46,
    borderRadius: 12,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 14
  },
  primaryBtnText: { color: "#fff", fontSize: 14, fontWeight: "600" },
  dangerBtn: {
    minHeight: 46,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: themed("#fecaca", "rgba(239, 68, 68, 0.4)"),
    backgroundColor: colors.dangerSoft,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 14
  },
  dangerBtnText: { color: colors.danger, fontSize: 14, fontWeight: "600" },
  btnDimmed: { opacity: 0.75 }
});
