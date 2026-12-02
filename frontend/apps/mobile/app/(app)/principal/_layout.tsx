import { Stack } from "expo-router";
import { OgtaAiProvider } from "@/features/ai/OgtaAiContext";
import { RoleShellFrame } from "@/shared/navigation/RoleShellFrame";
import { roleStackScreenOptions, swipeDetailScreenOptions } from "@/shared/navigation/roleStackOptions";

export default function PrincipalRootLayout() {
  return (
    <OgtaAiProvider>
      <RoleShellFrame shell="principal">
        <Stack screenOptions={roleStackScreenOptions}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="classes/[classId]/index" options={swipeDetailScreenOptions} />
          <Stack.Screen name="classes/[classId]/[sectionId]" options={swipeDetailScreenOptions} />
          <Stack.Screen name="attendance/index" options={swipeDetailScreenOptions} />
          <Stack.Screen name="attendance/[classId]" options={swipeDetailScreenOptions} />
          <Stack.Screen name="life" options={swipeDetailScreenOptions} />
          <Stack.Screen name="services" options={swipeDetailScreenOptions} />
          <Stack.Screen name="live-trips" options={swipeDetailScreenOptions} />
          <Stack.Screen name="risks" options={swipeDetailScreenOptions} />
          <Stack.Screen name="teachers" options={swipeDetailScreenOptions} />
          <Stack.Screen name="staff" options={swipeDetailScreenOptions} />
          <Stack.Screen name="guardians" options={swipeDetailScreenOptions} />
          <Stack.Screen name="academic" options={swipeDetailScreenOptions} />
          <Stack.Screen name="grade-entry/[assessmentId]" options={swipeDetailScreenOptions} />
          <Stack.Screen name="billing" options={swipeDetailScreenOptions} />
          <Stack.Screen name="schedule" options={swipeDetailScreenOptions} />
          <Stack.Screen name="announcements" options={swipeDetailScreenOptions} />
          <Stack.Screen name="notifications" options={swipeDetailScreenOptions} />
          <Stack.Screen name="notification-settings" options={swipeDetailScreenOptions} />
          <Stack.Screen name="support" options={swipeDetailScreenOptions} />
          <Stack.Screen name="profile" options={swipeDetailScreenOptions} />
          <Stack.Screen name="guidance-cases" options={swipeDetailScreenOptions} />
          <Stack.Screen name="student-imports" options={swipeDetailScreenOptions} />
          <Stack.Screen name="student-imports/[jobId]" options={swipeDetailScreenOptions} />
        </Stack>
      </RoleShellFrame>
    </OgtaAiProvider>
  );
}
