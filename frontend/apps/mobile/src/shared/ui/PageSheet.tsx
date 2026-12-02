import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { LinearGradient } from "expo-linear-gradient";
import { useRef, useState, type ReactNode } from "react";
import { useRouter } from "expo-router";
import { ChevronLeft } from "lucide-react-native";
import { Animated, Platform, Pressable, RefreshControl, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { tabBarClearance } from "@/shared/navigation/tabBarMetrics";
import { colors } from "@/shared/theme/colors";
import { useScreenStatusBar } from "@/shared/ui/statusBar";
import { CONTENT_MAX_WIDTH, useResponsiveLayout } from "@/shared/ui/useResponsiveLayout";

/** Klavye açılınca odaklı alanı görünür tutan, Animated ile sürülebilen kaydırma alanı. */
const AnimatedKeyboardScroll = Animated.createAnimatedComponent(KeyboardAwareScrollView);

const TONES = {
  /** Logodaki mavi: yukarıda açık, aşağıda koyu. */
  blue: ["#2b63e6", "#0f4bd0", "#003cb8"],
  /** Genel ekranıyla aynı turuncu. */
  orange: ["#ff6f4a", "#fc3e1e", "#e0310f"]
} as const;
const SHEET_RADIUS = 30;
const native = Platform.OS !== "web";

type Props = {
  title: string;
  subtitle?: string;
  /** Başlığın sağında duran öğe (ör. görünüm seçici). */
  trailing?: ReactNode;
  /**
   * Başlığın altında, renkli alanda duran dokunulabilir içerik (ör. gün şeridi).
   * Beyaz alan yukarı kaydırılınca yalnızca bu bölüm kaybolur; başlık satırı yerinde kalır.
   */
  header?: ReactNode;
  tone?: keyof typeof TONES;
  /** Tab bar olan ekranlar vs. yığın (ayrıntı) ekranları. Yığın ekranlarında geri düğmesi çıkar. */
  layout?: "tab" | "stack";
  refreshing?: boolean;
  onRefresh?: () => void;
  children: ReactNode;
};

/**
 * İç sayfaların düzeni: üstte renkli alan, altında yuvarlak köşeli beyaz alan ve kartlar.
 * Başlık satırı ve altındaki bölüm (header) yerinde durur. Beyaz alan tek kaydırışta yukarı
 * çıkıp bu bölümün üstünü örter; sonrasında içerik serbestçe kayar.
 */
export function PageSheet({
  title,
  subtitle,
  trailing,
  header,
  tone = "blue",
  layout = "tab",
  refreshing,
  onRefresh,
  children
}: Props) {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { height: windowHeight } = useWindowDimensions();
  const { isTablet, gutter } = useResponsiveLayout();
  const palette = TONES[tone];
  // Renkli başlık satırı hep yukarıda durur; simgeler beyaz kalır.
  useScreenStatusBar("brand");
  const [barHeight, setBarHeight] = useState(insets.top + 78);
  const [extraHeight, setExtraHeight] = useState(0);
  const scrollY = useRef(new Animated.Value(0)).current;
  // Köşe yarıçapı yerel sürücüyle canlandırılamaz; kaydırma dinlenip ayrı bir değerle sürülür.
  const radius = useRef(new Animated.Value(SHEET_RADIUS)).current;
  const extraRef = useRef(0);
  extraRef.current = extraHeight;
  const bottomPadding = layout === "stack" || isTablet ? insets.bottom + 28 : tabBarClearance(insets.bottom) + 12;
  const hold = scrollY.interpolate({
    inputRange: [0, Math.max(extraHeight, 1)],
    outputRange: [0, Math.max(extraHeight, 1)],
    extrapolateLeft: "extend",
    extrapolateRight: "clamp"
  });
  const gradient = (
    <LinearGradient
      colors={[...palette]}
      end={{ x: 0.5, y: 1 }}
      locations={[0, 0.3, 1]}
      start={{ x: 0.5, y: 0 }}
      style={[styles.gradient, { height: windowHeight }]}
    />
  );

  return (
    <View style={[styles.root, { backgroundColor: palette[2] }]}>
      {gradient}

      <AnimatedKeyboardScroll
        bottomOffset={28}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingTop: barHeight }}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], {
          useNativeDriver: native,
          listener: (event: { nativeEvent: { contentOffset: { y: number } } }) => {
            // Beyaz alan başlığa yaklaştıkça köşeleri düzleşir; tam yukarıda köşe kalmaz.
            const left = extraRef.current - event.nativeEvent.contentOffset.y;
            radius.setValue(Math.max(0, Math.min(SHEET_RADIUS, left)));
          }
        })}
        scrollEventThrottle={16}
        // Tek kaydırışta ya gün şeridi açık ya da beyaz alan başlığın hemen altında durur.
        decelerationRate={header ? "fast" : "normal"}
        refreshControl={
          onRefresh ? (
            <RefreshControl
              colors={[palette[1]]}
              progressViewOffset={barHeight}
              refreshing={Boolean(refreshing)}
              tintColor="#ffffff"
              onRefresh={onRefresh}
            />
          ) : undefined
        }
        showsVerticalScrollIndicator={false}
        snapToEnd={false}
        snapToOffsets={header && extraHeight > 0 ? [0, extraHeight] : undefined}
        style={styles.scroll}
      >
        {header ? (
          // Kaydırma kadar aşağı itilir: bölüm yerinde durur, beyaz alan üstüne kayıp onu örter.
          // Kaydırma içeriğinde kaldığı için içindeki düğmeler dokunulabilir.
          <Animated.View
            onLayout={(event) => setExtraHeight(event.nativeEvent.layout.height)}
            style={[styles.extra, { paddingHorizontal: gutter + 4, transform: [{ translateY: hold }] }]}
          >
            <View style={[styles.inner, isTablet && styles.innerTablet]}>{header}</View>
          </Animated.View>
        ) : null}

        <Animated.View
          style={[
            styles.sheet,
            { minHeight: windowHeight - barHeight, paddingBottom: bottomPadding, borderTopLeftRadius: radius, borderTopRightRadius: radius }
          ]}
        >
          {/* En alta gelip yukarı çekince renkli zemin görünmesin. */}
          <View pointerEvents="none" style={styles.sheetTail} />
          <View style={styles.grabber} />
          <View style={[styles.content, { paddingHorizontal: gutter, gap: isTablet ? 16 : 12 }, isTablet && styles.contentTablet]}>
            {children}
          </View>
        </Animated.View>
      </AnimatedKeyboardScroll>

      {/* Sabit başlık satırı: arkasındaki zeminle aynı gradyanı çizer, altından geçen içeriği örter. */}
      <View
        onLayout={(event) => setBarHeight(event.nativeEvent.layout.height)}
        style={[styles.bar, { paddingTop: insets.top + (isTablet ? 22 : 12), paddingHorizontal: gutter + 4 }]}
      >
        <View pointerEvents="none" style={styles.barBackground}>
          {gradient}
        </View>
        <View style={[styles.inner, styles.titleRow, isTablet && styles.innerTablet]}>
          {layout === "stack" ? (
            <Pressable
              accessibilityLabel="Geri dön"
              accessibilityRole="button"
              hitSlop={8}
              onPress={() => router.back()}
              style={({ pressed }) => [styles.back, pressed && styles.backPressed]}
            >
              <ChevronLeft color="#ffffff" size={22} strokeWidth={2.4} />
            </Pressable>
          ) : null}
          <View style={styles.titleCopy}>
            <Text accessibilityRole="header" numberOfLines={1} style={styles.title}>
              {title}
            </Text>
            {subtitle ? (
              <Text numberOfLines={1} style={styles.subtitle}>
                {subtitle}
              </Text>
            ) : null}
          </View>
          {trailing}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  gradient: { position: "absolute", top: 0, left: 0, right: 0 },
  scroll: { flex: 1 },
  bar: { position: "absolute", top: 0, left: 0, right: 0, paddingBottom: 14, overflow: "hidden" },
  barBackground: { ...StyleSheet.absoluteFillObject, overflow: "hidden" },
  inner: { width: "100%" },
  innerTablet: { maxWidth: CONTENT_MAX_WIDTH - 48, alignSelf: "center" },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  back: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.18)"
  },
  backPressed: { opacity: 0.7 },
  titleCopy: { flex: 1, minWidth: 0, gap: 2 },
  title: { fontSize: 26, lineHeight: 32, fontWeight: "700", color: "#ffffff", letterSpacing: -0.5 },
  subtitle: { fontSize: 13.5, color: "rgba(255,255,255,0.9)" },
  extra: { paddingTop: 4, paddingBottom: 20 },
  sheet: {
    backgroundColor: colors.background,
    paddingTop: 10
  },
  grabber: { alignSelf: "center", width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border, marginBottom: 14 },
  sheetTail: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: Platform.OS === "web" ? 0 : -900,
    height: Platform.OS === "web" ? 0 : 900,
    backgroundColor: colors.background
  },
  content: { width: "100%" },
  contentTablet: { maxWidth: CONTENT_MAX_WIDTH, alignSelf: "center" }
});
