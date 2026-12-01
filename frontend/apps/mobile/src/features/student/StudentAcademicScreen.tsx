import { useQuery } from "@tanstack/react-query";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react-native";
import { StyleSheet, Text, View } from "react-native";
import { StudentHero, StudentHeroStat } from "@/features/student/StudentHero";
import { api } from "@/shared/api/client";
import { queryKeys } from "@/shared/api/queryKeys";
import { colors, radius } from "@/shared/theme/colors";
import { EmptyState } from "@/shared/ui/EmptyState";
import { ErrorState } from "@/shared/ui/ErrorState";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import { Screen } from "@/shared/ui/Screen";
import { CONTENT_MAX_WIDTH, useResponsiveLayout } from "@/shared/ui/useResponsiveLayout";
import { formatDate } from "@/shared/utils/labels";

function percentTone(percent: number) {
  if (percent >= 70) return colors.success;
  if (percent >= 50) return colors.warning;
  return colors.danger;
}

function TrendBadge({ trend }: { trend: string }) {
  if (trend === "up") {
    return (
      <View style={[styles.trend, { backgroundColor: colors.successSoft }]}>
        <ArrowUpRight color={colors.success} size={14} strokeWidth={2.6} />
        <Text style={[styles.trendText, { color: colors.success }]}>Yükseliyor</Text>
      </View>
    );
  }
  if (trend === "down") {
    return (
      <View style={[styles.trend, { backgroundColor: colors.dangerSoft }]}>
        <ArrowDownRight color={colors.danger} size={14} strokeWidth={2.6} />
        <Text style={[styles.trendText, { color: colors.danger }]}>Düşüyor</Text>
      </View>
    );
  }
  if (trend === "stable") {
    return (
      <View style={[styles.trend, { backgroundColor: colors.surfaceAlt }]}>
        <Minus color={colors.textMuted} size={14} strokeWidth={2.6} />
        <Text style={[styles.trendText, { color: colors.textMuted }]}>Sabit</Text>
      </View>
    );
  }
  return null;
}

export function StudentAcademicScreen() {
  const { isTablet, columnWidth } = useResponsiveLayout();
  const query = useQuery({ queryKey: queryKeys.studentAcademic, queryFn: () => api.studentAcademic() });

  const report = query.data;
  const subjects = report?.subjectSummaries ?? [];
  const results = report?.recentResults ?? [];
  const hasData = Boolean(report && report.assessmentCount > 0);
  const average = hasData ? Math.round(report!.averagePercent) : null;
  const best = hasData && subjects.length ? [...subjects].sort((a, b) => b.averagePercent - a.averagePercent)[0] : null;

  return (
    <Screen
      contentMaxWidth={CONTENT_MAX_WIDTH}
      refreshing={query.isRefetching}
      topInsetExtra={6}
      onRefresh={() => void query.refetch()}
    >
      <StudentHero
        subtitle={hasData ? `${report!.assessmentCount} sınav sonucuna göre` : "Sınav sonuçların burada toplanır"}
        title="Notlarım"
      >
        <StudentHeroStat label="genel ortalama" value={average === null ? "—" : `%${average}`} />
        <StudentHeroStat label="ders" value={String(subjects.length)} />
        <StudentHeroStat label="en iyi dersin" value={best ? best.subjectName : "—"} />
      </StudentHero>

      {query.isLoading ? <LoadingBlock /> : null}
      {query.isError ? <ErrorState message={query.error.message} onRetry={() => void query.refetch()} /> : null}
      {!query.isLoading && !query.isError && !hasData ? (
        <EmptyState message="Öğretmenlerin sınav sonuçlarını girdiğinde burada görürsün." title="Henüz sonuç yok" />
      ) : null}

      {subjects.length > 0 ? <Text style={styles.heading}>Derslerim</Text> : null}
      <View style={styles.grid}>
        {subjects.map((subject) => {
          const percent = Math.round(subject.averagePercent);
          const tone = percentTone(percent);
          return (
            <View key={subject.subjectId} style={[styles.card, isTablet ? { width: columnWidth } : styles.full]}>
              <View style={styles.cardHead}>
                <Text numberOfLines={1} style={styles.subjectName}>
                  {subject.subjectName}
                </Text>
                <Text style={[styles.subjectPercent, { color: tone }]}>%{percent}</Text>
              </View>
              <View style={styles.bar}>
                <View style={[styles.barFill, { width: `${Math.max(0, Math.min(100, percent))}%`, backgroundColor: tone }]} />
              </View>
              <View style={styles.cardFoot}>
                <Text style={styles.cardMeta}>
                  Son sınav {subject.latestScore}/{subject.latestMaxScore} · {subject.assessmentCount} sınav
                </Text>
                <TrendBadge trend={subject.trend} />
              </View>
              {subject.needsSupport ? (
                <Text style={styles.supportText}>Bu derste biraz daha çalışmak iyi gelebilir. Öğretmeninden destek isteyebilirsin.</Text>
              ) : null}
            </View>
          );
        })}
      </View>

      {results.length > 0 ? <Text style={styles.heading}>Son sınavlarım</Text> : null}
      <View style={styles.grid}>
        {results.map((result) => {
          const percent = Math.round(result.percent);
          return (
            <View key={result.assessmentId} style={[styles.resultRow, isTablet ? { width: columnWidth } : styles.full]}>
              <View style={[styles.resultScore, { borderColor: percentTone(percent) }]}>
                <Text style={[styles.resultScoreText, { color: percentTone(percent) }]}>{result.score}</Text>
                <Text style={styles.resultMax}>/{result.maxScore}</Text>
              </View>
              <View style={styles.resultCopy}>
                <Text numberOfLines={1} style={styles.resultName}>
                  {result.assessmentName}
                </Text>
                <Text numberOfLines={1} style={styles.cardMeta}>
                  {result.subjectName} · {formatDate(result.assessmentDate)}
                </Text>
                {result.note ? (
                  <Text numberOfLines={3} style={styles.resultNote}>
                    {result.note}
                  </Text>
                ) : null}
              </View>
            </View>
          );
        })}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  heading: { fontSize: 17, fontWeight: "600", color: colors.text, marginTop: 4 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 12, alignItems: "flex-start" },
  full: { width: "100%" },
  card: {
    gap: 10,
    padding: 16,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border
  },
  cardHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  subjectName: { flex: 1, fontSize: 16, fontWeight: "600", color: colors.text },
  subjectPercent: { fontSize: 22, fontWeight: "700", letterSpacing: -0.4 },
  bar: { height: 8, borderRadius: 4, backgroundColor: colors.background, overflow: "hidden" },
  barFill: { height: 8, borderRadius: 4 },
  cardFoot: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" },
  cardMeta: { fontSize: 12, color: colors.textMuted, fontWeight: "500" },
  trend: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 8, paddingVertical: 4, borderRadius: radius.pill },
  trendText: { fontSize: 11, fontWeight: "600" },
  supportText: {
    fontSize: 13,
    lineHeight: 18,
    color: colors.textSecondary,
    padding: 10,
    borderRadius: radius.md,
    backgroundColor: colors.warningSoft
  },
  resultRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border
  },
  resultScore: {
    width: 60,
    height: 60,
    borderRadius: 30,
    borderWidth: 3,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surfaceAlt
  },
  resultScoreText: { fontSize: 18, fontWeight: "700" },
  resultMax: { fontSize: 10, fontWeight: "600", color: colors.textMuted },
  resultCopy: { flex: 1, minWidth: 0, gap: 2 },
  resultName: { fontSize: 15, fontWeight: "600", color: colors.text },
  resultNote: { fontSize: 13, color: colors.textSecondary, lineHeight: 18 }
});
