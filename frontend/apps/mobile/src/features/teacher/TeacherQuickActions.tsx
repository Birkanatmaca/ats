import { useRouter } from "expo-router";
import { Bell, BookOpen, CalendarDays, ClipboardCheck, Megaphone, NotebookPen, type LucideIcon } from "lucide-react-native";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { accents, colors, type AccentName } from "@/shared/theme/colors";

type QuickAction = {
  key: string;
  label: string;
  route:
    | "/(app)/teacher/(tabs)/attendance"
    | "/(app)/teacher/(tabs)/lessons"
    | "/(app)/teacher/(tabs)/observations"
    | "/(app)/teacher/(tabs)/homework"
    | "/(app)/teacher/(tabs)/announcements"
    | "/(app)/teacher/notifications";
  icon: LucideIcon;
  accent: AccentName;
};

const actions: QuickAction[] = [
  { key: "attendance", label: "Yoklama", route: "/(app)/teacher/(tabs)/attendance", icon: ClipboardCheck, accent: "green" },
  { key: "homework", label: "Ödevler", route: "/(app)/teacher/(tabs)/homework", icon: NotebookPen, accent: "amber" },
  { key: "observations", label: "Gözlemler", route: "/(app)/teacher/(tabs)/observations", icon: BookOpen, accent: "violet" },
  { key: "lessons", label: "Derslerim", route: "/(app)/teacher/(tabs)/lessons", icon: CalendarDays, accent: "blue" },
  { key: "announcements", label: "Duyurular", route: "/(app)/teacher/(tabs)/announcements", icon: Megaphone, accent: "orange" },
  { key: "notifications", label: "Bildirimler", route: "/(app)/teacher/notifications", icon: Bell, accent: "pink" }
];

/** Sık kullanılan sayfalar: üçlü ızgarada, ikonu üstte adı altta sade kutular. */
export function TeacherQuickActions() {
  const router = useRouter();

  return (
    <View style={styles.card}>
      <Text style={styles.title}>Hızlı işlemler</Text>
      <View style={styles.grid}>
        {actions.map(({ key, label, route, icon: Icon, accent }) => (
          <Pressable
            key={key}
            accessibilityLabel={label}
            accessibilityRole="button"
            onPress={() => router.push(route)}
            style={({ pressed }) => [styles.tile, pressed && styles.tilePressed]}
          >
            <View style={[styles.iconWrap, { backgroundColor: accents[accent].bg }]}>
              <Icon color={accents[accent].fg} size={22} strokeWidth={2} />
            </View>
            <Text numberOfLines={1} style={styles.tileLabel}>
              {label}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 18,
    gap: 14
  },
  title: { fontSize: 17, fontWeight: "600", color: colors.text, letterSpacing: -0.2 },
  grid: { flexDirection: "row", flexWrap: "wrap", rowGap: 14 },
  tile: { width: "33.333%", alignItems: "center", gap: 8, paddingVertical: 4 },
  tilePressed: { opacity: 0.6 },
  iconWrap: {
    width: 54,
    height: 54,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.primarySoft
  },
  tileLabel: { fontSize: 12.5, fontWeight: "500", color: colors.textSecondary }
});
