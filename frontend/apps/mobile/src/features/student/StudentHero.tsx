import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { colors, radius } from "@/shared/theme/colors";
import { platformShadow } from "@/shared/ui/platformShadow";

type Props = {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  /** Zemin ve ışıltı renkleri; verilmezse öğrenci kimliği (mor + mercan) kullanılır. */
  tone?: { bg: string; blob: string; blobSmall: string; shadow: string };
  /** Başlığın solunda gösterilecek öğe (ör. avatar). */
  leading?: ReactNode;
  children?: ReactNode;
};

/** Okul yaşamı (yemek, etüt, kulüp) ekranları: sıcak turuncu. */
export const lifeHeroTone = { bg: "#c2410c", blob: "#ea580c", blobSmall: "#fbbf24", shadow: "#9a3412" } as const;

/** Veli kabuğunun kimliği: deniz yeşili zemin, sıcak sarı ışıltı. */
export const guardianHeroTone = { bg: "#0f766e", blob: "#17a398", blobSmall: "#f59e0b", shadow: "#0f766e" } as const;

/** Öğrenci kabuğunun kimlik öğesi: mor zeminli, mercan ışıltılı başlık kartı (web ile aynı dil). */
export function StudentHero({ eyebrow, title, subtitle, tone, leading, children }: Props) {
  return (
    <View
      style={[
        styles.hero,
        tone ? { backgroundColor: tone.bg } : null,
        platformShadow(tone ? "0 14px 28px rgba(15,118,110,0.26)" : "0 14px 28px rgba(30, 64, 175,0.28)", {
          shadowColor: tone?.shadow ?? colors.primaryDark,
          shadowOffset: { width: 0, height: 10 },
          shadowOpacity: 0.28,
          shadowRadius: 18,
          elevation: 6
        })
      ]}
    >
      <View pointerEvents="none" style={[styles.blobLarge, tone ? { backgroundColor: tone.blob } : null]} />
      <View pointerEvents="none" style={[styles.blobSmall, tone ? { backgroundColor: tone.blobSmall } : null]} />
      <View style={styles.headRow}>
        {leading}
        <View style={styles.headCopy}>
          {eyebrow ? <Text style={styles.eyebrow}>{eyebrow}</Text> : null}
          <Text accessibilityRole="header" numberOfLines={2} style={styles.title}>
            {title}
          </Text>
          {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
        </View>
      </View>
      {children ? <View style={styles.children}>{children}</View> : null}
    </View>
  );
}

/** Hero içindeki beyaz istatistik kutusu. */
export function StudentHeroStat({ value, label, tone }: { value: string; label: string; tone?: string }) {
  return (
    <View style={styles.stat}>
      <Text numberOfLines={1} style={[styles.statValue, tone ? { color: tone } : null]}>
        {value}
      </Text>
      <Text numberOfLines={1} style={styles.statLabel}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: {
    backgroundColor: colors.primary,
    borderRadius: radius.xl,
    padding: 20,
    gap: 4,
    overflow: "hidden"
  },
  blobLarge: {
    position: "absolute",
    top: -70,
    right: -50,
    width: 200,
    height: 200,
    borderRadius: 100,
    backgroundColor: colors.coral,
    opacity: 0.85
  },
  blobSmall: {
    position: "absolute",
    bottom: -40,
    right: 70,
    width: 110,
    height: 110,
    borderRadius: 55,
    backgroundColor: colors.primaryLight,
    opacity: 0.6
  },
  headRow: { flexDirection: "row", alignItems: "center", gap: 14 },
  headCopy: { flex: 1, minWidth: 0, gap: 4 },
  eyebrow: {
    fontSize: 12,
    fontWeight: "600",
    color: "#ffffff",
    opacity: 0.82,
    letterSpacing: 0.5,
    textTransform: "uppercase"
  },
  title: { fontSize: 28, fontWeight: "700", color: "#ffffff", letterSpacing: -0.6, lineHeight: 34 },
  subtitle: { fontSize: 15, fontWeight: "400", color: "#ffffff", opacity: 0.9 },
  children: { flexDirection: "row", gap: 8, marginTop: 14 },
  stat: {
    flex: 1,
    minWidth: 0,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    paddingVertical: 10,
    paddingHorizontal: 10,
    gap: 2
  },
  statValue: { fontSize: 22, fontWeight: "700", color: colors.text, letterSpacing: -0.4 },
  statLabel: { fontSize: 11, fontWeight: "600", color: colors.textMuted }
});
