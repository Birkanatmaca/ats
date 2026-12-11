import { useRouter } from "expo-router";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { TwoFactorSetupPanel } from "@/features/auth/TwoFactorSetupPanel";
import { useAuth } from "@/shared/auth/AuthContext";
import { resolveMobileShell, shellHref } from "@/shared/auth/roleRoutes";
import { colors } from "@/shared/theme/colors";
import { ScreenStatusBar } from "@/shared/ui/statusBar";

/**
 * Zorunlu iki adımlı doğrulama kurulumu. Rolü için 2FA zorunlu olan hesap (müdür) kurulumu bitirene
 * kadar uygulamaya geçemez; sunucu da diğer tüm uçları kapalı tutar.
 */
export default function TwoFactorSetupScreen() {
  const router = useRouter();
  const { session, signIn, signOut } = useAuth();

  return (
    <KeyboardAwareScrollView
      bottomOffset={90}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      style={styles.root}
    >
      <ScreenStatusBar surface="brand" />
      <Text accessibilityRole="header" style={styles.title}>
        İki adımlı doğrulamayı kurun
      </Text>
      <Text style={styles.subtitle}>
        {session?.principal.email ? `${session.principal.email} hesabı` : "Bu hesap"} geniş yetkilere sahip olduğu için
        girişte şifreye ek olarak telefonunuzdaki bir kod da istenir. Kurulum bir kez yapılır.
      </Text>

      <View style={styles.card}>
        <TwoFactorSetupPanel
          doneLabel="Uygulamaya geç"
          onDone={(next) => {
            void (async () => {
              await signIn(next);
              router.replace(shellHref(resolveMobileShell(next.principal.role)));
            })();
          }}
        />
      </View>

      <Pressable
        accessibilityRole="button"
        onPress={() => {
          void (async () => {
            await signOut();
            router.replace("/(auth)/login");
          })();
        }}
        style={styles.logout}
      >
        <Text style={styles.logoutText}>Çıkış yap</Text>
      </Pressable>
    </KeyboardAwareScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  content: { padding: 20, gap: 12, width: "100%", maxWidth: 520, alignSelf: "center" },
  title: { fontSize: 22, fontWeight: "600", color: colors.text },
  subtitle: { fontSize: 14, lineHeight: 20, color: colors.textMuted },
  card: {
    marginTop: 6,
    padding: 16,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface
  },
  logout: { minHeight: 48, alignItems: "center", justifyContent: "center" },
  logoutText: { color: colors.textMuted, fontSize: 14, fontWeight: "500" }
});
