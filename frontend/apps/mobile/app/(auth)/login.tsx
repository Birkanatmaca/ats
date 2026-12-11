import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import { useRef, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  useColorScheme,
  View
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ApiError, api } from "@/shared/api/client";
import { isTwoFactorChallenge, type AuthSession } from "@/shared/api/types";
import { ResendCodeButton, useResendCooldown } from "@/features/auth/TwoFactorSetupPanel";
import { useAuth } from "@/shared/auth/AuthContext";
import { resolveMobileShell, shellHref } from "@/shared/auth/roleRoutes";
import { colors, radius } from "@/shared/theme/colors";
import { themed } from "@/shared/theme/dynamic";
import { ScreenStatusBar } from "@/shared/ui/statusBar";
import { platformShadow } from "@/shared/ui/platformShadow";

const LOGO = require("../../assets/images/ogta-logo-light.png");

/** Üst bölüm gradyanı: marka morunun tonları (koyu temada bir kademe derin). */
const HEADER_LIGHT = ["#1e40af", "#1d4ed8", "#3b82f6"] as const;
const HEADER_DARK = ["#2f3070", "#3d3e8f", "#1e40af"] as const;

export default function LoginScreen() {
  const router = useRouter();
  const { signIn } = useAuth();
  const insets = useSafeAreaInsets();
  const dark = useColorScheme() === "dark";
  const passwordRef = useRef<TextInput>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [focused, setFocused] = useState<"email" | "password" | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Şifre doğrulandı, hesapta iki adımlı doğrulama var: kod adımının ara token'ı.
  const [challengeToken, setChallengeToken] = useState<string | null>(null);
  const [code, setCode] = useState("");
  // Kod e-postayla geliyorsa gönderildiği (maskelenmiş) adres; doğrulama uygulamasında null.
  const [codeEmail, setCodeEmail] = useState<string | null>(null);
  const [codeNotice, setCodeNotice] = useState<string | null>(null);
  const [resending, setResending] = useState(false);
  const [cooldown, startCooldown] = useResendCooldown();

  /**
   * Klavyedeki "Git" ile gönderimde son yazılan karakterler state'e henüz geçmemiş olabilir
   * (yavaş telefonda ekranda tam şifre görünürken eksik şifre gidiyordu); alanın kendi metni kullanılır.
   */
  async function submit(passwordFromField?: string) {
    setLoading(true);
    setError(null);
    try {
      const result = await api.login({ email: email.trim(), password: passwordFromField ?? password });
      if (isTwoFactorChallenge(result)) {
        setPassword("");
        setCode("");
        setChallengeToken(result.challengeToken);
        setCodeNotice(null);
        if (result.twoFactorMethod === "email") {
          setCodeEmail(result.twoFactorEmail ?? "");
          startCooldown();
        } else {
          setCodeEmail(null);
        }
        return;
      }
      await enter(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Giriş yapılamadı.");
    } finally {
      setLoading(false);
    }
  }

  async function enter(session: AuthSession) {
    await signIn(session);
    if (session.principal.mustChangePassword) {
      router.replace("/(auth)/first-login");
      return;
    }
    if (session.principal.mustSetupTwoFactor) {
      router.replace("/(auth)/two-factor-setup");
      return;
    }
    router.replace(shellHref(resolveMobileShell(session.principal.role)));
  }

  /** E-posta kodunu yeniden ister; sunucu iki gönderim arasında bir dakika bekletir. */
  async function resendCode() {
    if (!challengeToken) return;
    setResending(true);
    setError(null);
    setCodeNotice(null);
    try {
      await api.twoFactorResend(challengeToken);
      setCodeNotice("Yeni kod gönderildi. Önceki kod artık geçersiz.");
      startCooldown();
    } catch (err) {
      if (err instanceof ApiError && err.code === "TWO_FACTOR_CHALLENGE_EXPIRED") {
        setChallengeToken(null);
        setError("Doğrulama süresi doldu. Lütfen yeniden giriş yapın.");
      } else {
        if (err instanceof ApiError && err.code === "TWO_FACTOR_CODE_RECENTLY_SENT") startCooldown();
        setError(err instanceof Error ? err.message : "Kod gönderilemedi.");
      }
    } finally {
      setResending(false);
    }
  }

  /** Girişin ikinci adımı: e-postayla gelen ya da doğrulama uygulamasındaki kod, ya da bir yedek kod. */
  async function submitCode(codeFromField?: string) {
    if (!challengeToken) return;
    const value = (codeFromField ?? code).trim();
    const length = value.replace(/[\s-]/g, "").length;
    if (length !== 6 && length !== 10) {
      setError("6 haneli kodu ya da bir yedek kodu girin.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await enter(await api.twoFactorVerify({ challengeToken, code: value }));
    } catch (err) {
      if (err instanceof ApiError && err.code === "TWO_FACTOR_CHALLENGE_EXPIRED") {
        setChallengeToken(null);
        setError("Doğrulama süresi doldu. Lütfen yeniden giriş yapın.");
      } else if (err instanceof ApiError && err.code === "INVALID_TWO_FACTOR_CODE") {
        setError(
          codeEmail !== null
            ? "Kod hatalı ya da süresi dolmuş. E-postanıza gelen son kodu girin ya da yeni kod isteyin."
            : "Kod hatalı ya da süresi dolmuş. Uygulamadaki güncel kodu girin."
        );
        setCode("");
      } else {
        setError(err instanceof Error ? err.message : "Giriş yapılamadı.");
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <View style={styles.screen}>
      <ScreenStatusBar surface="brand" />

      {/* Mor üst bölüm: ekranın üst yarısını kaplar, form kartı üzerine biner. */}
      <LinearGradient
        colors={dark ? [...HEADER_DARK] : [...HEADER_LIGHT]}
        end={{ x: 1, y: 1 }}
        start={{ x: 0, y: 0 }}
        style={styles.header}
      >
        <View style={styles.bubbleLarge} />
        <View style={styles.bubbleSmall} />
      </LinearGradient>

      <View
        style={[styles.root, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 12 }]}
      >
        {/* Odaklı alan ve altındaki "Giriş yap" butonu klavyenin üstünde kalır (yatay tablette de). */}
        <KeyboardAwareScrollView
          bottomOffset={110}
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.intro}>
            {/* Logo kendi renkleriyle, her temada beyaz bir rozetin içinde durur. */}
            <View
              style={[
                styles.logoBadge,
                platformShadow("0 10px 24px rgba(30,27,75,0.22)", {
                  shadowColor: "#1e1b4b",
                  shadowOffset: { width: 0, height: 10 },
                  shadowOpacity: 0.22,
                  shadowRadius: 20,
                  elevation: 6
                })
              ]}
            >
              <Image accessibilityLabel="OGTA" resizeMode="contain" source={LOGO} style={styles.logo} />
            </View>
            <Text accessibilityRole="header" style={styles.introTitle}>
              Hoş geldiniz
            </Text>
            <Text style={styles.introHint}>
              {challengeToken ? "Hesabınızda iki adımlı doğrulama açık." : "Okulunuzun verdiği hesapla giriş yapın."}
            </Text>
          </View>

          <View
            style={[
              styles.card,
              platformShadow("0 16px 36px rgba(30,27,75,0.14)", {
                shadowColor: "#1e1b4b",
                shadowOffset: { width: 0, height: 14 },
                shadowOpacity: 0.14,
                shadowRadius: 28,
                elevation: 8
              })
            ]}
          >
            {error ? <Text style={styles.error}>{error}</Text> : null}

            {challengeToken ? (
              <>
                <View style={styles.field}>
                  <Text style={styles.label}>Doğrulama kodu</Text>
                  <TextInput
                    accessibilityLabel="Doğrulama kodu"
                    autoCapitalize="none"
                    autoComplete="one-time-code"
                    autoCorrect={false}
                    autoFocus
                    maxLength={11}
                    onBlur={() => setFocused(null)}
                    onChangeText={setCode}
                    onFocus={() => setFocused("password")}
                    onSubmitEditing={(event) => void submitCode(event.nativeEvent.text)}
                    placeholder="123456"
                    placeholderTextColor={colors.textMuted}
                    returnKeyType="go"
                    style={[styles.input, styles.codeInput, focused === "password" && styles.inputFocused]}
                    textContentType="oneTimeCode"
                    value={code}
                  />
                </View>
                {codeNotice ? (
                  <Text accessibilityLiveRegion="polite" style={styles.codeHint}>
                    {codeNotice}
                  </Text>
                ) : null}
                <Text style={styles.codeHint}>
                  {codeEmail !== null
                    ? `${codeEmail || "E-posta"} adresine gönderdiğimiz 6 haneli kodu girin. Kod 10 dakika geçerlidir. E-postanıza ulaşamıyorsanız yedek kodlarınızdan birini yazın.`
                    : "Telefonunuzdaki doğrulama uygulamasında OGTA için görünen 6 haneli kodu girin. Telefonunuza ulaşamıyorsanız yedek kodlarınızdan birini yazın."}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  disabled={loading}
                  onPress={() => void submitCode()}
                  style={({ pressed }) => [styles.btn, pressed && styles.btnPressed, loading && styles.btnDisabled]}
                >
                  {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Doğrula ve giriş yap</Text>}
                </Pressable>
                {codeEmail !== null ? (
                  <ResendCodeButton busy={resending} cooldown={cooldown} onPress={() => void resendCode()} />
                ) : null}
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    setChallengeToken(null);
                    setError(null);
                  }}
                  style={styles.forgotLink}
                >
                  <Text style={styles.forgotText}>Farklı bir hesapla giriş yap</Text>
                </Pressable>
              </>
            ) : (
              <>
            <View style={styles.field}>
              <Text style={styles.label}>E-posta</Text>
              <TextInput
                autoCapitalize="none"
                autoComplete="email"
                keyboardType="email-address"
                onBlur={() => setFocused(null)}
                onChangeText={setEmail}
                onFocus={() => setFocused("email")}
                onSubmitEditing={() => passwordRef.current?.focus()}
                placeholder="ornek@kurum.com"
                returnKeyType="next"
                placeholderTextColor={colors.textMuted}
                style={[styles.input, focused === "email" && styles.inputFocused]}
                value={email}
              />
            </View>

            <View style={styles.field}>
              <Text style={styles.label}>Şifre</Text>
              <TextInput
                ref={passwordRef}
                autoComplete="password"
                onSubmitEditing={(event) => void submit(event.nativeEvent.text)}
                returnKeyType="go"
                onBlur={() => setFocused(null)}
                onChangeText={setPassword}
                onFocus={() => setFocused("password")}
                placeholder="Şifrenizi girin"
                placeholderTextColor={colors.textMuted}
                secureTextEntry
                style={[styles.input, focused === "password" && styles.inputFocused]}
                value={password}
              />
            </View>

            <Pressable
              accessibilityRole="button"
              disabled={loading}
              onPress={() => void submit()}
              style={({ pressed }) => [styles.btn, pressed && styles.btnPressed, loading && styles.btnDisabled]}
            >
              {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Giriş yap</Text>}
            </Pressable>

            <Pressable accessibilityRole="button" onPress={() => router.push("/(auth)/forgot-password")} style={styles.forgotLink}>
              <Text style={styles.forgotText}>Şifremi unuttum</Text>
            </Pressable>
              </>
            )}
          </View>
        </KeyboardAwareScrollView>
      </View>
    </View>
  );
}

/** Form kartı: koyu temada zeminle aynı mor aileden bir ton. */
const CARD = themed("#ffffff", "#232238");

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    // Alt bölüm: morun çok açık tonu (koyu temada mora çalan koyu zemin).
    backgroundColor: themed("#f3f2fb", "#17162a")
  },
  header: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: "52%",
    borderBottomLeftRadius: 40,
    borderBottomRightRadius: 40,
    overflow: "hidden"
  },
  bubbleLarge: {
    position: "absolute",
    top: -70,
    right: -60,
    width: 230,
    height: 230,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.10)"
  },
  bubbleSmall: {
    position: "absolute",
    bottom: 60,
    left: -40,
    width: 130,
    height: 130,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.07)"
  },
  root: {
    flex: 1
  },
  // Tablette form ortada, telefon genişliğinde kalır.
  scroll: {
    flexGrow: 1,
    justifyContent: "center",
    alignSelf: "center",
    width: "100%",
    maxWidth: 480,
    paddingHorizontal: 20,
    gap: 26
  },
  intro: {
    alignItems: "center",
    gap: 6
  },
  logoBadge: {
    backgroundColor: "#ffffff",
    borderRadius: 20,
    paddingHorizontal: 22,
    paddingVertical: 14,
    marginBottom: 14
  },
  logo: {
    width: 156,
    height: 48
  },
  introTitle: {
    fontSize: 26,
    fontWeight: "600",
    color: "#ffffff",
    letterSpacing: -0.4
  },
  introHint: {
    fontSize: 15,
    lineHeight: 21,
    color: "#dcdffb",
    textAlign: "center"
  },
  card: {
    width: "100%",
    maxWidth: 420,
    alignSelf: "center",
    backgroundColor: CARD,
    borderRadius: radius.xl,
    paddingHorizontal: 22,
    paddingTop: 24,
    paddingBottom: 12,
    gap: 16
  },
  field: {
    gap: 6
  },
  label: {
    fontSize: 13,
    fontWeight: "500",
    color: colors.textSecondary
  },
  input: {
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: radius.md,
    minHeight: 52,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 16,
    color: colors.text,
    backgroundColor: themed("#f8f8fd", "#1a1930")
  },
  inputFocused: {
    borderColor: colors.accent,
    backgroundColor: CARD
  },
  btn: {
    marginTop: 6,
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    minHeight: 54,
    paddingVertical: 16,
    alignItems: "center",
    justifyContent: "center"
  },
  btnPressed: { backgroundColor: colors.primaryDark },
  btnDisabled: { opacity: 0.75 },
  btnText: { color: "#fff", fontWeight: "600", fontSize: 16, letterSpacing: 0.2 },
  forgotLink: { alignSelf: "center", minHeight: 44, justifyContent: "center" },
  forgotText: { color: colors.primaryText, fontSize: 14, fontWeight: "500" },
  codeInput: { fontSize: 22, letterSpacing: 4, textAlign: "center" },
  codeHint: { fontSize: 13, lineHeight: 19, color: colors.textSecondary },
  error: {
    color: colors.danger,
    fontSize: 13,
    textAlign: "center",
    backgroundColor: colors.dangerSoft,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    overflow: "hidden"
  }
});
