import { Stack } from "expo-router";
import { RoleShellFrame } from "@/shared/navigation/RoleShellFrame";
import { roleStackScreenOptions, swipeDetailScreenOptions } from "@/shared/navigation/roleStackOptions";

/** Öğrenci kabuğu: ogta.ai ve destek ekranı yoktur (backend bu uçları öğrenciye kapatır). */
export default function StudentRootLayout() {
  return (
    <RoleShellFrame shell="student">
      <Stack screenOptions={roleStackScreenOptions}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="announcements" options={swipeDetailScreenOptions} />
        <Stack.Screen name="notifications" options={swipeDetailScreenOptions} />
        <Stack.Screen name="notification-settings" options={swipeDetailScreenOptions} />
        <Stack.Screen name="profile" options={swipeDetailScreenOptions} />
      </Stack>
    </RoleShellFrame>
  );
}
