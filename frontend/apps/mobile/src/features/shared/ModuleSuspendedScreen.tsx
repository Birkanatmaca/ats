import { useRouter } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@/shared/auth/AuthContext";
import { roleLabels } from "@/shared/auth/roleRoutes";
import { colors } from "@/shared/theme/colors";
import { ScreenStatusBar } from "@/shared/ui/statusBar";

/** Rehberlik ve şoför gibi, modülü askıya alınmış rollerin gördüğü ekran. */
export function ModuleSuspendedScreen() {
  const { signOut, session } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const role = session?.principal.role;
  const label = role ? (roleLabels as Record<string, string>)[role] ?? "Bu" : "Bu";

  async function logout() {
    await signOut();
    router.replace("/(auth)/login");
  }

  return (
    <View style={[styles.root, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 }]}>
      <ScreenStatusBar surface="content" />
      <Text style={styles.title}>Bu bölüm şu an askıda</Text>
      <Text style={styles.body}>
        {label} hesapları geçici olarak kullanıma kapalı. Yeniden açıldığında aynı hesabınızla giriş yapabilirsiniz;
        kayıtlarınız silinmedi. Sorularınız için okul yönetiminizle iletişime geçin.
      </Text>
      {session ? (
        <Text style={styles.meta}>
          {session.principal.name} · {session.principal.email ?? "—"}
        </Text>
      ) : null}
      <Pressable onPress={() => void logout()} style={styles.btn}>
        <Text style={styles.btnText}>Çıkış yap</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, padding: 24, gap: 16, backgroundColor: colors.background },
  title: { fontSize: 24, fontWeight: "600", color: colors.text },
  body: { fontSize: 15, lineHeight: 22, color: colors.textMuted },
  meta: { fontSize: 13, color: colors.text },
  btn: { marginTop: 8, backgroundColor: colors.primary, borderRadius: 12, paddingVertical: 14, alignItems: "center" },
  btnText: { color: "#fff", fontWeight: "600" }
});
