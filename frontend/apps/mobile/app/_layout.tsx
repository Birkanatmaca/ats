import { refreshSuspendedModules } from "@/shared/modules/suspendedModules";
import { QueryClient, QueryClientProvider, focusManager, onlineManager } from "@tanstack/react-query";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { useEffect } from "react";
import { AppState } from "react-native";
import "react-native-reanimated";
import { KeyboardProvider } from "react-native-keyboard-controller";
import { SafeAreaProvider } from "react-native-safe-area-context";
// Arka plan konum görevi, uygulama arka planda yeniden başlatıldığında da tanımlı olmalı.
import "@/features/transport/driverLocationTask";
import { AuthProvider } from "@/shared/auth/AuthContext";
import { PushNotificationsProvider } from "@/shared/push/PushNotificationsProvider";
import { colors } from "@/shared/theme/colors";
import { restoreTextSize } from "@/shared/textScale/textSize";
import { restoreThemePreference } from "@/shared/theme/themePreference";
import { isOnline, subscribeConnectivity } from "@/features/teacher/offline/netInfo";

export { ErrorBoundary } from "expo-router";

SplashScreen.preventAutoHideAsync();

// React Native'de tarayıcı olayları yok: bağlantı ve ön plana dönüş React Query'ye elle bildirilir.
// Böylece bağlantı geri gelince ya da uygulama yeniden açılınca ekranlardaki veriler kendiliğinden tazelenir.
onlineManager.setEventListener((setOnline) => subscribeConnectivity((snapshot) => setOnline(isOnline(snapshot))));
focusManager.setEventListener((setFocused) => {
  const subscription = AppState.addEventListener("change", (state) => setFocused(state === "active"));
  return () => subscription.remove();
});

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, staleTime: 30_000 }
  }
});

export default function RootLayout() {
  useEffect(() => {
    void restoreThemePreference();
    void refreshSuspendedModules();
    // Kayıtlı yazı boyutu uygulanmadan açılış ekranı kalkmaz; yazılar sonradan zıplamaz.
    void restoreTextSize().finally(() => void SplashScreen.hideAsync());
  }, []);

  return (
    <SafeAreaProvider>
      {/* Klavye açılınca odaklı alanın görünür kalması için (iOS + Android). */}
      <KeyboardProvider>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <PushNotificationsProvider>
            <Stack
              screenOptions={{
                headerStyle: { backgroundColor: colors.primary },
                headerTintColor: "#fff",
                contentStyle: { backgroundColor: colors.background }
              }}
            >
              <Stack.Screen name="index" options={{ headerShown: false }} />
              <Stack.Screen name="(auth)" options={{ headerShown: false }} />
              <Stack.Screen name="(app)" options={{ headerShown: false }} />
            </Stack>
          </PushNotificationsProvider>
        </AuthProvider>
      </QueryClientProvider>
      </KeyboardProvider>
    </SafeAreaProvider>
  );
}
