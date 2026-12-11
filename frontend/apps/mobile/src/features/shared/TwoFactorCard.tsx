import { ShieldCheck } from "lucide-react-native";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import {
  RecoveryCodeList,
  ResendCodeButton,
  TwoFactorSetupPanel,
  twoFactorStyles,
  useResendCooldown
} from "@/features/auth/TwoFactorSetupPanel";
import { ApiError, api } from "@/shared/api/client";
import type { TwoFactorStatus } from "@/shared/api/types";
import { useAuth } from "@/shared/auth/AuthContext";
import { colors } from "@/shared/theme/colors";

type Mode = "idle" | "setup" | "disable" | "codes";

/** Profil ekranındaki iki adımlı doğrulama bölümü: açma, kapatma ve yedek kodları yenileme. */
export function TwoFactorCard() {
  const { signIn } = useAuth();
  const [status, setStatus] = useState<TwoFactorStatus | null>(null);
  const [mode, setMode] = useState<Mode>("idle");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [newCodes, setNewCodes] = useState<string[] | null>(null);
  const [sending, setSending] = useState(false);
  const [codeSent, setCodeSent] = useState(false);
  const [cooldown, startCooldown] = useResendCooldown();

  const load = useCallback(async () => {
    try {
      setStatus(await api.twoFactorStatus());
    } catch {
      /* özellik bu kurulumda kapalıysa bölüm gösterilmez */
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function reset(next: Mode) {
    setMode(next);
    setPassword("");
    setCode("");
    setError(null);
    setNewCodes(null);
    setCodeSent(false);
  }

  /** E-posta yönteminde ayar değişikliği için kayıtlı adrese kod gönderir. */
  async function sendCode() {
    setError(null);
    setSending(true);
    try {
      await api.twoFactorSendCode();
      setCodeSent(true);
      startCooldown();
    } catch (err) {
      if (err instanceof ApiError && err.code === "TWO_FACTOR_CODE_RECENTLY_SENT") {
        setCodeSent(true);
        startCooldown();
      }
      setError(err instanceof Error ? err.message : "Kod gönderilemedi.");
    } finally {
      setSending(false);
    }
  }

  const byEmail = status?.method === "email";
  const codeSource = byEmail ? "e-postanıza gönderilen kodu" : "doğrulama uygulamasındaki kodu";

  async function submit() {
    setError(null);
    setMessage(null);
    if (!password) {
      setError("Mevcut şifrenizi girin.");
      return;
    }
    setBusy(true);
    try {
      if (mode === "disable") {
        await api.twoFactorDisable({ code, currentPassword: password });
        reset("idle");
        setMessage("İki adımlı doğrulama kapatıldı.");
      } else {
        const result = await api.twoFactorRecoveryCodes({ code, currentPassword: password });
        setNewCodes(result.recoveryCodes);
        setPassword("");
        setCode("");
      }
      await load();
    } catch (err) {
      setError(
        err instanceof ApiError && err.code === "INVALID_TWO_FACTOR_CODE"
          ? byEmail
            ? "Kod hatalı ya da süresi dolmuş. E-postanıza gelen son kodu girin ya da yeni kod isteyin."
            : "Kod hatalı ya da süresi dolmuş. Uygulamadaki güncel kodu girin."
          : err instanceof Error
            ? err.message
            : "İşlem tamamlanamadı."
      );
    } finally {
      setBusy(false);
    }
  }

  if (!status) {
    return null;
  }

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <ShieldCheck color={colors.accent} size={16} strokeWidth={2.2} />
        <Text style={styles.title}>İki adımlı doğrulama</Text>
        <Text style={[styles.badge, status.enabled ? styles.badgeOn : styles.badgeOff]}>{status.enabled ? "Açık" : "Kapalı"}</Text>
      </View>

      {message ? (
        <Text accessibilityLiveRegion="polite" style={styles.success}>
          {message}
        </Text>
      ) : null}

      {mode === "idle" ? (
        <>
          <Text style={styles.hint}>
            {status.enabled
              ? byEmail
                ? `Girişte şifrenize ek olarak e-postanıza gönderilen kod istenir. Kalan yedek kod: ${status.recoveryCodesLeft}.`
                : `Girişte şifrenize ek olarak telefonunuzdaki doğrulama uygulamasının kodu istenir. Kalan yedek kod: ${status.recoveryCodesLeft}.`
              : "Açtığınızda girişte şifrenize ek olarak e-postanıza gönderilen ya da telefonunuzdaki doğrulama uygulamasının ürettiği bir kod istenir; şifreniz ele geçse bile hesabınıza girilemez."}
            {status.enabled && status.required ? " Bu hesap türünde zorunludur, kapatılamaz." : ""}
          </Text>
          {status.enabled ? (
            <>
              <Text style={styles.method}>
                Yöntem: {byEmail ? `E-posta${status.email ? `: ${status.email}` : ""}` : "Doğrulama uygulaması"}
              </Text>
              <Pressable accessibilityRole="button" onPress={() => reset("codes")} style={({ pressed }) => [styles.outlineBtn, pressed && styles.dimmed]}>
                <Text style={styles.outlineBtnText}>Yedek kodları yenile</Text>
              </Pressable>
              {!status.required ? (
                <Pressable accessibilityRole="button" onPress={() => reset("disable")} style={({ pressed }) => [styles.outlineBtn, pressed && styles.dimmed]}>
                  <Text style={styles.outlineBtnText}>İki adımlı doğrulamayı kapat</Text>
                </Pressable>
              ) : null}
            </>
          ) : (
            <Pressable accessibilityRole="button" onPress={() => reset("setup")} style={({ pressed }) => [styles.primaryBtn, pressed && styles.dimmed]}>
              <Text style={styles.primaryBtnText}>İki adımlı doğrulamayı aç</Text>
            </Pressable>
          )}
        </>
      ) : null}

      {mode === "setup" ? (
        <>
          <TwoFactorSetupPanel
            doneLabel="Tamam"
            onDone={(next) => {
              void (async () => {
                await signIn(next);
                reset("idle");
                setMessage("İki adımlı doğrulama açıldı.");
                await load();
              })();
            }}
          />
          <Pressable accessibilityRole="button" onPress={() => reset("idle")} style={styles.linkBtn}>
            <Text style={styles.linkText}>Vazgeç</Text>
          </Pressable>
        </>
      ) : null}

      {mode === "codes" && newCodes ? (
        <>
          <Text style={styles.hint}>
            Yeni yedek kodlarınız aşağıda. Eski kodlar artık geçersiz. Bu bölüm kapandıktan sonra kodlar bir daha
            gösterilmez.
          </Text>
          <RecoveryCodeList codes={newCodes} />
          <Pressable accessibilityRole="button" onPress={() => reset("idle")} style={({ pressed }) => [styles.primaryBtn, pressed && styles.dimmed]}>
            <Text style={styles.primaryBtnText}>Kodları kaydettim</Text>
          </Pressable>
        </>
      ) : null}

      {(mode === "disable" || mode === "codes") && !newCodes ? (
        <>
          <Text style={styles.hint}>
            {mode === "disable"
              ? `Kapatmak için mevcut şifrenizi ve ${codeSource} (ya da bir yedek kodu) girin.`
              : `Yeni yedek kodlar üretmek için mevcut şifrenizi ve ${codeSource} girin. Eski kodlar geçersiz olur.`}
          </Text>
          {byEmail ? (
            <>
              <ResendCodeButton
                busy={sending}
                cooldown={cooldown}
                label={codeSent ? "Kodu yeniden gönder" : "Kod gönder"}
                onPress={() => void sendCode()}
              />
              {codeSent ? (
                <Text accessibilityLiveRegion="polite" style={styles.hint}>
                  {status.email ? `${status.email} adresine` : "E-postanıza"} kod gönderildi. Kod 10 dakika geçerlidir.
                </Text>
              ) : null}
            </>
          ) : null}
          {error ? (
            <Text accessibilityRole="alert" style={styles.error}>
              {error}
            </Text>
          ) : null}
          <TextInput
            accessibilityLabel="Mevcut şifre"
            autoCapitalize="none"
            autoComplete="current-password"
            autoCorrect={false}
            onChangeText={setPassword}
            placeholder="Mevcut şifre"
            placeholderTextColor={colors.textMuted}
            secureTextEntry
            style={styles.input}
            value={password}
          />
          <TextInput
            accessibilityLabel="Doğrulama kodu"
            autoCapitalize="none"
            autoComplete="one-time-code"
            autoCorrect={false}
            keyboardType={mode === "disable" ? "default" : "number-pad"}
            maxLength={11}
            onChangeText={setCode}
            placeholder="123456"
            placeholderTextColor={colors.textMuted}
            style={twoFactorStyles.codeInput}
            value={code}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: busy, busy }}
            disabled={busy}
            onPress={() => void submit()}
            style={({ pressed }) => [styles.primaryBtn, (pressed || busy) && styles.dimmed]}
          >
            {busy ? (
              <ActivityIndicator color="#fff" size="small" />
            ) : (
              <Text style={styles.primaryBtnText}>{mode === "disable" ? "Kapat" : "Yeni kodları üret"}</Text>
            )}
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => reset("idle")} style={styles.linkBtn}>
            <Text style={styles.linkText}>Vazgeç</Text>
          </Pressable>
        </>
      ) : null}
    </View>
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
  title: { flex: 1, fontSize: 15, fontWeight: "600", color: colors.text },
  badge: { fontSize: 12, fontWeight: "600", paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999, overflow: "hidden" },
  badgeOn: { color: colors.success, backgroundColor: colors.successSoft },
  badgeOff: { color: colors.textMuted, backgroundColor: colors.background },
  hint: { fontSize: 12, lineHeight: 17, color: colors.textMuted },
  method: { fontSize: 13, fontWeight: "600", color: colors.text },
  success: { fontSize: 13, fontWeight: "600", color: colors.success },
  error: { fontSize: 13, fontWeight: "600", color: colors.danger },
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
  primaryBtn: {
    minHeight: 46,
    borderRadius: 12,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 14
  },
  primaryBtnText: { color: "#fff", fontSize: 14, fontWeight: "600" },
  outlineBtn: {
    minHeight: 46,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 14
  },
  outlineBtnText: { color: colors.text, fontSize: 14, fontWeight: "600" },
  linkBtn: { minHeight: 40, alignItems: "center", justifyContent: "center" },
  linkText: { color: colors.primaryText, fontSize: 14, fontWeight: "500" },
  dimmed: { opacity: 0.6 }
});
