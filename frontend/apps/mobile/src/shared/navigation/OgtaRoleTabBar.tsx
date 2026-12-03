/** @jsxImportSource react */
// Alt çubuk yazı boyutu ayarından etkilenmez: bu dosya standart React JSX çalışma zamanını kullanır.
import { useRouter } from "expo-router";
import { X, type LucideIcon } from "lucide-react-native";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Animated,
  BackHandler,
  Easing,
  Image,
  Keyboard,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import { OgtaAiGlyph } from "@/features/ai/OgtaAiGlyph";
import { useOptionalOgtaAi } from "@/features/ai/OgtaAiContext";
import { MENU_FALLBACK_ICON, MENU_ICONS } from "@/shared/navigation/menuIcons";
import { TAB_ICON_COMPONENTS } from "@/shared/navigation/RoleTabIcon";
import {
  getHubItems,
  roleTabConfigs,
  shellHasAssistant,
  type HubItem,
  type TabbedRoleShell,
  type TabConfig
} from "@/shared/navigation/roleTabs";
import { TAB_BAR_HEIGHT, TAB_BAR_HUB_SIZE, TAB_BAR_NOTCH_CY, tabBarBottomPad } from "@/shared/navigation/tabBarMetrics";
import { colors } from "@/shared/theme/colors";
import { themed } from "@/shared/theme/dynamic";
import { platformShadow } from "@/shared/ui/platformShadow";
import { useIsTablet } from "@/shared/ui/useResponsiveLayout";

const MARK = require("../../../assets/images/ogta-mark-light.png");

const native = Platform.OS !== "web";
const HUB_SIZE = TAB_BAR_HUB_SIZE;
/** Çubuğun üst köşe yuvarlaklığı. */
const CORNER = 26;
/** Etkin sekmeyi gösteren, üst kenarda kayan marka çizgisi. */
const LINE_W = 22;
const RING_W = 3;
/** Düğme ile çentik kenarı arasındaki boşluk. */
const NOTCH_GAP = 6;
const NOTCH_R = HUB_SIZE / 2 + NOTCH_GAP;
/** Çentiğe inen kenarın yuvarlatma yarıçapı. */
const FILLET = 30;

/**
 * Çubuğun dış hattı: yuvarlak üst köşeler ve x = cx çevresinde yuvarlak bir çentik.
 * Çentik düğmenin çevresinde tam bir dairedir; iki yanda düz kenara, ikisine de teğet
 * küçük birer yuvarlatma dairesiyle bağlanır, böylece kırık köşe oluşmaz.
 */
function barPath(w: number, h: number, cx: number) {
  const r = NOTCH_R;
  const c = TAB_BAR_NOTCH_CY;
  const f = FILLET;
  const dx = Math.sqrt((r + f) ** 2 - (f - c) ** 2);
  const tx = dx * (r / (r + f));
  const ty = c + (f - c) * (r / (r + f));
  const large = ty < c ? 1 : 0;
  const p = (n: number) => n.toFixed(2);
  return [
    `M0,${h}`,
    `L0,${CORNER}`,
    `Q0,0 ${CORNER},0`,
    `L${p(cx - dx)},0`,
    `A${f},${f} 0 0 1 ${p(cx - tx)},${p(ty)}`,
    `A${r},${r} 0 ${large} 0 ${p(cx + tx)},${p(ty)}`,
    `A${f},${f} 0 0 1 ${p(cx + dx)},0`,
    `L${w - CORNER},0`,
    `Q${w},0 ${w},${CORNER}`,
    `L${w},${h}`,
    "Z"
  ].join(" ");
}
const OPTION_SIZE = 58;
const OPTION_WIDTH = 88;
const MUTED = themed("#8791a8", "#7e89a3");

type Props = {
  state: {
    index: number;
    routes: Array<{ key: string; name: string; params?: object }>;
  };
  descriptors: Record<string, { options: { title?: string } }>;
  navigation: {
    emit: (event: { type: "tabPress"; target: string; canPreventDefault: true }) => { defaultPrevented?: boolean };
    navigate: (name: string, params?: object) => void;
  };
  shell: TabbedRoleShell;
};

/** Tek sekme: etkinken ikon hafifçe yükselip büyür, yazı marka rengine döner. */
function TabItem({ label, icon: Icon, active, onPress }: { label: string; icon: LucideIcon; active: boolean; onPress: () => void }) {
  const lift = useRef(new Animated.Value(active ? 1 : 0)).current;

  useEffect(() => {
    const animation = Animated.spring(lift, { toValue: active ? 1 : 0, useNativeDriver: native, speed: 18, bounciness: 8 });
    animation.start();
    return () => animation.stop();
  }, [active, lift]);

  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={({ pressed }) => [styles.item, pressed && styles.itemPressed]}
    >
      <Animated.View
        style={{
          transform: [
            { translateY: lift.interpolate({ inputRange: [0, 1], outputRange: [0, -1.5] }) },
            { scale: lift.interpolate({ inputRange: [0, 1], outputRange: [1, 1.08] }) }
          ]
        }}
      >
        <Icon color={active ? colors.accent : MUTED} size={21} strokeWidth={active ? 2.3 : 1.7} />
      </Animated.View>
      <Text numberOfLines={1} style={[styles.label, active && styles.labelActive]}>
        {label}
      </Text>
    </Pressable>
  );
}

function hubIcon(item: HubItem): LucideIcon {
  return MENU_ICONS[item.key] ?? MENU_FALLBACK_ICON;
}

/**
 * Ortadaki yükseltilmiş merkez düğme. Boştayken OGTA simgesini gösterir ve bir iki kez
 * halka atarak dokunmaya çağırır; kısayollarından biri açıkken o sayfanın ikonunu,
 * menü açıkken kapatma çarpısını gösterir.
 */
function HubButton({
  active,
  label,
  expanded,
  progress,
  onPress
}: {
  active: HubItem | null;
  label: string;
  expanded: boolean;
  progress: Animated.Value;
  onPress: () => void;
}) {
  const pulse = useRef(new Animated.Value(0)).current;
  const land = useRef(new Animated.Value(1)).current;
  const activeKey = active?.key ?? null;

  // Sayfa değişince içerik küçük bir sıçramayla yerine oturur.
  useEffect(() => {
    land.setValue(0.6);
    const animation = Animated.spring(land, { toValue: 1, useNativeDriver: native, speed: 14, bounciness: 10 });
    animation.start();
    return () => animation.stop();
  }, [activeKey, land]);

  useEffect(() => {
    if (activeKey) return;
    pulse.setValue(0);
    const animation = Animated.sequence([
      Animated.delay(900),
      Animated.loop(
        Animated.timing(pulse, { toValue: 1, duration: 1400, easing: Easing.out(Easing.quad), useNativeDriver: native }),
        { iterations: 2 }
      )
    ]);
    animation.start();
    return () => animation.stop();
  }, [activeKey, pulse]);

  const fade = (from: number, to: number) =>
    progress.interpolate({ inputRange: [0, 0.6], outputRange: [from, to], extrapolate: "clamp" });
  const ActiveIcon = active ? hubIcon(active) : null;

  return (
    <Pressable
      accessibilityLabel={expanded ? "Kısayolları kapat" : `${label}, kısayolları aç`}
      accessibilityRole="button"
      accessibilityState={{ expanded, selected: Boolean(active) }}
      hitSlop={6}
      onPress={onPress}
      style={({ pressed }) => [styles.hubStack, pressed && styles.hubPressed]}
    >
      <View style={styles.hubStack}>
        {!active && !expanded ? (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.hubPulse,
              {
                opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.7, 0] }),
                transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.45] }) }]
              }
            ]}
          />
        ) : null}
        <View
          style={[
            styles.hubCircle,
            platformShadow("0 8px 20px rgba(29, 78, 216,0.34)", {
              shadowColor: colors.primary,
              shadowOffset: { width: 0, height: 6 },
              shadowOpacity: 0.3,
              shadowRadius: 12,
              elevation: 10
            })
          ]}
        >
          <Animated.View style={[styles.hubFill, { opacity: fade(0, 1) }]} />
          <Animated.View style={[styles.hubLayer, { opacity: fade(1, 0), transform: [{ scale: land }] }]}>
            {ActiveIcon ? (
              <ActiveIcon color={colors.primary} size={28} strokeWidth={2.2} />
            ) : (
              <Image accessibilityIgnoresInvertColors resizeMode="contain" source={MARK} style={styles.hubMark} />
            )}
          </Animated.View>
          <Animated.View
            style={[
              styles.hubLayer,
              {
                opacity: progress.interpolate({ inputRange: [0.4, 1], outputRange: [0, 1], extrapolate: "clamp" }),
                transform: [{ rotate: progress.interpolate({ inputRange: [0, 1], outputRange: ["-90deg", "0deg"] }) }]
              }
            ]}
          >
            <X color="#ffffff" size={28} strokeWidth={2.8} />
          </Animated.View>
        </View>
      </View>
    </Pressable>
  );
}

/**
 * Kısayolların yay üzerindeki yeri: açılar (derece, 90 = tam üst), yatay ve dikey yarıçap.
 * Sayı azken yay dar tutulur ki kısayollar dağınık durmasın; beşte yay yukarı doğru uzar
 * (dikey yarıçap büyür), böylece her etiket alttaki komşu düğmenin üstünde biter.
 */
function fanLayout(count: number): { angles: number[]; rx: number; ry: number } {
  switch (count) {
    case 1:
      return { angles: [90], rx: 108, ry: 108 };
    case 2:
      return { angles: [113, 67], rx: 112, ry: 112 };
    case 3:
      return { angles: [135, 90, 45], rx: 114, ry: 118 };
    case 4:
      return { angles: [152, 112, 68, 28], rx: 122, ry: 158 };
    default:
      return { angles: Array.from({ length: count }, (_, i) => 156 - (132 * i) / (count - 1)), rx: 142, ry: 186 };
  }
}

function HubFan({
  anchor,
  items,
  activeKey,
  progress,
  onSelect
}: {
  anchor: { x: number; y: number };
  items: HubItem[];
  activeKey: string | null;
  progress: Animated.Value;
  onSelect: (item: HubItem) => void;
}) {
  const { angles, rx, ry } = fanLayout(items.length);

  return (
    <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      {items.map((item, i) => {
        const angle = (angles[i] * Math.PI) / 180;
        const dx = rx * Math.cos(angle);
        const dy = -ry * Math.sin(angle);
        // Sonraki kısayol biraz geç başlar; yay soldan sağa açılır.
        const start = i * 0.08;
        const along = (from: number, to: number) =>
          progress.interpolate({ inputRange: [start, 1], outputRange: [from, to], extrapolateLeft: "clamp" });
        const selected = item.key === activeKey;
        const assistant = item.kind === "assistant";
        const Icon = hubIcon(item);

        return (
          <Animated.View
            key={item.key}
            style={[
              styles.option,
              {
                left: anchor.x - OPTION_WIDTH / 2,
                top: anchor.y - OPTION_SIZE / 2,
                opacity: progress.interpolate({ inputRange: [start, start + 0.3], outputRange: [0, 1], extrapolate: "clamp" }),
                transform: [{ translateX: along(0, dx) }, { translateY: along(0, dy) }, { scale: along(0.3, 1) }]
              }
            ]}
          >
            <Pressable
              accessibilityLabel={item.label}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              onPress={() => onSelect(item)}
              style={({ pressed }) => [styles.optionPress, pressed && styles.optionPressed]}
            >
              <View style={[styles.optionCircle, assistant && styles.optionAssistant, selected && styles.optionSelected]}>
                {assistant ? (
                  <OgtaAiGlyph color="#ffffff" size={26} />
                ) : (
                  <Icon color={colors.primary} size={25} strokeWidth={2.1} />
                )}
              </View>
              <View style={styles.optionTag}>
                <Text adjustsFontSizeToFit minimumFontScale={0.85} numberOfLines={1} style={styles.optionLabel}>
                  {item.label}
                </Text>
              </View>
            </Pressable>
          </Animated.View>
        );
      })}
    </View>
  );
}

/**
 * Telefon alt çubuğu: iki sekme, ortada merkez düğme, iki sekme.
 * Merkez düğme, rolün en sık kullandığı sayfaları ve ogta.ai'yi yay şeklinde açar.
 */
export function OgtaRoleTabBar(props: Props) {
  const { state, descriptors, navigation, shell } = props;
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const assistant = useOptionalOgtaAi();
  const isTablet = useIsTablet();
  const showAssistant = shellHasAssistant(shell) && assistant !== null;

  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  // Kapanış animasyonu sürerken katman görünür kalır.
  const [layerShown, setLayerShown] = useState(false);
  const progress = useRef(new Animated.Value(0)).current;
  const [host, setHost] = useState({ width: 0, height: 0 });
  const lineX = useRef(new Animated.Value(-100)).current;
  const lineShown = useRef(false);

  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow", () => setKeyboardVisible(true));
    const hide = Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide", () => setKeyboardVisible(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  const openMenu = useCallback(() => {
    setLayerShown(true);
    setMenuOpen(true);
    progress.stopAnimation();
    Animated.timing(progress, { toValue: 1, duration: 360, easing: Easing.out(Easing.back(1.5)), useNativeDriver: native }).start();
  }, [progress]);

  const closeMenu = useCallback(() => {
    setMenuOpen(false);
    progress.stopAnimation();
    Animated.timing(progress, { toValue: 0, duration: 180, easing: Easing.in(Easing.quad), useNativeDriver: native }).start(({ finished }) => {
      if (finished) setLayerShown(false);
    });
  }, [progress]);

  // Android geri tuşu sayfadan çıkmadan önce menüyü kapatır.
  useEffect(() => {
    if (!menuOpen) return;
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      closeMenu();
      return true;
    });
    return () => subscription.remove();
  }, [menuOpen, closeMenu]);


  const bottomPad = tabBarBottomPad(insets.bottom);
  const barHeight = TAB_BAR_HEIGHT + bottomPad;
  const barWidth = host.width;
  const tabs = roleTabConfigs[shell];
  const focusedName = state.routes[state.index]?.name ?? "";
  const hubItems = getHubItems(shell).filter((item) => item.kind !== "assistant" || showAssistant);
  // Merkezdeki bir gizli sekme açıksa düğme o sayfanın ikonunu gösterir.
  const activeHub = hubItems.find((item) => item.kind === "tab" && item.key === focusedName) ?? null;
  const hasHub = hubItems.length > 0;

  // Yuvalar: iki sekme, (varsa) merkez, iki sekme.
  const slots = hasHub ? 5 : 4;
  const slotWidth = barWidth / slots;
  const cx = barWidth / 2;
  const visibleIndex = tabs.findIndex((tab) => tab.name === focusedName);
  const activeSlot = visibleIndex < 0 ? (activeHub && hasHub ? 2 : -1) : hasHub && visibleIndex >= 2 ? visibleIndex + 1 : visibleIndex;
  const lineTarget = activeSlot < 0 || !barWidth ? null : activeSlot * slotWidth + (slotWidth - LINE_W) / 2;
  // Yayın merkezi: düğmenin ortası (katman ekranı kapladığında da alt kenara göre sabit).
  const anchor = barWidth && hasHub ? { x: cx, y: host.height - barHeight + TAB_BAR_NOTCH_CY } : null;

  // Çizgi ilk seferde yerine oturur, sonra sekmeler arasında kayar.
  useEffect(() => {
    if (lineTarget === null) return;
    if (!lineShown.current) {
      lineShown.current = true;
      lineX.setValue(lineTarget);
      return;
    }
    const animation = Animated.spring(lineX, { toValue: lineTarget, useNativeDriver: native, speed: 16, bounciness: 6 });
    animation.start();
    return () => animation.stop();
  }, [lineTarget, lineX]);

  // Tablette gezinme yan menüdedir (RoleSidebar); klavye açıkken çubuk gizlenir.
  if (isTablet || keyboardVisible) return null;

  function goTab(name: string) {
    const route = state.routes.find((item) => item.name === name);
    if (!route) return;
    // Sohbet açıkken bir sekmeye basmak sohbeti kapatıp o sayfayı gösterir.
    assistant?.close();
    const event = navigation.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
    if (focusedName !== name && !event.defaultPrevented) navigation.navigate(route.name, route.params);
  }

  function selectHub(item: HubItem) {
    closeMenu();
    if (item.kind === "assistant") {
      assistant?.open();
    } else if (item.kind === "tab") {
      goTab(item.key);
    } else if (item.route) {
      assistant?.close();
      router.push(item.route as never);
    }
  }

  function renderTab(tab: TabConfig) {
    const route = state.routes.find((item) => item.name === tab.name);
    if (!route) return null;
    const label = descriptors[route.key]?.options.title ?? tab.title;
    return (
      <TabItem
        active={focusedName === tab.name}
        icon={TAB_ICON_COMPONENTS[tab.icon]}
        key={tab.name}
        label={label}
        onPress={() => {
          if (menuOpen) closeMenu();
          goTab(tab.name);
        }}
      />
    );
  }

  return (
    <View
      onLayout={(event) => {
        const { width, height } = event.nativeEvent.layout;
        setHost({ width, height });
      }}
      pointerEvents="box-none"
      style={[styles.host, layerShown && styles.hostOpen]}
    >
      {layerShown ? (
        <Animated.View style={[StyleSheet.absoluteFill, styles.scrim, { opacity: progress.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: "clamp" }) }]}>
          <Pressable accessibilityLabel="Kısayolları kapat" accessibilityRole="button" onPress={closeMenu} style={StyleSheet.absoluteFill} />
        </Animated.View>
      ) : null}

      {/* Kapsayıcıda gölge yok: gölge dikdörtgen çizilip köşelerde ve çentikte gri bir alan bırakıyordu. */}
      <View style={[styles.bar, { height: barHeight }]}>
        {barWidth > 0 ? (
          <Svg height={barHeight} pointerEvents="none" style={styles.barShape} width={barWidth}>
            <Path
              d={hasHub ? barPath(barWidth, barHeight + 2, cx) : barPath(barWidth, barHeight + 2, -200)}
              fill={colors.surface}
              stroke={colors.border}
              strokeWidth={1}
            />
          </Svg>
        ) : null}

        <View style={styles.row}>
          {tabs.slice(0, 2).map(renderTab)}
          {hasHub ? (
            <View style={styles.hubSlot}>
              {/* Boştayken yazı yok; yalnızca bir kısayol sayfası açıkken adı görünür. */}
              {activeHub ? (
                <Text numberOfLines={1} style={[styles.label, styles.hubLabel, styles.labelActive]}>
                  {activeHub.label}
                </Text>
              ) : null}
            </View>
          ) : null}
          {tabs.slice(2, 4).map(renderTab)}
          {lineTarget !== null ? (
            <Animated.View pointerEvents="none" style={[styles.line, { transform: [{ translateX: lineX }] }]} />
          ) : null}
        </View>

        {hasHub && barWidth > 0 ? (
          <View pointerEvents="box-none" style={[styles.hubHost, { left: cx - HUB_SIZE / 2 }]}>
            <HubButton
              active={activeHub}
              expanded={menuOpen}
              label={activeHub ? activeHub.label : "Kısayollar"}
              onPress={menuOpen ? closeMenu : openMenu}
              progress={progress}
            />
          </View>
        ) : null}
      </View>

      {layerShown && anchor ? (
        <HubFan activeKey={activeHub?.key ?? null} anchor={anchor} items={hubItems} onSelect={selectHub} progress={progress} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  host: { position: "absolute", left: 0, right: 0, bottom: 0 },
  // Menü açıkken katman tüm ekranı kaplar; karartma ve kısayollar dokunuşları alır.
  hostOpen: { top: 0, justifyContent: "flex-end" },
  scrim: { backgroundColor: "rgba(10, 16, 34, 0.62)" },
  bar: { width: "100%" },
  barShape: { position: "absolute", left: 0, top: 0 },
  row: { height: TAB_BAR_HEIGHT, flexDirection: "row", paddingTop: 2 },
  item: { flex: 1, alignItems: "center", justifyContent: "center", gap: 4 },
  itemPressed: { opacity: 0.6 },
  label: { fontSize: 10.5, fontWeight: "500", color: MUTED },
  labelActive: { color: colors.accent, fontWeight: "600" },
  line: {
    position: "absolute",
    left: 0,
    top: 0,
    width: LINE_W,
    height: 3,
    borderBottomLeftRadius: 2,
    borderBottomRightRadius: 2,
    backgroundColor: colors.accent
  },
  hubSlot: { flex: 1, alignItems: "center", justifyContent: "flex-end", paddingBottom: 2 },
  hubLabel: { fontWeight: "600" },
  // Düğme çentiğin içinde durur: merkezi çubuğun üst kenarından TAB_BAR_NOTCH_CY kadar aşağıdadır.
  hubHost: { position: "absolute", top: TAB_BAR_NOTCH_CY - HUB_SIZE / 2 },
  hubStack: { width: HUB_SIZE, height: HUB_SIZE },
  hubPressed: { opacity: 0.9 },
  hubPulse: {
    position: "absolute",
    top: 0,
    left: 0,
    width: HUB_SIZE,
    height: HUB_SIZE,
    borderRadius: HUB_SIZE / 2,
    borderWidth: 2,
    borderColor: colors.primary
  },
  // Simge kendi renkleriyle, her temada beyaz diskin içinde durur.
  hubCircle: {
    width: HUB_SIZE,
    height: HUB_SIZE,
    borderRadius: HUB_SIZE / 2,
    borderWidth: RING_W,
    borderColor: colors.primary,
    backgroundColor: "#ffffff",
    justifyContent: "center",
    alignItems: "center"
  },
  hubFill: {
    position: "absolute",
    top: -RING_W,
    left: -RING_W,
    right: -RING_W,
    bottom: -RING_W,
    borderRadius: HUB_SIZE / 2,
    backgroundColor: colors.primary
  },
  hubLayer: { position: "absolute", justifyContent: "center", alignItems: "center" },
  hubMark: { width: 34, height: 40 },
  option: { position: "absolute", width: OPTION_WIDTH, alignItems: "center", overflow: "visible" },
  optionPress: { alignItems: "center", gap: 5 },
  optionPressed: { opacity: 0.8 },
  optionCircle: {
    width: OPTION_SIZE,
    height: OPTION_SIZE,
    borderRadius: OPTION_SIZE / 2,
    borderWidth: 2,
    borderColor: colors.primary,
    backgroundColor: "#ffffff",
    justifyContent: "center",
    alignItems: "center"
  },
  optionAssistant: { backgroundColor: "#172554", borderColor: "#8db1ff" },
  optionSelected: { backgroundColor: "#e7efff" },
  // Yazı koyu zemine değil kendi beyaz etiketine yazılır; arkadaki sayfa ne olursa olsun okunur.
  // Etiket düğmeden geniş olabilir ("Etüt & kulüp"); web'de yazı küçültme çalışmadığı için kesilmesin.
  optionTag: { maxWidth: OPTION_WIDTH + 24, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: "#ffffff" },
  optionLabel: { color: "#111a33", fontSize: 12, lineHeight: 16, fontWeight: "700" }
});
