import * as Linking from "expo-linking";
import qrcode from "qrcode-generator";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Image, Pressable, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import { ApiError, api } from "@/shared/api/client";
import type { AuthSession, TwoFactorMethod, TwoFactorSetup } from "@/shared/api/types";
import { useAuth } from "@/shared/auth/AuthContext";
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

/** Sunucunun iki e-posta kodu arasında istediği en kısa süre (saniye). */
export const RESEND_COOLDOWN_SECONDS = 60;

/** Kod yeniden gönderme düğmesi için geri sayım: kalan saniye ve sayımı başlatan fonksiyon. */
export function useResendCooldown(): [number, (seconds?: number) => void] {
  const [left, setLeft] = useState(0);
  useEffect(() => {
    if (left <= 0) return;
    const timer = setTimeout(() => setLeft((value) => Math.max(0, value - 1)), 1000);
    return () => clearTimeout(timer);
  }, [left]);
  const start = useCallback((seconds: number = RESEND_COOLDOWN_SECONDS) => setLeft(seconds), []);
  return [left, start];
}

/** "Kodu yeniden gönder" düğmesi; geri sayım sürerken kalan süreyi gösterir. */
export function ResendCodeButton({
  cooldown,
  busy,
  onPress,
  label = "Kodu yeniden gönder"
}: {
  cooldown: number;
  busy: boolean;
  onPress: () => void;
  label?: string;
}) {
  const disabled = busy || cooldown > 0;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled, busy }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.secondaryBtn, (pressed || disabled) && styles.dimmed]}
    >
      {busy ? (
        <ActivityIndicator color={colors.accent} size="small" />
      ) : (
        <Text style={styles.secondaryBtnText}>{cooldown > 0 ? `${label} (${cooldown} sn)` : label}</Text>
      )}
    </Pressable>
  );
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
 * İki adımlı doğrulama kurulumu: yöntem seç (e-posta ya da doğrulama uygulaması) → ilk kodla onayla →
 * yedek kodlar. E-posta gönderimi yapılandırılmamışsa doğrudan doğrulama uygulaması kurulumu açılır.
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
  const { session } = useAuth();
  // null: sunucudan yöntemler soruluyor. "choose": yöntem seçimi. Diğerleri: seçilen yöntemin kod adımı.
  const [stage, setStage] = useState<"choose" | TwoFactorMethod | null>(null);
  const [emailAvailable, setEmailAvailable] = useState(false);
  const [choice, setChoice] = useState<TwoFactorMethod>("email");
  const [address, setAddress] = useState(session?.principal.email ?? "");
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [cooldown, startCooldown] = useResendCooldown();
  const [setup, setSetup] = useState<TwoFactorSetup | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ codes: string[]; session: AuthSession } | null>(null);
  const [saved, setSaved] = useState(false);
  const [showQr, setShowQr] = useState(false);

  const startApp = useCallback(async () => {
    setStage("totp");
    setSetup(null);
    setLoadError(null);
    setError(null);
    setNotice(null);
    setCode("");
    try {
      setSetup(await api.twoFactorSetup({ method: "totp" }));
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Kurulum başlatılamadı.");
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      let available = false;
      try {
        available = Boolean((await api.twoFactorStatus()).emailAvailable);
      } catch {
        /* durum alınamazsa doğrulama uygulaması kurulumu denenir; asıl hata orada görünür */
      }
      if (cancelled) return;
      setEmailAvailable(available);
      if (available) {
        setStage("choose");
      } else {
        void startApp();
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [startApp]);

  const qr = useMemo(() => (setup?.otpauthUrl && showQr ? qrDataUrl(setup.otpauthUrl) : null), [setup, showQr]);
  const groupedSecret = useMemo(() => setup?.secret?.replace(/(.{4})/g, "$1 ").trim() ?? "", [setup]);

  /** E-posta yöntemini başlatır: sunucu adresi kaydeder ve ilk kodu gönderir. */
  async function sendEmailCode() {
    setError(null);
    setNotice(null);
    const value = address.trim();
    if (!/^\S+@\S+\.\S+$/.test(value)) {
      setError("Geçerli bir e-posta adresi girin.");
      return;
    }
    setSending(true);
    try {
      const data = await api.twoFactorSetup({ method: "email", email: value });
      setSetup(data);
      setCode("");
      setStage("email");
      startCooldown();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Kod gönderilemedi.");
    } finally {
      setSending(false);
    }
  }

  /** Süren e-posta kurulumunda kodu aynı adrese yeniden gönderir. */
  async function resendEmailCode() {
    setError(null);
    setNotice(null);
    setSending(true);
    try {
      await api.twoFactorSendCode();
      setNotice("Yeni kod gönderildi. Önceki kod artık geçersiz.");
      startCooldown();
    } catch (err) {
      if (err instanceof ApiError && err.code === "TWO_FACTOR_CODE_RECENTLY_SENT") startCooldown();
      setError(err instanceof Error ? err.message : "Kod gönderilemedi.");
    } finally {
      setSending(false);
    }
  }

  function backToChoice() {
    setStage("choose");
    setError(null);
    setNotice(null);
    setLoadError(null);
    setCode("");
  }

  async function openAuthenticator() {
    if (!setup?.otpauthUrl) return;
    try {
      await Linking.openURL(setup.otpauthUrl);
    } catch {
      setError("Bu cihazda bir doğrulama uygulaması bulunamadı. Önce uygulamayı kurun ya da anahtarı elle girin.");
    }
  }

  async function submit() {
    setError(null);
    if (code.replace(/\s/g, "").length !== 6) {
      setError(stage === "email" ? "E-postanıza gelen 6 haneli kodu girin." : "Uygulamadaki 6 haneli kodu girin.");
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
          ? stage === "email"
            ? "Kod hatalı ya da süresi dolmuş. E-postanıza gelen son kodu girin ya da yeni kod isteyin."
            : "Kod hatalı ya da süresi dolmuş. Uygulamadaki güncel kodu girin."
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
          {stage === "email" ? "E-postanıza" : "Telefonunuza"} ulaşamadığınızda bu kodlardan biriyle giriş yapabilirsiniz. Her kod bir kez kullanılır ve bu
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

  if (stage === null) {
    return <ActivityIndicator color={colors.accent} />;
  }

  const changeMethod = emailAvailable ? (
    <Pressable accessibilityRole="button" onPress={backToChoice} style={styles.linkBtn}>
      <Text style={styles.linkText}>Yöntemi değiştir</Text>
    </Pressable>
  ) : null;

  if (stage === "choose") {
    const options: { key: TwoFactorMethod; title: string; text: string }[] = [
      { key: "email", title: "E-posta ile kod", text: "Her girişte e-posta adresinize 6 haneli bir kod göndeririz." },
      {
        key: "totp",
        title: "Doğrulama uygulaması",
        text: "Kodu telefonunuzdaki Google Authenticator, Microsoft Authenticator ya da benzeri bir uygulama üretir."
      }
    ];
    return (
      <View style={styles.flow}>
        <Text style={styles.heading}>Kodu nasıl almak istersiniz?</Text>
        <View accessibilityRole="radiogroup" style={styles.flow}>
          {options.map((option) => {
            const selected = choice === option.key;
            return (
              <Pressable
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                key={option.key}
                onPress={() => {
                  setChoice(option.key);
                  setError(null);
                }}
                style={[styles.option, selected && styles.optionSelected]}
              >
                <View style={[styles.radio, selected && styles.radioSelected]}>
                  {selected ? <View style={styles.radioDot} /> : null}
                </View>
                <View style={styles.optionBody}>
                  <Text style={styles.optionTitle}>{option.title}</Text>
                  <Text style={styles.optionText}>{option.text}</Text>
                </View>
              </Pressable>
            );
          })}
        </View>

        {error ? (
          <Text accessibilityRole="alert" style={styles.error}>
            {error}
          </Text>
        ) : null}

        {choice === "email" ? (
          <>
            <Text style={styles.label}>Kodun gönderileceği adres</Text>
            <TextInput
              accessibilityLabel="Kodun gönderileceği e-posta adresi"
              autoCapitalize="none"
              autoComplete="email"
              autoCorrect={false}
              keyboardType="email-address"
              onChangeText={setAddress}
              onSubmitEditing={() => void sendEmailCode()}
              placeholder="ornek@kurum.com"
              placeholderTextColor={colors.textMuted}
              returnKeyType="send"
              style={styles.textInput}
              textContentType="emailAddress"
              value={address}
            />
            <Text style={styles.text}>Yalnızca sizin okuyabildiğiniz, her zaman ulaşabildiğiniz bir adres yazın.</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: sending, busy: sending }}
              disabled={sending}
              onPress={() => void sendEmailCode()}
              style={({ pressed }) => [styles.primaryBtn, (pressed || sending) && styles.dimmed]}
            >
              {sending ? <ActivityIndicator color="#fff" size="small" /> : <Text style={styles.primaryBtnText}>Kodu gönder</Text>}
            </Pressable>
          </>
        ) : (
          <Pressable
            accessibilityRole="button"
            onPress={() => void startApp()}
            style={({ pressed }) => [styles.primaryBtn, pressed && styles.dimmed]}
          >
            <Text style={styles.primaryBtnText}>Devam et</Text>
          </Pressable>
        )}
      </View>
    );
  }

  if (stage === "email") {
    return (
      <View style={styles.flow}>
        <Text style={styles.text}>
          {setup?.email ?? address.trim()} adresine 6 haneli bir kod gönderdik. Kod 10 dakika geçerlidir; gelen kutunuzda
          yoksa gereksiz (spam) klasörüne de bakın.
        </Text>
        {notice ? (
          <Text accessibilityLiveRegion="polite" style={styles.success}>
            {notice}
          </Text>
        ) : null}
        {error ? (
          <Text accessibilityRole="alert" style={styles.error}>
            {error}
          </Text>
        ) : null}
        <TextInput
          accessibilityLabel="Doğrulama kodu"
          autoComplete="one-time-code"
          autoFocus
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
        <ResendCodeButton busy={sending} cooldown={cooldown} onPress={() => void resendEmailCode()} />
        {changeMethod}
      </View>
    );
  }

  if (loadError) {
    return (
      <View style={styles.flow}>
        <Text accessibilityRole="alert" style={styles.error}>
          {loadError}
        </Text>
        {changeMethod}
      </View>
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
      {changeMethod}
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
  option: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.background
  },
  optionSelected: { borderColor: colors.primary },
  optionBody: { flex: 1, gap: 2 },
  optionTitle: { fontSize: 15, fontWeight: "600", color: colors.text },
  optionText: { fontSize: 13, lineHeight: 18, color: colors.textSecondary },
  radio: {
    width: 20,
    height: 20,
    marginTop: 1,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center"
  },
  radioSelected: { borderColor: colors.primary },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.primary },
  textInput: {
    minHeight: 48,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    fontSize: 15,
    color: colors.text,
    backgroundColor: colors.background
  },
  linkText: { color: colors.primaryText, fontSize: 14, fontWeight: "500" },
  dimmed: { opacity: 0.6 }
});
