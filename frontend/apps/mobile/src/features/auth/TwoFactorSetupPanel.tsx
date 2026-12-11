import * as Linking from "expo-linking";
import qrcode from "qrcode-generator";
import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Image, Pressable, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import { ApiError, api } from "@/shared/api/client";
import type { AuthSession, TwoFactorSetup } from "@/shared/api/types";
import { storeAuthSession } from "@/shared/auth/session";
import { colors } from "@/shared/theme/colors";
import { themed } from "@/shared/theme/dynamic";

/** otpauth adresini QR koda çevirir (veri adresi; harici servis kullanılmaz). */
function qrDataUrl(text: string) {
  const qr = qrcode(0, "M");
  qr.addData(text);
  qr.make();
  return qr.createDataURL(5, 10);
}

export function RecoveryCodeList({ codes }: { codes: string[] }) {
  return (
    <View style={styles.codes}>
      {codes.map((code) => (
        <Text key={code} selectable style={styles.code}>
          {code}
        </Text>
      ))}
    </View>
  );
}

/**
 * İki adımlı doğrulama kurulumu: anahtarı doğrulama uygulamasına ekle → ilk kodla onayla → yedek kodlar.
 * Onaydan sonra sunucu eski oturumu kapatıp yenisini verir; yenisi hemen saklanır, uygulamaya ise
 * kullanıcı yedek kodları kaydettiğini onaylayınca (onDone) bildirilir. Aksi halde ekran değişir ve
 * kodlar bir daha gösterilemeden kaybolur.
 */
export function TwoFactorSetupPanel({
  onDone,
  doneLabel = "Devam et"
}: {
  onDone: (session: AuthSession) => void;
  doneLabel?: string;
}) {
  const [setup, setSetup] = useState<TwoFactorSetup | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ codes: string[]; session: AuthSession } | null>(null);
  const [saved, setSaved] = useState(false);
  const [showQr, setShowQr] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api
      .twoFactorSetup()
      .then((data) => {
        if (!cancelled) setSetup(data);
      })
      .catch((err) => {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : "Kurulum başlatılamadı.");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const qr = useMemo(() => (setup && showQr ? qrDataUrl(setup.otpauthUrl) : null), [setup, showQr]);
  const groupedSecret = useMemo(() => setup?.secret.replace(/(.{4})/g, "$1 ").trim() ?? "", [setup]);

  async function openAuthenticator() {
    if (!setup) return;
    try {
      await Linking.openURL(setup.otpauthUrl);
    } catch {
      setError("Bu cihazda bir doğrulama uygulaması bulunamadı. Önce uygulamayı kurun ya da anahtarı elle girin.");
    }
  }

  async function submit() {
    setError(null);
    if (code.replace(/\s/g, "").length !== 6) {
      setError("Uygulamadaki 6 haneli kodu girin.");
      return;
    }
    setSubmitting(true);
    try {
      const enabled = await api.twoFactorEnable({ code });
      await storeAuthSession(enabled.session);
      setResult({ codes: enabled.recoveryCodes, session: enabled.session });
    } catch (err) {
      setError(
        err instanceof ApiError && err.code === "INVALID_TWO_FACTOR_CODE"
          ? "Kod hatalı ya da süresi dolmuş. Uygulamadaki güncel kodu girin."
          : err instanceof Error
            ? err.message
            : "İki adımlı doğrulama açılamadı."
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (result) {
    return (
      <View style={styles.flow}>
        <Text accessibilityLiveRegion="polite" style={styles.success}>
          İki adımlı doğrulama açıldı.
        </Text>
        <Text style={styles.heading}>Yedek kodlarınızı saklayın</Text>
        <Text style={styles.text}>
          Telefonunuza ulaşamadığınızda bu kodlardan biriyle giriş yapabilirsiniz. Her kod bir kez kullanılır ve bu
          ekran kapandıktan sonra bir daha gösterilmez. Kodları bir yere yazın ya da ekran görüntüsünü güvenli bir
          yerde saklayın.
        </Text>
        <RecoveryCodeList codes={result.codes} />
        <View style={styles.confirmRow}>
          <Switch accessibilityLabel="Yedek kodlarımı kaydettim" onValueChange={setSaved} value={saved} />
          <Text style={styles.confirmText}>Yedek kodlarımı güvenli bir yere kaydettim.</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: !saved }}
          disabled={!saved}
          onPress={() => onDone(result.session)}
          style={({ pressed }) => [styles.primaryBtn, (pressed || !saved) && styles.dimmed]}
        >
          <Text style={styles.primaryBtnText}>{doneLabel}</Text>
        </Pressable>
      </View>
    );
  }

  if (loadError) {
    return (
      <Text accessibilityRole="alert" style={styles.error}>
        {loadError}
      </Text>
    );
  }

  if (!setup) {
    return <ActivityIndicator color={colors.accent} />;
  }

  return (
    <View style={styles.flow}>
      <Text style={styles.text}>
        1. Telefonunuza bir doğrulama uygulaması kurun (Google Authenticator, Microsoft Authenticator ya da benzeri).
      </Text>
      <Text style={styles.text}>2. OGTA hesabını uygulamaya ekleyin:</Text>

      <Pressable
        accessibilityRole="button"
        onPress={() => void openAuthenticator()}
        style={({ pressed }) => [styles.secondaryBtn, pressed && styles.dimmed]}
      >
        <Text style={styles.secondaryBtnText}>Doğrulama uygulamasında aç</Text>
      </Pressable>

      <View style={styles.secretBox}>
        <Text style={styles.label}>Ya da anahtarı elle girin</Text>
        <Text selectable style={styles.secret}>
          {groupedSecret}
        </Text>
      </View>

      {qr ? (
        <Image accessibilityLabel="Doğrulama uygulamasına okutulacak QR kod" source={{ uri: qr }} style={styles.qr} />
      ) : (
        <Pressable accessibilityRole="button" onPress={() => setShowQr(true)} style={styles.linkBtn}>
          <Text style={styles.linkText}>Başka bir telefondan okutmak için QR kodu göster</Text>
        </Pressable>
      )}

      <Text style={styles.text}>3. Uygulamanın gösterdiği 6 haneli kodu girin.</Text>
      {error ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      ) : null}
      <TextInput
        accessibilityLabel="Doğrulama kodu"
        autoComplete="one-time-code"
        keyboardType="number-pad"
        maxLength={7}
        onChangeText={(value) => setCode(value.replace(/[^\d\s]/g, ""))}
        onSubmitEditing={() => void submit()}
        placeholder="123456"
        placeholderTextColor={colors.textMuted}
        returnKeyType="done"
        style={styles.codeInput}
        textContentType="oneTimeCode"
        value={code}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: submitting, busy: submitting }}
        disabled={submitting}
        onPress={() => void submit()}
        style={({ pressed }) => [styles.primaryBtn, (pressed || submitting) && styles.dimmed]}
      >
        {submitting ? <ActivityIndicator color="#fff" size="small" /> : <Text style={styles.primaryBtnText}>Doğrula ve aç</Text>}
      </Pressable>
    </View>
  );
}

export const twoFactorStyles = StyleSheet.create({
  codeInput: {
    minHeight: 52,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    fontSize: 22,
    letterSpacing: 4,
    textAlign: "center",
    color: colors.text,
    backgroundColor: colors.background
  }
});

const styles = StyleSheet.create({
  flow: { gap: 12 },
  heading: { fontSize: 16, fontWeight: "600", color: colors.text },
  text: { fontSize: 14, lineHeight: 20, color: colors.textSecondary },
  label: { fontSize: 12, fontWeight: "600", color: colors.textMuted, textTransform: "uppercase", letterSpacing: 0.4 },
  success: { fontSize: 14, fontWeight: "600", color: colors.success },
  error: {
    fontSize: 13,
    fontWeight: "600",
    color: colors.danger,
    backgroundColor: colors.dangerSoft,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    overflow: "hidden"
  },
  secretBox: {
    gap: 6,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background
  },
  secret: { fontSize: 16, letterSpacing: 1, color: colors.text, fontVariant: ["tabular-nums"] },
  // QR kod koyu temada da beyaz zeminde kalmalı; aksi halde okunmaz.
  qr: { width: 200, height: 200, alignSelf: "center", borderRadius: 12, backgroundColor: "#ffffff" },
  codeInput: twoFactorStyles.codeInput,
  codes: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    padding: 12,
    borderRadius: 12,
    backgroundColor: themed("#f3f2fb", "#1a1930")
  },
  code: { width: "47%", textAlign: "center", fontSize: 15, letterSpacing: 0.6, color: colors.text, paddingVertical: 4 },
  confirmRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  confirmText: { flex: 1, fontSize: 14, lineHeight: 19, color: colors.text },
  primaryBtn: {
    minHeight: 50,
    borderRadius: 12,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 14
  },
  primaryBtnText: { color: "#fff", fontSize: 15, fontWeight: "600" },
  secondaryBtn: {
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 14
  },
  secondaryBtnText: { color: colors.primaryText, fontSize: 15, fontWeight: "600" },
  linkBtn: { minHeight: 44, justifyContent: "center" },
  linkText: { color: colors.primaryText, fontSize: 14, fontWeight: "500" },
  dimmed: { opacity: 0.6 }
});
