import { Stack } from "expo-router";
import { OgtaAiProvider } from "@/features/ai/OgtaAiContext";
import { OfflineAttendanceProvider } from "@/features/teacher/offline/OfflineAttendanceContext";
import { RoleShellFrame } from "@/shared/navigation/RoleShellFrame";
import { roleStackScreenOptions, swipeDetailScreenOptions } from "@/shared/navigation/roleStackOptions";

export default function TeacherRootLayout() {
  return (
    <OgtaAiProvider>
      <OfflineAttendanceProvider>
        <RoleShellFrame shell="teacher">
          <Stack screenOptions={roleStackScreenOptions}>
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen name="announcements" options={swipeDetailScreenOptions} />
            <Stack.Screen name="grade-entry/[assessmentId]" options={swipeDetailScreenOptions} />
            <Stack.Screen name="homework/[assignmentId]" options={swipeDetailScreenOptions} />
            <Stack.Screen name="manage/students" options={swipeDetailScreenOptions} />
            <Stack.Screen name="manage/guardians" options={swipeDetailScreenOptions} />
            <Stack.Screen name="manage/billing" options={swipeDetailScreenOptions} />
            <Stack.Screen name="manage/schedule" options={swipeDetailScreenOptions} />
            <Stack.Screen name="manage/life" options={swipeDetailScreenOptions} />
            <Stack.Screen name="manage/announcements" options={swipeDetailScreenOptions} />
            <Stack.Screen name="notifications" options={swipeDetailScreenOptions} />
            <Stack.Screen name="notification-settings" options={swipeDetailScreenOptions} />
            <Stack.Screen name="support" options={swipeDetailScreenOptions} />
            <Stack.Screen name="profile" options={swipeDetailScreenOptions} />
          </Stack>
        </RoleShellFrame>
      </OfflineAttendanceProvider>
    </OgtaAiProvider>
  );
}
