import { Stack } from "expo-router";
import { RoleShellFrame } from "@/shared/navigation/RoleShellFrame";
import { roleStackScreenOptions, swipeDetailScreenOptions } from "@/shared/navigation/roleStackOptions";

/** Personel kabuğu: görevler, duyurular, bildirimler ve müdürün açtığı yönetim sayfaları. */
export default function StaffRootLayout() {
  return (
    <RoleShellFrame shell="staff">
      <Stack screenOptions={roleStackScreenOptions}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="manage/students" options={swipeDetailScreenOptions} />
        <Stack.Screen name="manage/guardians" options={swipeDetailScreenOptions} />
        <Stack.Screen name="manage/billing" options={swipeDetailScreenOptions} />
        <Stack.Screen name="manage/schedule" options={swipeDetailScreenOptions} />
        <Stack.Screen name="manage/life" options={swipeDetailScreenOptions} />
        <Stack.Screen name="manage/announcements" options={swipeDetailScreenOptions} />
        <Stack.Screen name="notification-settings" options={swipeDetailScreenOptions} />
        <Stack.Screen name="support" options={swipeDetailScreenOptions} />
        <Stack.Screen name="profile" options={swipeDetailScreenOptions} />
      </Stack>
    </RoleShellFrame>
  );
}
