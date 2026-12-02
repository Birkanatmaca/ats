import { usePathname, useRouter } from "expo-router";
import { AArrowDown, AArrowUp, LogOut, Monitor, Moon, Sun } from "lucide-react-native";
import { useMemo } from "react";
import { Image, Pressable, ScrollView, StyleSheet, Text, useColorScheme, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { OgtaAiGlyph } from "@/features/ai/OgtaAiGlyph";
import { useOptionalOgtaAi } from "@/features/ai/OgtaAiContext";
import { useDelegatedPages } from "@/features/delegation/delegatedPages";
import { useAuth } from "@/shared/auth/AuthContext";
import { roleLabels } from "@/shared/auth/roleRoutes";
import { useSuspendedModules } from "@/shared/modules/suspendedModules";
import { MENU_FALLBACK_ICON, MENU_ICONS } from "@/shared/navigation/menuIcons";
import { TAB_ICON_COMPONENTS } from "@/shared/navigation/RoleTabIcon";
import {
  getMoreMenuItems,
  moreSectionLabels,
  moreSectionOrder,
  roleHiddenTabScreens,
  roleTabConfigs,
  shellHasAssistant,
  type TabbedRoleShell
} from "@/shared/navigation/roleTabs";
import { chooseTextSize, useTextSize, type TextSize } from "@/shared/textScale/textSize";
import { colors } from "@/shared/theme/colors";
import { themeSwitchSupported, useThemePreference, type ThemePreference } from "@/shared/theme/themePreference";
import { useStatusBarIcons } from "@/shared/ui/statusBar";
import { useTabletShell } from "@/shared/ui/useResponsiveLayout";
import type { LucideIcon } from "lucide-react-native";

// Logonun açık ve koyu zemin sürümleri.
const LOGO_LIGHT = require("../../../assets/images/ogta-logo-light.png");
const LOGO_DARK = require("../../../assets/images/ogta-logo-dark.png");
const MARK_LIGHT = require("../../../assets/images/ogta-mark-light.png");
const MARK_DARK = require("../../../assets/images/ogta-mark-dark.png");

type SidebarItem = {
  key: string;
  label: string;
  route: string;
  /** Kısa yol: etkin satırı bulmak için (grup adları olmadan). */
  path: string;
  Icon: LucideIcon;
  /** Sekme ekranı mı, yoksa sekmelerin üstüne açılan ayrı ekran mı? */
  inTabs: boolean;
};

type SidebarGroup = { title: string | null; items: SidebarItem[] };

const TEXT_SIZE_OPTIONS: { value: TextSize; label: string; Icon: LucideIcon }[] = [
  { value: "normal", label: "Yazı boyutu: Normal", Icon: AArrowDown },
  { value: "large", label: "Yazı boyutu: Büyük", Icon: AArrowUp }
];

const THEME_OPTIONS: { value: ThemePreference; label: string; Icon: LucideIcon }[] = [
  { value: "system", label: "Sistem teması", Icon: Monitor },
  { value: "light", label: "Açık tema", Icon: Sun },
  { value: "dark", label: "Koyu tema", Icon: Moon }
];

function initials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toLocaleUpperCase("tr-TR") ?? "")
    .join("");
}

/**
 * Tablet yan menüsü. Telefonda alt sekme çubuğu ve "Daha Fazla" ekranının yaptığı işi tek yerde toplar:
 * tüm bölümler her zaman görünür, içerik alanı yer kazanır.
 * Geniş (yatay) ekranda tam menü, dar (dikey) tablette ikon şeridi olarak çizilir.
 */
export function RoleSidebar({ shell }: { shell: TabbedRoleShell }) {
  const router = useRouter();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const dark = useColorScheme() === "dark";
  const { compactSidebar: compact, sidebarWidth } = useTabletShell();
  const { session, signOut } = useAuth();
  const assistant = useOptionalOgtaAi();
  const suspended = useSuspendedModules();
  const delegated = useDelegatedPages();
  const { preference, setPreference } = useThemePreference();
  const textSize = useTextSize();
  const showAssistant = shellHasAssistant(shell) && assistant !== null;
  const statusIcons = useStatusBarIcons();

  const groups = useMemo<SidebarGroup[]>(() => {
    const base = `/(app)/${shell}`;
    const hidden = new Set(roleHiddenTabScreens[shell].map((tab) => tab.name));
    const main: SidebarItem[] = roleTabConfigs[shell]
      .filter((tab) => tab.name !== "more")
      .map((tab) => ({
        key: tab.name,
        label: tab.title,
        route: tab.name === "index" ? `${base}/(tabs)` : `${base}/(tabs)/${tab.name}`,
        path: tab.name === "index" ? `/${shell}` : `/${shell}/${tab.name}`,
        Icon: TAB_ICON_COMPONENTS[tab.icon],
        inTabs: true
      }));

    const more = getMoreMenuItems(shell);
    const sections: SidebarGroup[] = [];
    for (const section of moreSectionOrder) {
      const items = more
        .filter((item) => item.section === section)
        .map<SidebarItem>((item) => ({
          key: item.key,
          label: item.label,
          route: hidden.has(item.key) ? `${base}/(tabs)/${item.key}` : item.route,
          path: `/${shell}/${item.key}`,
          Icon: MENU_ICONS[item.key] ?? MENU_FALLBACK_ICON,
          inTabs: hidden.has(item.key)
        }));
      if (items.length > 0) {
        sections.push({
          title: shell === "student" && section === "communication" ? "Bildirimler" : moreSectionLabels[section],
          items
        });
      }
    }
    // Müdürün öğretmene açtığı yönetim sayfaları ayrı bir grupta durur.
    const granted: SidebarItem[] = delegated.pages.map((page) => ({
      key: `manage-${page.key}`,
      label: page.label,
      route: `${base}/manage/${page.key}`,
      path: `/${shell}/manage/${page.key}`,
      Icon: page.icon,
      inTabs: false
    }));
    const delegatedGroup: SidebarGroup[] = granted.length > 0 ? [{ title: "Verilen yetkiler", items: granted }] : [];
    return [{ title: null, items: main }, ...sections.slice(0, -1), ...delegatedGroup, ...sections.slice(-1)];
    // suspended.list: askıdaki modüller değişince menü yeniden kurulsun.
  }, [shell, suspended.list, delegated.pages.map((page) => page.key).join(",")]);

  const allItems = useMemo(() => groups.flatMap((group) => group.items), [groups]);
  // En uzun eşleşen yol etkin sayılır: /teacher/homework/123 → "Ödevler".
  const activeKey = useMemo(() => {
    let best: SidebarItem | null = null;
    for (const item of allItems) {
      const matches = pathname === item.path || pathname.startsWith(`${item.path}/`);
      if (matches && (!best || item.path.length > best.path.length)) best = item;
    }
    return best?.key ?? null;
  }, [allItems, pathname]);
  const activeItem = allItems.find((item) => item.key === activeKey) ?? null;

  function go(item: SidebarItem) {
    if (item.key === activeKey && pathname === item.path) return;
    if (item.inTabs) {
      // Açık bir ayrıntı ekranı varsa önce kapat, sonra sekmeye geç.
      if (router.canDismiss()) router.dismissAll();
      router.navigate(item.route as never);
      return;
    }
    // Ayrı ekrandan ayrı ekrana geçerken yığın büyümesin.
    if (activeItem && !activeItem.inTabs) {
      router.replace(item.route as never);
    } else {
      router.push(item.route as never);
    }
  }

  const themeIndex = Math.max(0, THEME_OPTIONS.findIndex((option) => option.value === preference));
  const activeTheme = THEME_OPTIONS[themeIndex];
  const nextTheme = THEME_OPTIONS[(themeIndex + 1) % THEME_OPTIONS.length];
  const activeTextSize = TEXT_SIZE_OPTIONS.find((option) => option.value === textSize) ?? TEXT_SIZE_OPTIONS[0];

  const name = session?.principal.name ?? "";
  const role = session?.principal.role;

  return (
    <View
      style={[
        styles.root,
        { width: sidebarWidth + insets.left, paddingLeft: insets.left, paddingTop: insets.top + (compact ? 14 : 18), paddingBottom: insets.bottom + 12 }
      ]}
    >
      {/* Saat yan menünün üstüne düşer. Sayfa renkli başlıklıyken simgeler beyazdır; arkası koyulaşır ki okunsun. */}
      {statusIcons === "light" && !dark ? <View pointerEvents="none" style={[styles.statusBand, { height: insets.top }]} /> : null}
      <View style={[styles.brand, compact && styles.brandCompact]}>
        <Image
          accessibilityLabel="OGTA"
          resizeMode="contain"
          source={compact ? (dark ? MARK_DARK : MARK_LIGHT) : dark ? LOGO_DARK : LOGO_LIGHT}
          style={compact ? styles.brandMark : styles.brandLogo}
        />
      </View>

      <ScrollView contentContainerStyle={[styles.nav, compact && styles.navCompact]} showsVerticalScrollIndicator={false} style={styles.navScroll}>
        {groups.map((group, index) => (
          <View key={group.title ?? "main"} style={styles.group}>
            {group.title && !compact ? <Text style={styles.groupTitle}>{group.title}</Text> : null}
            {group.title && compact && index > 0 ? <View style={styles.groupRule} /> : null}
            {group.items.map((item) => {
              const active = item.key === activeKey;
              return (
                <Pressable
                  accessibilityLabel={item.label}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  key={item.key}
                  onPress={() => go(item)}
                  style={({ pressed }) => [
                    compact ? styles.railItem : styles.item,
                    active && styles.itemActive,
                    pressed && !active && styles.itemPressed
                  ]}
                >
                  <item.Icon color={active ? colors.accent : colors.textMuted} size={compact ? 21 : 19} strokeWidth={active ? 2.3 : 1.9} />
                  <Text numberOfLines={1} style={[compact ? styles.railLabel : styles.itemLabel, active && styles.itemLabelActive]}>
                    {item.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ))}
      </ScrollView>

      {showAssistant ? (
        <Pressable
          accessibilityHint="ogta.ai eğitim asistanını açar"
          accessibilityLabel="ogta.ai"
          accessibilityRole="button"
          onPress={() => assistant?.open()}
          style={({ pressed }) => [styles.assistant, compact && styles.assistantCompact, pressed && styles.assistantPressed]}
        >
          <OgtaAiGlyph color="#ffffff" size={compact ? 20 : 17} />
          {compact ? null : (
            <View style={styles.assistantCopy}>
              <Text style={styles.assistantTitle}>ogta.ai</Text>
              <Text numberOfLines={1} style={styles.assistantHint}>
                Asistana sor
              </Text>
            </View>
          )}
        </Pressable>
      ) : null}

      {compact ? (
        // Dar şeritte her ayar tek düğmedir; dokundukça bir sonraki seçeneğe geçer.
        <View style={styles.railTools}>
          {themeSwitchSupported ? (
            <Pressable
              accessibilityHint="Dokununca sıradaki temaya geçer"
              accessibilityLabel={activeTheme.label}
              accessibilityRole="button"
              onPress={() => setPreference(nextTheme.value)}
              style={({ pressed }) => [styles.railTool, pressed && styles.itemPressed]}
            >
              <activeTheme.Icon color={colors.textSecondary} size={19} strokeWidth={2} />
            </Pressable>
          ) : null}
          <Pressable
            accessibilityHint="Dokununca yazı boyutunu değiştirir"
            accessibilityLabel={activeTextSize.label}
            accessibilityRole="button"
            onPress={() => chooseTextSize(textSize === "normal" ? "large" : "normal")}
            style={({ pressed }) => [styles.railTool, textSize === "large" && styles.railToolOn, pressed && styles.itemPressed]}
          >
            <activeTextSize.Icon color={textSize === "large" ? colors.primaryText : colors.textSecondary} size={20} strokeWidth={2} />
          </Pressable>
        </View>
      ) : (
        <>
          {themeSwitchSupported ? (
            <View accessibilityRole="radiogroup" style={styles.theme}>
              {THEME_OPTIONS.map(({ value, label, Icon }) => {
                const selected = preference === value;
                return (
                  <Pressable
                    accessibilityLabel={label}
                    accessibilityRole="radio"
                    accessibilityState={{ selected }}
                    key={value}
                    onPress={() => setPreference(value)}
                    style={[styles.themeBtn, selected && styles.themeBtnSelected]}
                  >
                    <Icon color={selected ? colors.primaryText : colors.textMuted} size={15} strokeWidth={2} />
                  </Pressable>
                );
              })}
            </View>
          ) : null}

          <View accessibilityRole="radiogroup" style={styles.theme}>
            {TEXT_SIZE_OPTIONS.map(({ value, label, Icon }) => {
              const selected = textSize === value;
              return (
                <Pressable
                  accessibilityLabel={label}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  key={value}
                  onPress={() => chooseTextSize(value)}
                  style={[styles.themeBtn, selected && styles.themeBtnSelected]}
                >
                  <Icon color={selected ? colors.primaryText : colors.textMuted} size={16} strokeWidth={2} />
                </Pressable>
              );
            })}
          </View>
        </>
      )}

      <View style={[styles.user, compact && styles.userCompact]}>
        <Pressable
          accessibilityLabel="Profil"
          accessibilityRole="button"
          onPress={() => {
            const profile = allItems.find((item) => item.key === "profile");
            if (profile) go(profile);
          }}
          style={[styles.userMain, compact && styles.userMainCompact]}
        >
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initials(name) || "?"}</Text>
          </View>
          {compact ? null : (
            <View style={styles.userCopy}>
              <Text numberOfLines={1} style={styles.userName}>
                {name}
              </Text>
              <Text numberOfLines={1} style={styles.userRole}>
                {role ? roleLabels[role] : ""}
              </Text>
            </View>
          )}
        </Pressable>
        <Pressable
          accessibilityLabel="Çıkış yap"
          accessibilityRole="button"
          hitSlop={6}
          onPress={() => {
            void signOut().then(() => router.replace("/(auth)/login"));
          }}
          style={({ pressed }) => [styles.logout, pressed && styles.itemPressed]}
        >
          <LogOut color={colors.danger} size={17} strokeWidth={2.1} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    backgroundColor: colors.surface,
    borderRightWidth: 1,
    borderRightColor: colors.border
  },
  statusBand: { position: "absolute", top: 0, left: 0, right: 0, backgroundColor: "#172554" },
  railTools: { alignItems: "center", gap: 6, marginTop: 10 },
  railTool: { width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: colors.background },
  railToolOn: { backgroundColor: colors.primarySoft },
  brand: { paddingHorizontal: 18, paddingBottom: 14 },
  brandCompact: { alignItems: "center", paddingHorizontal: 0 },
  brandLogo: { width: 118, height: 38 },
  brandMark: { width: 44, height: 52 },
  navScroll: { flex: 1 },
  nav: { paddingHorizontal: 12, paddingBottom: 12, gap: 14 },
  navCompact: { paddingHorizontal: 8, gap: 8 },
  group: { gap: 2 },
  groupTitle: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: "600",
    letterSpacing: 0.6,
    textTransform: "uppercase",
    paddingHorizontal: 10,
    paddingBottom: 4
  },
  groupRule: { height: 1, backgroundColor: colors.border, marginHorizontal: 14, marginBottom: 6 },
  item: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    minHeight: 44,
    paddingHorizontal: 10,
    borderRadius: 12
  },
  railItem: {
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
    minHeight: 56,
    paddingHorizontal: 2,
    borderRadius: 14
  },
  itemActive: { backgroundColor: colors.accentLight },
  itemPressed: { opacity: 0.7 },
  itemLabel: { flex: 1, color: colors.textSecondary, fontSize: 14.5, fontWeight: "500" },
  railLabel: { color: colors.textSecondary, fontSize: 10.5, fontWeight: "500", maxWidth: 76, textAlign: "center" },
  itemLabelActive: { color: colors.accent, fontWeight: "600" },
  assistant: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginHorizontal: 12,
    marginTop: 8,
    paddingHorizontal: 12,
    minHeight: 50,
    borderRadius: 14,
    backgroundColor: "#172554"
  },
  assistantCompact: { alignSelf: "center", justifyContent: "center", width: 50, marginHorizontal: 0, paddingHorizontal: 0, borderRadius: 25 },
  assistantPressed: { opacity: 0.88 },
  assistantCopy: { flex: 1 },
  assistantTitle: { color: "#ffffff", fontSize: 14, fontWeight: "600" },
  assistantHint: { color: "#bfd3ff", fontSize: 11.5 },
  theme: {
    flexDirection: "row",
    gap: 4,
    marginHorizontal: 12,
    marginTop: 10,
    padding: 3,
    borderRadius: 12,
    backgroundColor: colors.background
  },
  themeBtn: { flex: 1, alignItems: "center", justifyContent: "center", minHeight: 32, minWidth: 36, borderRadius: 9 },
  themeBtnSelected: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  user: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginHorizontal: 12,
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.border
  },
  userCompact: { flexDirection: "column", marginHorizontal: 8, gap: 10, paddingTop: 12 },
  userMain: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10 },
  userMainCompact: { flex: 0, flexGrow: 0, flexShrink: 0, flexBasis: "auto" },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.primary
  },
  avatarText: { color: "#ffffff", fontSize: 13.5, fontWeight: "600" },
  userCopy: { flex: 1 },
  userName: { color: colors.text, fontSize: 13.5, fontWeight: "600" },
  userRole: { color: colors.textMuted, fontSize: 11.5 },
  logout: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.dangerSoft
  }
});
