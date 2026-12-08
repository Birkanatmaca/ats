import { LinearGradient } from "expo-linear-gradient";
import { usePathname, useRouter } from "expo-router";
import { AArrowDown, AArrowUp, BellRing, ChevronRight, LogOut, Monitor, Moon, Sun } from "lucide-react-native";
import { useEffect, useMemo, useRef, useState } from "react";
import { Image, Modal, Pressable, ScrollView, StyleSheet, Text, useColorScheme, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { OgtaAiGlyph } from "@/features/ai/OgtaAiGlyph";
import { useOptionalOgtaAi } from "@/features/ai/OgtaAiContext";
import { useDelegatedPages } from "@/features/delegation/delegatedPages";
import { useAuth } from "@/shared/auth/AuthContext";
import { roleLabels } from "@/shared/auth/roleRoutes";
import { useSuspendedModules } from "@/shared/modules/suspendedModules";
import { MENU_FALLBACK_ICON, MENU_ICON_TONES, MENU_ICONS } from "@/shared/navigation/menuIcons";
import { TAB_ICON_COMPONENTS } from "@/shared/navigation/RoleTabIcon";
import {
  getMoreMenuItems,
  moreSectionOrder,
  roleHiddenTabScreens,
  roleTabConfigs,
  shellHasAssistant,
  type TabbedRoleShell
} from "@/shared/navigation/roleTabs";
import { notificationModeForRole, useUnreadNotifications } from "@/shared/push/useUnreadNotifications";
import { chooseTextSize, useTextSize, type TextSize } from "@/shared/textScale/textSize";
import { colors } from "@/shared/theme/colors";
import { themeSwitchSupported, useThemePreference, type ThemePreference } from "@/shared/theme/themePreference";
import { SIDEBAR_RAIL_WIDTH } from "@/shared/ui/useResponsiveLayout";
import type { LucideIcon } from "lucide-react-native";

const MARK_LIGHT = require("../../../assets/images/ogta-mark-light.png");

/** Şerit, sayfa başlıklarındaki marka mavisinin koyu tonudur; açık ve koyu temada aynı kalır. */
const RAIL_GRADIENT = ["#14307f", "#0d2160", "#0a1a4d"] as const;
const RAIL_GRADIENT_DARK = ["#0f1f52", "#0a1740", "#081233"] as const;
/** Etkin sayfa göstergesi: logodaki turuncu. */
const BRAND_ORANGE = "#fc3e1e";
const ICON_IDLE = "rgba(255,255,255,0.72)";

/** Şeritte değil, hesap panelinde duran maddeler. */
const ACCOUNT_KEYS = new Set(["profile", "support"]);
/** Alt grupta sabit duran madde: okunmamış rozeti hep görünsün diye kaydırılan listeye girmez. */
const PINNED_KEY = "notifications";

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

type SidebarGroup = { key: string; items: SidebarItem[] };

const TEXT_SIZE_OPTIONS: { value: TextSize; label: string; Icon: LucideIcon }[] = [
  { value: "normal", label: "Normal", Icon: AArrowDown },
  { value: "large", label: "Büyük", Icon: AArrowUp }
];

const THEME_OPTIONS: { value: ThemePreference; label: string; Icon: LucideIcon }[] = [
  { value: "system", label: "Sistem", Icon: Monitor },
  { value: "light", label: "Açık", Icon: Sun },
  { value: "dark", label: "Koyu", Icon: Moon }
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
 * Tablet yan menüsü: tüm rollerde, yatay ve dikeyde aynı, yalnızca ikonlu koyu mavi şerit.
 * - Sık kullanılan sayfalar şeritte durur; ikona basılı tutunca adı yanında görünür.
 * - Profil, destek, bildirim ayarları, tema, yazı boyutu ve çıkış alttaki avatarın açtığı hesap panelindedir.
 * - Sayfa sayısı ekrana sığmazsa şerit kendi içinde kayar.
 */
export function RoleSidebar({ shell }: { shell: TabbedRoleShell }) {
  const router = useRouter();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const dark = useColorScheme() === "dark";
  const { session, signOut } = useAuth();
  const assistant = useOptionalOgtaAi();
  const suspended = useSuspendedModules();
  const delegated = useDelegatedPages();
  const { preference, setPreference } = useThemePreference();
  const textSize = useTextSize();
  const showAssistant = shellHasAssistant(shell) && assistant !== null;
  const role = session?.principal.role;
  const unreadQ = useUnreadNotifications(notificationModeForRole(role), Boolean(session));
  const unread = unreadQ.data ?? 0;
  const [accountOpen, setAccountOpen] = useState(false);
  const [tooltip, setTooltip] = useState<{ label: string; top: number } | null>(null);
  const tooltipTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Şerit ekrana sığmadığında alt kenar yumuşakça kararır; devamı olduğu belli olur.
  const [navContentHeight, setNavContentHeight] = useState(0);
  const [navViewportHeight, setNavViewportHeight] = useState(0);
  const [navAtEnd, setNavAtEnd] = useState(false);
  const navOverflows = navViewportHeight > 0 && navContentHeight > navViewportHeight + 1;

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
      if (items.length > 0) sections.push({ key: section, items });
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
    const delegatedGroup: SidebarGroup[] = granted.length > 0 ? [{ key: "delegated", items: granted }] : [];
    return [{ key: "main", items: main }, ...sections.slice(0, -1), ...delegatedGroup, ...sections.slice(-1)];
    // suspended.list: askıdaki modüller değişince menü yeniden kurulsun.
  }, [shell, suspended.list, delegated.pages.map((page) => page.key).join(",")]);

  const allItems = useMemo(() => groups.flatMap((group) => group.items), [groups]);
  // Şeritteki gruplar: hesap maddeleri panele taşınır; aynı sayfa sekme ve bölümde iki kez görünmez.
  const railGroups = useMemo(() => {
    const seen = new Set<string>();
    return groups
      .map((group) => ({
        ...group,
        items: group.items.filter((item) => {
          if (ACCOUNT_KEYS.has(item.key) || item.key === PINNED_KEY || seen.has(item.key)) return false;
          seen.add(item.key);
          return true;
        })
      }))
      .filter((group) => group.items.length > 0);
  }, [groups]);
  const profileItem = useMemo(() => allItems.find((item) => item.key === "profile") ?? null, [allItems]);
  const supportItem = useMemo(() => allItems.find((item) => item.key === "support") ?? null, [allItems]);
  const pinnedItem = useMemo(() => allItems.find((item) => item.key === PINNED_KEY) ?? null, [allItems]);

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
  const accountActive = activeKey !== null && ACCOUNT_KEYS.has(activeKey);

  useEffect(
    () => () => {
      if (tooltipTimer.current) clearTimeout(tooltipTimer.current);
    },
    []
  );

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

  function showTooltip(label: string, pageY: number) {
    if (tooltipTimer.current) clearTimeout(tooltipTimer.current);
    setTooltip({ label, top: pageY });
  }

  function hideTooltipSoon() {
    if (tooltipTimer.current) clearTimeout(tooltipTimer.current);
    tooltipTimer.current = setTimeout(() => setTooltip(null), 900);
  }

  function openFromAccount(action: () => void) {
    setAccountOpen(false);
    // Panel kapanırken gezinme başlarsa geçiş takılır; kapanış bitince yönlendir.
    setTimeout(action, 120);
  }

  function renderAccountRow(label: string, Icon: LucideIcon, toneKey: string, action: () => void) {
    const tone = MENU_ICON_TONES[toneKey];
    return (
      <Pressable
        accessibilityRole="button"
        key={label}
        onPress={() => openFromAccount(action)}
        style={({ pressed }) => [styles.panelRow, pressed && styles.panelRowPressed]}
      >
        <View style={[styles.panelIcon, tone ? { backgroundColor: tone.bg } : null]}>
          <Icon color={tone?.color ?? colors.primary} size={18} strokeWidth={2.1} />
        </View>
        <Text style={styles.panelRowLabel}>{label}</Text>
        <ChevronRight color={colors.textMuted} size={18} strokeWidth={2} />
      </Pressable>
    );
  }

  const name = session?.principal.name ?? "";
  const roleLabel = role ? roleLabels[role] : "";
  const width = SIDEBAR_RAIL_WIDTH + insets.left;

  return (
    <View style={[styles.root, { width }]}>
      <LinearGradient
        colors={dark ? [...RAIL_GRADIENT_DARK] : [...RAIL_GRADIENT]}
        end={{ x: 0.5, y: 1 }}
        start={{ x: 0.5, y: 0 }}
        style={[styles.rail, { paddingLeft: insets.left, paddingTop: insets.top + 14, paddingBottom: insets.bottom + 14 }]}
      >
        <View accessibilityLabel="OGTA" accessible style={styles.brand}>
          <Image resizeMode="contain" source={MARK_LIGHT} style={styles.brandMark} />
        </View>

        <View style={styles.navWrap}>
        <ScrollView
          contentContainerStyle={styles.nav}
          onContentSizeChange={(_, height) => setNavContentHeight(height)}
          onLayout={(event) => setNavViewportHeight(event.nativeEvent.layout.height)}
          onScroll={(event) => {
            const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
            setNavAtEnd(contentOffset.y + layoutMeasurement.height >= contentSize.height - 4);
          }}
          scrollEventThrottle={32}
          showsVerticalScrollIndicator={false}
          style={styles.navScroll}
        >
          {railGroups.map((group, index) => (
            <View key={group.key} style={styles.group}>
              {index > 0 ? <View style={styles.groupRule} /> : null}
              {group.items.map((item) => {
                const active = item.key === activeKey;
                return (
                  <Pressable
                    accessibilityHint="Basılı tutunca sayfanın adını gösterir"
                    accessibilityLabel={item.label}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    delayLongPress={280}
                    hitSlop={{ left: 8, right: 8 }}
                    key={item.key}
                    onLongPress={(event) => showTooltip(item.label, event.nativeEvent.pageY)}
                    onPress={() => {
                      setTooltip(null);
                      go(item);
                    }}
                    onPressOut={hideTooltipSoon}
                    style={({ pressed }) => [styles.item, active && styles.itemActive, pressed && !active && styles.itemPressed]}
                  >
                    {active ? <View style={styles.indicator} /> : null}
                    <item.Icon color={active ? colors.primary : ICON_IDLE} size={22} strokeWidth={active ? 2.3 : 2} />
                  </Pressable>
                );
              })}
            </View>
          ))}
        </ScrollView>
        {navOverflows && !navAtEnd ? (
          <LinearGradient
            colors={dark ? ["rgba(10,23,64,0)", "#0a1740"] : ["rgba(13,33,96,0)", "#0b1d55"]}
            pointerEvents="none"
            style={styles.navFade}
          />
        ) : null}
        </View>

        <View style={styles.footer}>
          {pinnedItem ? (
            <Pressable
              accessibilityHint="Basılı tutunca sayfanın adını gösterir"
              accessibilityLabel={unread > 0 ? `${pinnedItem.label}, ${unread} okunmamış` : pinnedItem.label}
              accessibilityRole="button"
              accessibilityState={{ selected: pinnedItem.key === activeKey }}
              delayLongPress={280}
              onLongPress={(event) => showTooltip(pinnedItem.label, event.nativeEvent.pageY)}
              onPress={() => {
                setTooltip(null);
                go(pinnedItem);
              }}
              onPressOut={hideTooltipSoon}
              style={({ pressed }) => [
                styles.item,
                pinnedItem.key === activeKey && styles.itemActive,
                pressed && pinnedItem.key !== activeKey && styles.itemPressed
              ]}
            >
              {pinnedItem.key === activeKey ? <View style={styles.indicator} /> : null}
              <pinnedItem.Icon
                color={pinnedItem.key === activeKey ? colors.primary : ICON_IDLE}
                size={22}
                strokeWidth={pinnedItem.key === activeKey ? 2.3 : 2}
              />
              {unread > 0 ? (
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>{unread > 9 ? "9+" : unread}</Text>
                </View>
              ) : null}
            </Pressable>
          ) : null}
          {showAssistant ? (
            <Pressable
              accessibilityHint="ogta.ai eğitim asistanını açar"
              accessibilityLabel="ogta.ai"
              accessibilityRole="button"
              delayLongPress={280}
              onLongPress={(event) => showTooltip("ogta.ai asistan", event.nativeEvent.pageY)}
              onPress={() => assistant?.open()}
              onPressOut={hideTooltipSoon}
              style={({ pressed }) => [styles.assistant, pressed && styles.assistantPressed]}
            >
              <OgtaAiGlyph color="#ffffff" size={22} />
            </Pressable>
          ) : null}
          <Pressable
            accessibilityHint="Profil, ayarlar ve çıkış"
            accessibilityLabel={`Hesap: ${name}`}
            accessibilityRole="button"
            onPress={() => {
              setTooltip(null);
              setAccountOpen(true);
            }}
            style={({ pressed }) => [styles.avatarButton, (accountOpen || accountActive) && styles.avatarButtonActive, pressed && styles.itemPressed]}
          >
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{initials(name) || "?"}</Text>
            </View>
          </Pressable>
        </View>
      </LinearGradient>

      {tooltip ? (
        <View pointerEvents="none" style={[styles.tooltip, { left: width + 8, top: tooltip.top - 17 }]}>
          <View style={styles.tooltipArrow} />
          <Text numberOfLines={1} style={styles.tooltipText}>
            {tooltip.label}
          </Text>
        </View>
      ) : null}

      <Modal animationType="fade" onRequestClose={() => setAccountOpen(false)} statusBarTranslucent transparent visible={accountOpen}>
        <Pressable accessibilityLabel="Paneli kapat" onPress={() => setAccountOpen(false)} style={styles.backdrop}>
          <Pressable
            // Panelin içine dokunmak kapatmasın.
            onPress={() => undefined}
            style={[styles.panel, { left: width + 12, bottom: insets.bottom + 14 }]}
          >
            <View style={styles.panelHead}>
              <View style={[styles.avatar, styles.panelAvatar]}>
                <Text style={styles.panelAvatarText}>{initials(name) || "?"}</Text>
              </View>
              <View style={styles.panelHeadCopy}>
                <Text numberOfLines={1} style={styles.panelName}>
                  {name}
                </Text>
                <Text numberOfLines={1} style={styles.panelRole}>
                  {roleLabel}
                </Text>
              </View>
            </View>

            <View style={styles.panelList}>
              {profileItem ? renderAccountRow(profileItem.label, profileItem.Icon, "profile", () => go(profileItem)) : null}
              {renderAccountRow("Bildirim ayarları", BellRing, "notifications", () => router.push(`/(app)/${shell}/notification-settings` as never))}
              {supportItem ? renderAccountRow(supportItem.label, supportItem.Icon, "support", () => go(supportItem)) : null}
            </View>

            {themeSwitchSupported ? (
              <View style={styles.panelSetting}>
                <Text style={styles.panelSettingTitle}>Tema</Text>
                <View accessibilityRole="radiogroup" style={styles.segment}>
                  {THEME_OPTIONS.map(({ value, label, Icon }) => {
                    const selected = preference === value;
                    return (
                      <Pressable
                        accessibilityLabel={`${label} tema`}
                        accessibilityRole="radio"
                        accessibilityState={{ selected }}
                        key={value}
                        onPress={() => setPreference(value)}
                        style={[styles.segmentBtn, selected && styles.segmentBtnSelected]}
                      >
                        <Icon color={selected ? colors.primary : colors.textMuted} size={15} strokeWidth={2.1} />
                        <Text style={[styles.segmentText, selected && styles.segmentTextSelected]}>{label}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ) : null}

            <View style={styles.panelSetting}>
              <Text style={styles.panelSettingTitle}>Yazı boyutu</Text>
              <View accessibilityRole="radiogroup" style={styles.segment}>
                {TEXT_SIZE_OPTIONS.map(({ value, label, Icon }) => {
                  const selected = textSize === value;
                  return (
                    <Pressable
                      accessibilityLabel={`Yazı boyutu: ${label}`}
                      accessibilityRole="radio"
                      accessibilityState={{ selected }}
                      key={value}
                      onPress={() => chooseTextSize(value)}
                      style={[styles.segmentBtn, selected && styles.segmentBtnSelected]}
                    >
                      <Icon color={selected ? colors.primary : colors.textMuted} size={16} strokeWidth={2.1} />
                      <Text style={[styles.segmentText, selected && styles.segmentTextSelected]}>{label}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setAccountOpen(false);
                void signOut().then(() => router.replace("/(auth)/login"));
              }}
              style={({ pressed }) => [styles.logout, pressed && styles.panelRowPressed]}
            >
              <LogOut color={colors.danger} size={18} strokeWidth={2.2} />
              <Text style={styles.logoutText}>Çıkış yap</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const ITEM_SIZE = 48;

const styles = StyleSheet.create({
  // Şerit içeriğin solunda durur; ipucu baloncuğu içeriğin üstüne taşabilsin diye öne alınır.
  root: { zIndex: 20, elevation: 20 },
  rail: { flex: 1, alignItems: "center" },
  brand: {
    width: 48,
    height: 48,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#ffffff",
    marginBottom: 14
  },
  brandMark: { width: 30, height: 34 },
  navWrap: { flex: 1, alignSelf: "stretch" },
  navScroll: { flex: 1 },
  nav: { alignItems: "center", paddingBottom: 12, gap: 5 },
  group: { alignItems: "center", gap: 5 },
  groupRule: { width: 28, height: 1, backgroundColor: "rgba(255,255,255,0.16)", marginVertical: 5 },
  navFade: { position: "absolute", left: 0, right: 0, bottom: 0, height: 36 },
  item: {
    width: ITEM_SIZE,
    height: ITEM_SIZE,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center"
  },
  itemActive: {
    backgroundColor: "#ffffff",
    shadowColor: "#020a24",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.28,
    shadowRadius: 12,
    elevation: 6
  },
  itemPressed: { backgroundColor: "rgba(255,255,255,0.12)" },
  // Şeridin sol kenarında, etkin sayfanın hizasında turuncu çizgi.
  indicator: {
    position: "absolute",
    left: -18,
    top: (ITEM_SIZE - 24) / 2,
    width: 4,
    height: 24,
    borderTopRightRadius: 3,
    borderBottomRightRadius: 3,
    backgroundColor: BRAND_ORANGE
  },
  badge: {
    position: "absolute",
    top: 7,
    right: 6,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: BRAND_ORANGE,
    borderWidth: 2,
    borderColor: "#0d2160"
  },
  badgeText: { color: "#ffffff", fontSize: 10, fontWeight: "700" },
  footer: { alignItems: "center", gap: 10, paddingTop: 10 },
  assistant: {
    width: ITEM_SIZE,
    height: ITEM_SIZE,
    borderRadius: ITEM_SIZE / 2,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: BRAND_ORANGE,
    shadowColor: BRAND_ORANGE,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 12,
    elevation: 6
  },
  assistantPressed: { opacity: 0.86 },
  avatarButton: { padding: 3, borderRadius: 26, borderWidth: 2, borderColor: "rgba(255,255,255,0.22)" },
  avatarButtonActive: { borderColor: "#ffffff" },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.16)"
  },
  avatarText: { color: "#ffffff", fontSize: 14, fontWeight: "700" },
  tooltip: {
    position: "absolute",
    flexDirection: "row",
    alignItems: "center",
    height: 34,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: "#111a33",
    zIndex: 30,
    elevation: 30
  },
  tooltipArrow: {
    position: "absolute",
    left: -5,
    top: 12,
    width: 10,
    height: 10,
    backgroundColor: "#111a33",
    transform: [{ rotate: "45deg" }]
  },
  tooltipText: { color: "#ffffff", fontSize: 13.5, fontWeight: "600" },
  backdrop: { flex: 1, backgroundColor: "rgba(6, 12, 32, 0.28)" },
  panel: {
    position: "absolute",
    width: 312,
    padding: 16,
    gap: 14,
    borderRadius: 24,
    backgroundColor: colors.surface,
    shadowColor: "#020a24",
    shadowOffset: { width: 0, height: 16 },
    shadowOpacity: 0.24,
    shadowRadius: 28,
    elevation: 16
  },
  panelHead: { flexDirection: "row", alignItems: "center", gap: 12 },
  panelAvatar: { width: 46, height: 46, borderRadius: 23, backgroundColor: colors.primary },
  panelAvatarText: { color: "#ffffff", fontSize: 16, fontWeight: "700" },
  panelHeadCopy: { flex: 1 },
  panelName: { color: colors.text, fontSize: 16, fontWeight: "700" },
  panelRole: { color: colors.textMuted, fontSize: 13 },
  panelList: { gap: 2, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.border },
  panelRow: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 48, paddingHorizontal: 6, borderRadius: 14 },
  panelRowPressed: { backgroundColor: colors.background },
  panelIcon: { width: 34, height: 34, borderRadius: 11, alignItems: "center", justifyContent: "center", backgroundColor: colors.primarySoft },
  panelRowLabel: { flex: 1, color: colors.text, fontSize: 15, fontWeight: "600" },
  panelSetting: { gap: 8 },
  panelSettingTitle: { color: colors.textMuted, fontSize: 12, fontWeight: "700", letterSpacing: 0.5, textTransform: "uppercase", paddingHorizontal: 4 },
  segment: { flexDirection: "row", gap: 4, padding: 4, borderRadius: 14, backgroundColor: colors.background },
  segmentBtn: { flex: 1, flexDirection: "row", gap: 6, alignItems: "center", justifyContent: "center", minHeight: 38, borderRadius: 11 },
  segmentBtnSelected: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  segmentText: { color: colors.textMuted, fontSize: 13.5, fontWeight: "600" },
  segmentTextSelected: { color: colors.primary },
  logout: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    minHeight: 46,
    borderRadius: 14,
    backgroundColor: colors.dangerSoft
  },
  logoutText: { color: colors.danger, fontSize: 15, fontWeight: "700" }
});
