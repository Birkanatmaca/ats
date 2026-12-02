import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { LinearGradient } from "expo-linear-gradient";
import { useRef, useState, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react-native";
import { Animated, Platform, Pressable, RefreshControl, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { tabBarClearance } from "@/shared/navigation/tabBarMetrics";
import { colors } from "@/shared/theme/colors";
import { useScreenStatusBar } from "@/shared/ui/statusBar";
import { CONTENT_MAX_WIDTH, useResponsiveLayout } from "@/shared/ui/useResponsiveLayout";

/** Klavye açılınca odaklı alanı görünür tutan, Animated ile sürülebilen kaydırma alanı. */
const AnimatedKeyboardScroll = Animated.createAnimatedComponent(KeyboardAwareScrollView);

const native = Platform.OS !== "web";
/** Üst bölüm: logodaki turuncu; aşağı doğru çok hafif derinleşir. */
const LOGO_ORANGE = "#fc3e1e";
/** Çerçeveler için açık, rakamlar için koyu turuncu tonu. */
const ORANGE_LIGHT = "#ffc3b0";
const ORANGE_DEEP = "#d9300f";
/** Zemin: yukarıda açık, aşağıda koyu turuncu. */
const HEADER_COLORS = ["#ff6f4a", LOGO_ORANGE, "#e0310f"] as const;
const SHEET_RADIUS = 30;

export type HomeSheetStat = { label: string; value: string; alert?: boolean };

/** Turuncu bölümün sağ üstündeki yuvarlak kısayol (ör. bildirimler). */
export type HomeSheetAction = {
  key: string;
  /** Ekran okuyucu etiketi. */
  label: string;
  icon: LucideIcon;
  /** Sıfırdan büyükse ikonun köşesinde sayı rozeti görünür. */
  badge?: number;
  onPress: () => void;
};

const ACTION_SIZE = 42;
const ACTION_GAP = 8;

type Props = {
  /** Selamlamanın üstündeki küçük satır (ör. tarih). */
  eyebrow?: string;
  /** "Merhaba, Ayşe" */
  title: string;
  subtitle?: string;
  /** Selamlamanın solunda gösterilecek öğe (ör. avatar). */
  leading?: ReactNode;
  /** Turuncu bölümde, selamlamanın altında duran kısa özet rakamları. */
  stats?: HomeSheetStat[];
  /** Sağ üstte duran ikon düğmeleri; varsa tarih satırı onlarla aynı hizaya çıkar. */
  actions?: HomeSheetAction[];
  refreshing?: boolean;
  onRefresh?: () => void;
  children: ReactNode;
};

/**
 * "Genel" ekranlarının düzeni (bankacılık uygulamalarındaki gibi):
 * üstte turuncu zeminde selamlama durur; altındaki beyaz alan yuvarlak köşeleriyle
 * turuncunun üstüne oturur ve kaydırıldıkça yukarı çıkıp selamlamayı örter.
 * Tüm kartlar beyaz alanın içindedir.
 */
export function HomeSheet({ eyebrow, title, subtitle, leading, stats, actions, refreshing, onRefresh, children }: Props) {
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const { isTablet, gutter } = useResponsiveLayout();
  const scrollY = useRef(new Animated.Value(0)).current;
  // Köşe yarıçapı yerel sürücüyle canlandırılamaz; kaydırma dinlenip ayrı bir değerle sürülür.
  const radius = useRef(new Animated.Value(SHEET_RADIUS)).current;
  const [headerHeight, setHeaderHeight] = useState(isTablet ? 210 : 230);
  // Beyaz alan tam açıldığında durum çubuğu koyu yazıya döner.
  const [expanded, setExpanded] = useState(false);
  // Tam açık konum: beyaz alanın üst kenarı durum çubuğunun hemen altına gelir.
  const expandedOffset = Math.max(headerHeight - insets.top, 1);
  const hasActions = Boolean(actions && actions.length > 0);
  const headerPaddingTop = insets.top + (isTablet ? 26 : hasActions ? 10 : 18);
  const actionsWidth = hasActions ? actions!.length * ACTION_SIZE + (actions!.length - 1) * ACTION_GAP : 0;
  useScreenStatusBar(expanded ? "content" : "brand");

  const bottomPadding = isTablet ? insets.bottom + 28 : tabBarClearance(insets.bottom) + 12;
  // Beyaz alan yukarı çıktıkça selamlama solar ve hafifçe geride kalır.
  const fade = scrollY.interpolate({ inputRange: [0, headerHeight * 0.7], outputRange: [1, 0], extrapolate: "clamp" });
  const drift = scrollY.interpolate({ inputRange: [0, headerHeight], outputRange: [0, -headerHeight * 0.22], extrapolate: "clamp" });
  // Kart tam yukarı oturduğunda durum çubuğunun arkası da beyaza döner.
  const capOpacity = scrollY.interpolate({
    inputRange: [Math.max(expandedOffset - 14, 0), expandedOffset],
    outputRange: [0, 1],
    extrapolate: "clamp"
  });
  const shrink = scrollY.interpolate({ inputRange: [-120, 0, headerHeight], outputRange: [1.06, 1, 0.94], extrapolate: "clamp" });

  return (
    <View style={styles.root}>
      <LinearGradient colors={[...HEADER_COLORS]} end={{ x: 0.5, y: 1 }} start={{ x: 0.5, y: 0 }} locations={[0, 0.3, 1]} style={StyleSheet.absoluteFill} />

      <Animated.View
        onLayout={(event) => setHeaderHeight(event.nativeEvent.layout.height)}
        pointerEvents="box-none"
        style={[
          styles.header,
          { paddingTop: headerPaddingTop, paddingHorizontal: gutter + 4, opacity: fade, transform: [{ translateY: drift }, { scale: shrink }] }
        ]}
      >
        <View style={[styles.headerInner, isTablet && styles.headerInnerTablet]}>
          {hasActions ? (
            // Düğmeler kaydırma alanının üstünde ayrıca çizilir (aşağıda); burada yalnızca yerleri ayrılır.
            <View style={styles.topRow}>
              {eyebrow ? (
                <Text numberOfLines={1} style={[styles.eyebrow, styles.topRowEyebrow]}>
                  {eyebrow}
                </Text>
              ) : (
                <View style={styles.topRowEyebrow} />
              )}
              <View style={{ width: actionsWidth }} />
            </View>
          ) : null}
          <View style={styles.greetingRow}>
            {leading}
            <View style={styles.greetingCopy}>
              {eyebrow && !hasActions ? <Text style={styles.eyebrow}>{eyebrow}</Text> : null}
              <Text accessibilityRole="header" numberOfLines={2} style={[styles.title, isTablet && styles.titleTablet]}>
                {title}
              </Text>
              {subtitle ? (
                <Text numberOfLines={2} style={styles.subtitle}>
                  {subtitle}
                </Text>
              ) : null}
            </View>
          </View>
          {stats && stats.length > 0 ? (
            <View style={styles.stats}>
              {stats.map((stat) => (
                <View key={stat.label} style={[styles.stat, stats.length > 3 && !isTablet && styles.statCompact]}>
                  <View style={styles.statValueRow}>
                    <Text adjustsFontSizeToFit minimumFontScale={0.7} numberOfLines={1} style={styles.statValue}>
                      {stat.value}
                    </Text>
                    {stat.alert ? <View style={styles.statDot} /> : null}
                  </View>
                  <Text adjustsFontSizeToFit minimumFontScale={0.85} numberOfLines={1} style={styles.statLabel}>
                    {stat.label}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}
        </View>
      </Animated.View>

      <Animated.View pointerEvents="none" style={[styles.cap, { height: insets.top, opacity: capOpacity }]} />

      <AnimatedKeyboardScroll
        bottomOffset={28}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingTop: headerHeight }}
        // Tek kaydırışta iki konumdan birine oturur: selamlama açık ya da beyaz alan tam ekran.
        // Tam açıldıktan sonra içerik serbestçe kayar.
        decelerationRate="fast"
        snapToEnd={false}
        snapToOffsets={[0, expandedOffset]}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], {
          useNativeDriver: native,
          listener: (event: { nativeEvent: { contentOffset: { y: number } } }) => {
            const y = event.nativeEvent.contentOffset.y;
            // Beyaz alan yukarı yaklaştıkça kendi köşeleri düzleşir; tam yukarıda köşe kalmaz.
            radius.setValue(Math.max(0, Math.min(SHEET_RADIUS, expandedOffset - y)));
            const next = y >= expandedOffset - 12;
            setExpanded((current) => (current === next ? current : next));
          }
        })}
        refreshControl={
          onRefresh ? (
            <RefreshControl
              colors={[LOGO_ORANGE]}
              progressViewOffset={headerHeight}
              refreshing={Boolean(refreshing)}
              tintColor="#ffffff"
              onRefresh={onRefresh}
            />
          ) : undefined
        }
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        style={styles.scroll}
      >
        <Animated.View
          style={[
            styles.sheet,
            { minHeight: windowHeight - insets.top, paddingBottom: bottomPadding, borderTopLeftRadius: radius, borderTopRightRadius: radius }
          ]}
        >
          <View pointerEvents="none" style={styles.sheetTail} />
          <View style={styles.grabber} />
          <View style={[styles.content, { paddingHorizontal: gutter, gap: isTablet ? 16 : 12 }, isTablet && styles.contentTablet]}>
            {children}
          </View>
        </Animated.View>
      </AnimatedKeyboardScroll>

      {hasActions ? (
        // Selamlama kaydırma alanının arkasında kaldığı için dokunulabilir düğmeler en üstte çizilir.
        <Animated.View
          pointerEvents={expanded ? "none" : "box-none"}
          style={[styles.actions, { top: headerPaddingTop, right: gutter + 4, opacity: fade }]}
        >
          {actions!.map(({ key, label, icon: Icon, badge, onPress }) => {
            const count = badge ?? 0;
            return (
              <Pressable
                key={key}
                accessibilityLabel={count > 0 ? `${label}, ${count} okunmamış` : label}
                accessibilityRole="button"
                hitSlop={4}
                onPress={onPress}
                style={({ pressed }) => [styles.action, pressed && styles.actionPressed]}
              >
                <Icon color="#ffffff" size={21} strokeWidth={2.1} />
                {count > 0 ? (
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>{count > 9 ? "9+" : count}</Text>
                  </View>
                ) : null}
              </Pressable>
            );
          })}
        </Animated.View>
      ) : null}
    </View>
  );
}

/** Turuncu bölümde selamlamanın solunda duran, açık turuncu çerçeveli baş harfli avatar. */
export function HomeSheetAvatar({ name }: { name: string }) {
  const initials = name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toLocaleUpperCase("tr-TR") ?? "")
    .join("");
  return (
    <View style={styles.avatar}>
      <Text style={styles.avatarText}>{initials || "?"}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#ff6f4a" },
  // Beyaz alanın altına eklenen uzantı: en alta gelip yukarı çekince turuncu görünmez.
  sheetTail: { position: "absolute", left: 0, right: 0, bottom: -900, height: 900, backgroundColor: colors.background },
  cap: { position: "absolute", top: 0, left: 0, right: 0, backgroundColor: colors.background },
  header: { position: "absolute", top: 0, left: 0, right: 0, paddingBottom: 26 },
  headerInner: { width: "100%", gap: 14 },
  headerInnerTablet: { maxWidth: CONTENT_MAX_WIDTH - 48, alignSelf: "center" },
  topRow: { flexDirection: "row", alignItems: "center", gap: 12, height: ACTION_SIZE },
  topRowEyebrow: { flex: 1 },
  actions: { position: "absolute", flexDirection: "row", gap: ACTION_GAP },
  action: {
    width: ACTION_SIZE,
    height: ACTION_SIZE,
    borderRadius: ACTION_SIZE / 2,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.2)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.32)"
  },
  actionPressed: { backgroundColor: "rgba(255,255,255,0.34)" },
  badge: {
    position: "absolute",
    top: -4,
    right: -4,
    minWidth: 20,
    height: 20,
    paddingHorizontal: 5,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#ffffff",
    borderWidth: 1.5,
    borderColor: LOGO_ORANGE
  },
  badgeText: { fontSize: 11, lineHeight: 14, fontWeight: "700", color: ORANGE_DEEP },
  greetingRow: { flexDirection: "row", alignItems: "center", gap: 14 },
  greetingCopy: { flex: 1, minWidth: 0, gap: 4 },
  eyebrow: { fontSize: 12, fontWeight: "600", color: "rgba(255,255,255,0.86)", letterSpacing: 0.6, textTransform: "uppercase" },
  title: { fontSize: 30, lineHeight: 36, fontWeight: "700", color: "#ffffff", letterSpacing: -0.6 },
  titleTablet: { fontSize: 36, lineHeight: 42 },
  subtitle: { fontSize: 15, lineHeight: 20, color: "rgba(255,255,255,0.92)" },
  stats: { flexDirection: "row", gap: 8 },
  stat: {
    flex: 1,
    minWidth: 0,
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: 16,
    backgroundColor: "#ffffff",
    borderWidth: 2,
    borderColor: ORANGE_LIGHT,
    gap: 2
  },
  statCompact: { paddingHorizontal: 9 },
  statValueRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  statValue: { fontSize: 22, fontWeight: "700", color: ORANGE_DEEP, letterSpacing: -0.4 },
  statDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: LOGO_ORANGE },
  statLabel: { fontSize: 11.5, fontWeight: "600", color: "#46506a" },
  avatar: {
    width: 68,
    height: 68,
    borderRadius: 34,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#ffffff",
    borderWidth: 3,
    borderColor: ORANGE_LIGHT
  },
  avatarText: { color: ORANGE_DEEP, fontSize: 23, fontWeight: "700" },
  scroll: { flex: 1 },
  sheet: {
    backgroundColor: colors.background,
    paddingTop: 10
  },
  grabber: { alignSelf: "center", width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border, marginBottom: 14 },
  content: { width: "100%" },
  contentTablet: { maxWidth: CONTENT_MAX_WIDTH, alignSelf: "center" }
});
