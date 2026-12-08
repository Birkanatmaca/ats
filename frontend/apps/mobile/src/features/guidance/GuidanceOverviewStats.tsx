import { AlertTriangle, BookOpen, FileText, HeartHandshake, type LucideIcon } from "lucide-react-native";
import { StyleSheet, Text, View } from "react-native";
import { colors, radius } from "@/shared/theme/colors";

/** Ana sayfanın turuncu alanındaki özetin (öğrenci, risk takibi, açık vaka) yanında beyaz alanda duran ayrıntı sayıları. */
export type GuidanceOverviewStatsData = {
  observationCount: number;
  noteCount: number;
  openPlanCount: number;
  criticalCaseCount: number;
};

type KpiConfig = {
  key: string;
  label: string;
  value: string;
  icon: LucideIcon;
  accent: string;
  valueColor?: string;
  hint?: string;
};

function buildKpis(data: GuidanceOverviewStatsData): KpiConfig[] {
  return [
    {
      key: "observations",
      label: "Gözlem",
      value: String(data.observationCount),
      icon: BookOpen,
      accent: "#0284c7"
    },
    {
      key: "notes",
      label: "Not",
      value: String(data.noteCount),
      icon: FileText,
      accent: "#1d4ed8"
    },
    {
      key: "plans",
      label: "Takip planı",
      value: String(data.openPlanCount),
      icon: HeartHandshake,
      accent: "#0d9488",
      hint: data.openPlanCount > 0 ? "Açık plan" : "Plan yok"
    },
    {
      key: "critical",
      label: "Kritik vaka",
      value: String(data.criticalCaseCount),
      icon: AlertTriangle,
      accent: data.criticalCaseCount > 0 ? colors.danger : colors.textMuted,
      valueColor: data.criticalCaseCount > 0 ? colors.danger : colors.text
    }
  ];
}

function KpiCard({ item }: { item: KpiConfig }) {
  const Icon = item.icon;

  return (
    <View style={styles.card}>
      <View style={styles.top}>
        <Icon color={item.accent} size={16} strokeWidth={2} />
        <Text numberOfLines={1} style={styles.label}>
          {item.label}
        </Text>
      </View>
      <Text style={[styles.value, item.valueColor ? { color: item.valueColor } : null]}>{item.value}</Text>
      {item.hint ? <Text style={styles.hint}>{item.hint}</Text> : null}
    </View>
  );
}

export function GuidanceOverviewStats({ data }: { data: GuidanceOverviewStatsData }) {
  return (
    <View style={styles.grid}>
      {buildKpis(data).map((item) => (
        <KpiCard key={item.key} item={item} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8
  },
  card: {
    width: "48%",
    flexGrow: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 12,
    paddingVertical: 12,
    gap: 4,
    minHeight: 76
  },
  top: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6
  },
  label: {
    flex: 1,
    fontSize: 11,
    fontWeight: "500",
    color: colors.textMuted
  },
  value: {
    fontSize: 22,
    fontWeight: "600",
    color: colors.text,
    letterSpacing: -0.4,
    lineHeight: 26
  },
  hint: {
    fontSize: 10,
    fontWeight: "500",
    color: colors.textMuted
  }
});
