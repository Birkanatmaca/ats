import { RefreshControl, StyleSheet, Text, View, type ViewProps } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { tabBarClearance } from "@/shared/navigation/tabBarMetrics";
import { CONTENT_MAX_WIDTH, useResponsiveLayout } from "@/shared/ui/useResponsiveLayout";
import { colors } from "@/shared/theme/colors";
import { useScreenStatusBar } from "@/shared/ui/statusBar";

type ScreenProps = ViewProps & {
  title?: string;
  subtitle?: string;
  refreshing?: boolean;
  onRefresh?: () => void;
  /** Tab bar olan ekranlar vs stack detay ekranlari */
  layout?: "tab" | "stack";
  /** Safe area ustune ek bosluk (hero kartlar icin) */
  topInsetExtra?: number;
  /** Tablet/geniş ekranda içeriği ortalayıp bu genişlikle sınırlar */
  contentMaxWidth?: number;
  children: React.ReactNode;
};

export function Screen({
  title,
  subtitle,
  refreshing,
  onRefresh,
  layout = "tab",
  topInsetExtra = 0,
  contentMaxWidth,
  children,
  style,
  ...rest
}: ScreenProps) {
  const insets = useSafeAreaInsets();
  useScreenStatusBar("content");
  const { isTablet, gutter } = useResponsiveLayout();
  const bottomPadding =
    layout === "stack" || isTablet ? insets.bottom + (isTablet ? 28 : 20) : tabBarClearance(insets.bottom) + 8;
  // Tablette içerik her zaman ortalanır ve genişliği sınırlanır; satırlar ekran boyunca uzamaz.
  const maxWidth = contentMaxWidth ?? (isTablet ? CONTENT_MAX_WIDTH : undefined);

  return (
    // Klavye açılınca odaklı metin alanı klavyenin üstüne kaydırılır.
    <KeyboardAwareScrollView
      bottomOffset={28}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={[
        styles.scroll,
        maxWidth ? { width: "100%", maxWidth, alignSelf: "center" } : null,
        {
          paddingHorizontal: gutter,
          gap: isTablet ? 16 : 12,
          paddingTop: insets.top + (isTablet ? 20 : 12) + topInsetExtra,
          paddingBottom: bottomPadding
        }
      ]}
      refreshControl={
        onRefresh ? <RefreshControl refreshing={Boolean(refreshing)} onRefresh={onRefresh} tintColor={colors.accent} /> : undefined
      }
      style={[styles.root, style]}
      {...rest}
    >
      {title ? (
        <View style={styles.header}>
          <Text style={styles.title}>{title}</Text>
          {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
        </View>
      ) : null}
      {children}
    </KeyboardAwareScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  scroll: { paddingHorizontal: 16, gap: 12 },
  header: { marginBottom: 4, gap: 4 },
  title: { fontSize: 24, fontWeight: "600", color: colors.text },
  subtitle: { fontSize: 14, color: colors.textMuted }
});
