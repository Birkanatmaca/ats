import { MENU_FALLBACK_ICON, MENU_ICONS, MENU_ICON_TONES } from "@/shared/navigation/menuIcons";
import { useSuspendedModules } from "@/shared/modules/suspendedModules";
import { useRouter } from "expo-router";
import {
  Award,
  Bell,
  BookOpen,
  CalendarDays,
  ChevronRight,
  ClipboardCheck,
  FileText,
  GraduationCap,
  HelpCircle,
  KeyRound,
  LayoutGrid,
  LogOut,
  Megaphone,
  ShieldAlert,
  UserRound,
  Users
} from "lucide-react-native";
import { useMemo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { LucideIcon } from "lucide-react-native";
import { useAuth } from "@/shared/auth/AuthContext";
import { resolveMobileShell } from "@/shared/auth/roleRoutes";
import {
  getMoreMenuItems,
  isTabbedRoleShell,
  moreSectionLabels,
  moreSectionOrder,
  type MoreMenuItem
} from "@/shared/navigation/roleTabs";
import { accents, colors } from "@/shared/theme/colors";
import { useDelegatedPages } from "@/features/delegation/delegatedPages";
import { TextSizeCard } from "@/shared/textScale/TextSizeCard";
import { ThemeSwitchCard } from "@/shared/theme/ThemeSwitchCard";
import { PageSheet } from "@/shared/ui/PageSheet";
import { themed } from "@/shared/theme/dynamic";


export function MoreScreen() {
  const { session, signOut } = useAuth();
  const router = useRouter();
  const role = session?.principal.role;
  const shell = role ? resolveMobileShell(role) : null;

  const suspended = useSuspendedModules();
  const delegated = useDelegatedPages();

  const groupedMenu = useMemo(() => {
    if (!isTabbedRoleShell(shell)) return [];

    const menu = getMoreMenuItems(shell);
    const groups: Array<{ section: MoreMenuItem["section"]; items: MoreMenuItem[] }> = [];

    for (const section of moreSectionOrder) {
      const items = menu.filter((item) => item.section === section);
      if (items.length > 0) groups.push({ section, items });
    }

    return groups;
    // suspended.list: askı durumu değişince menü yeniden kurulsun.
  }, [shell, suspended.list]);

  if (!isTabbedRoleShell(shell)) {
    return (
      <PageSheet title="Daha Fazla">
        <Text style={styles.emptyText}>Erişim yok.</Text>
      </PageSheet>
    );
  }

  return (
    <PageSheet subtitle={session?.principal.name} title="Daha Fazla">
      {delegated.pages.length > 0 ? (
        <View style={styles.sectionCard}>
          <View style={styles.sectionHeader}>
            <KeyRound color={colors.accent} size={14} strokeWidth={2.2} />
            <Text style={styles.sectionTitle}>Müdürün verdiği yetkiler</Text>
          </View>
          <View style={styles.menuRows}>
            {delegated.pages.map((page) => {
              const tone = accents[page.accent];
              return (
                <Pressable
                  key={page.key}
                  accessibilityRole="button"
                  onPress={() => router.push(`/(app)/${shell}/manage/${page.key}` as never)}
                  style={({ pressed }) => [styles.menuRow, pressed && styles.menuRowPressed]}
                >
                  <View style={[styles.menuIconWrap, { backgroundColor: tone.bg }]}>
                    <page.icon color={tone.fg} size={18} strokeWidth={2.2} />
                  </View>
                  <View style={styles.menuCopy}>
                    <Text style={styles.menuLabel}>{page.label}</Text>
                    <Text numberOfLines={1} style={styles.menuDescription}>
                      {page.grantHint}
                    </Text>
                  </View>
                  <ChevronRight color={colors.textMuted} size={18} strokeWidth={2.2} />
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}

      {groupedMenu.map((group) => (
        <View key={group.section} style={styles.sectionCard}>
          <View style={styles.sectionHeader}>
            {group.section === "school" ? (
              <LayoutGrid color={colors.accent} size={14} strokeWidth={2.2} />
            ) : group.section === "learning" ? (
              <GraduationCap color={colors.accent} size={14} strokeWidth={2.2} />
            ) : group.section === "operations" ? (
              <ClipboardCheck color={colors.accent} size={14} strokeWidth={2.2} />
            ) : group.section === "communication" ? (
              <Bell color={colors.accent} size={14} strokeWidth={2.2} />
            ) : (
              <UserRound color={colors.accent} size={14} strokeWidth={2.2} />
            )}
            <Text style={styles.sectionTitle}>
              {shell === "student" && group.section === "communication" ? "Bildirimler" : moreSectionLabels[group.section]}
            </Text>
          </View>

          <View style={styles.menuRows}>
            {group.items.map((item) => (
              <MenuRow key={item.key} item={item} onPress={() => router.push(item.route as never)} />
            ))}
          </View>
        </View>
      ))}

      <ThemeSwitchCard />
      <TextSizeCard />

      <View style={styles.logoutCard}>
        <Pressable
          onPress={() => {
            void signOut().then(() => router.replace("/(auth)/login"));
          }}
          style={({ pressed }) => [styles.logoutBtn, pressed && styles.logoutBtnPressed]}
        >
          <View style={styles.logoutIconWrap}>
            <LogOut color={colors.danger} size={18} strokeWidth={2.2} />
          </View>
          <View style={styles.logoutCopy}>
            <Text style={styles.logoutTitle}>Çıkış yap</Text>
            <Text style={styles.logoutHint}>Hesabınızdan güvenli çıkış</Text>
          </View>
          <ChevronRight color={colors.danger} size={16} strokeWidth={2.4} />
        </Pressable>
      </View>
    </PageSheet>
  );
}

function MenuRow({ item, onPress }: { item: MoreMenuItem; onPress: () => void }) {
  const Icon = MENU_ICONS[item.key] ?? MENU_FALLBACK_ICON;
  const tone = MENU_ICON_TONES[item.key] ?? { bg: colors.accentLight, color: colors.accent };

  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.menuRow, pressed && styles.menuRowPressed]}>
      <View style={[styles.menuIconWrap, { backgroundColor: tone.bg }]}>
        <Icon color={tone.color} size={18} strokeWidth={2.2} />
      </View>
      <View style={styles.menuCopy}>
        <Text style={styles.menuLabel}>{item.label}</Text>
        {item.description ? (
          <Text numberOfLines={1} style={styles.menuDescription}>
            {item.description}
          </Text>
        ) : null}
      </View>
      <ChevronRight color={colors.textMuted} size={18} strokeWidth={2.2} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  sectionCard: {
    backgroundColor: colors.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden"
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 4
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.textMuted,
    letterSpacing: 0.3,
    textTransform: "uppercase"
  },
  menuRows: { padding: 8, gap: 2 },
  menuRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 10,
    paddingVertical: 11,
    minHeight: 44,
    borderRadius: 12
  },
  menuRowPressed: { backgroundColor: colors.accentLight },
  menuIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center"
  },
  menuCopy: { flex: 1, gap: 2, minWidth: 0 },
  menuLabel: { fontSize: 15, fontWeight: "600", color: colors.text },
  menuDescription: { fontSize: 12, color: colors.textMuted, fontWeight: "400" },
  logoutCard: {
    backgroundColor: colors.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden",
    marginTop: 4
  },
  logoutBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 14
  },
  logoutBtnPressed: { backgroundColor: themed("#fff5f5", "rgba(239, 68, 68, 0.14)") },
  logoutIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: colors.dangerSoft,
    alignItems: "center",
    justifyContent: "center"
  },
  logoutCopy: { flex: 1, gap: 2 },
  logoutTitle: { fontSize: 15, fontWeight: "600", color: colors.danger },
  logoutHint: { fontSize: 12, color: colors.textMuted, fontWeight: "400" },
  emptyText: { color: colors.textMuted, fontSize: 14 }
});
