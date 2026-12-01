import { ChevronRight, type LucideIcon } from "lucide-react-native";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View, type ViewStyle } from "react-native";
import { colors, radius } from "@/shared/theme/colors";

type Props = {
  icon: LucideIcon;
  title: string;
  /** Başlığın sağındaki bağlantı (ör. "Tümü") */
  actionLabel?: string;
  onAction?: () => void;
  tone?: { fg: string; bg: string };
  style?: ViewStyle;
  children: ReactNode;
};

export function StudentSectionCard({ icon: Icon, title, actionLabel, onAction, tone, style, children }: Props) {
  const fg = tone?.fg ?? colors.primary;
  const bg = tone?.bg ?? colors.primarySoft;
  return (
    <View style={[styles.card, style]}>
      <View style={styles.head}>
        <View style={[styles.iconWrap, { backgroundColor: bg }]}>
          <Icon color={fg} size={18} strokeWidth={2.3} />
        </View>
        <Text numberOfLines={1} style={styles.title}>
          {title}
        </Text>
        {onAction ? (
          <Pressable
            accessibilityLabel={`${title}: ${actionLabel ?? "Tümü"}`}
            accessibilityRole="button"
            hitSlop={8}
            onPress={onAction}
            style={({ pressed }) => [styles.action, pressed && styles.pressed]}
          >
            <Text style={styles.actionText}>{actionLabel ?? "Tümü"}</Text>
            <ChevronRight color={colors.primary} size={16} strokeWidth={2.4} />
          </Pressable>
        ) : null}
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    gap: 12
  },
  head: { flexDirection: "row", alignItems: "center", gap: 10 },
  iconWrap: { width: 36, height: 36, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  title: { flex: 1, fontSize: 17, fontWeight: "600", color: colors.text, letterSpacing: -0.2 },
  action: { flexDirection: "row", alignItems: "center", gap: 2, minHeight: 44, paddingLeft: 8 },
  actionText: { fontSize: 13, fontWeight: "600", color: colors.primary },
  pressed: { opacity: 0.7 }
});
