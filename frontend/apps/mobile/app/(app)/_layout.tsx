import { Redirect, Stack } from "expo-router";
import { ActivityIndicator, View } from "react-native";
import { useAuth } from "@/shared/auth/AuthContext";
import { resolveMobileShell } from "@/shared/auth/roleRoutes";
import { ModuleSuspendedScreen } from "@/features/shared/ModuleSuspendedScreen";
import { useSuspendedModules } from "@/shared/modules/suspendedModules";
import { colors } from "@/shared/theme/colors";
import { OfflineBanner } from "@/shared/ui/OfflineBanner";

export default function AppLayout() {
  const { session, loading } = useAuth();
  const suspended = useSuspendedModules();

  if (loading) {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.background }}>
        <ActivityIndicator size="large" color={colors.accent} />
      </View>
    );
  }

  if (!session) {
    return <Redirect href="/(auth)/login" />;
  }

  if (session.principal.mustChangePassword) {
    return <Redirect href="/(auth)/first-login" />;
  }

  if (session.principal.mustSetupTwoFactor) {
    return <Redirect href="/(auth)/two-factor-setup" />;
  }

  const shell = resolveMobileShell(session.principal.role);
  // Rehberlik ve şoför kabukları, modülleri askıdayken açılmaz.
  if ((shell === "guidance" && suspended.guidance) || (shell === "driver" && suspended.transport)) {
    return <ModuleSuspendedScreen />;
  }
  if (shell === "super_admin_blocked") {
    return <Redirect href="/(app)/super-admin-blocked" />;
  }

  return (
    <View style={{ flex: 1 }}>
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="principal" />
      <Stack.Screen name="teacher" />
      <Stack.Screen name="guardian" />
      <Stack.Screen name="student" />
      <Stack.Screen name="guidance" />
      <Stack.Screen name="driver" />
      <Stack.Screen name="staff" />
      <Stack.Screen name="super-admin-blocked" options={{ headerShown: true, title: "Web panel" }} />
    </Stack>
      <OfflineBanner />
    </View>
  );
}
