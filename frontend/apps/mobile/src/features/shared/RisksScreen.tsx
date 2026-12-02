import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, ChevronLeft, ChevronRight, School, Search, SlidersHorizontal, X } from "lucide-react-native";
import { useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { buildGuidanceRiskSignals, riskCategories, type GuidanceRiskSignal } from "@/features/guidance/utils";
import { api } from "@/shared/api/client";
import { accents, colors, radius } from "@/shared/theme/colors";
import { themed } from "@/shared/theme/dynamic";
import { EmptyState } from "@/shared/ui/EmptyState";
import { ErrorState } from "@/shared/ui/ErrorState";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import { PageSheet } from "@/shared/ui/PageSheet";
import { SheetStats } from "@/shared/ui/SheetStats";
import { categoryLabel, formatDate, riskLevelLabel } from "@/shared/utils/labels";

const PAGE_SIZE = 10;

type LevelFilter = "" | "high" | "medium" | "low";
type CategoryFilter = "" | (typeof riskCategories)[number];

type Props = {
  mode: "guidance" | "principal";
};

/** Risk seviyesine göre rozet ve kartın sol şeridi. Kart zemini temadaki kart rengiyle aynıdır. */
const LEVEL_TONES: Record<string, { bg: string; border: string; text: string; dot: string; accent: string }> = {
  high: {
    bg: "#7f1d1d",
    border: "#991b1b",
    text: "#fecaca",
    dot: "#ef4444",
    accent: themed("#dc2626", "#fca5a5")
  },
  medium: {
    bg: colors.dangerSoft,
    border: themed("#fca5a5", "rgba(239, 68, 68, 0.4)"),
    text: themed("#b91c1c", "#fca5a5"),
    dot: "#ef4444",
    accent: themed("#dc2626", "#fca5a5")
  },
  low: {
    bg: colors.warningSoft,
    border: themed("#fde68a", "rgba(245, 158, 11, 0.4)"),
    text: accents.amber.fg,
    dot: colors.warning,
    accent: accents.amber.fg
  }
};

function studentInitials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase();
}

function formatRelativeDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return formatDate(value);
  const diffMs = Date.now() - date.getTime();
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  if (diffDays <= 0) return "Bugün";
  if (diffDays === 1) return "Dün";
  if (diffDays < 7) return `${diffDays} gün önce`;
  return formatDate(value);
}

export function RisksScreen({ mode }: Props) {
  const [search, setSearch] = useState("");
  const [filterLevel, setFilterLevel] = useState<LevelFilter>("");
  const [filterCategory, setFilterCategory] = useState<CategoryFilter>("");
  const [filterClassName, setFilterClassName] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [page, setPage] = useState(1);

  const query = useQuery({
    queryKey: ["observations.risks", mode] as const,
    queryFn: () => api.observationsFiltered()
  });

  const risks = useMemo(() => buildGuidanceRiskSignals(query.data ?? []), [query.data]);

  const classOptions = useMemo(() => {
    const names = new Set(risks.map((item) => item.className));
    return [...names].sort((a, b) => a.localeCompare(b, "tr", { numeric: true }));
  }, [risks]);

  const stats = useMemo(() => {
    const high = risks.filter((item) => item.level === "high").length;
    const medium = risks.filter((item) => item.level === "medium").length;
    const students = new Set(risks.map((item) => item.studentId)).size;
    return { total: risks.length, high, medium, students };
  }, [risks]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return risks.filter((item) => {
      if (filterLevel && item.level !== filterLevel) return false;
      if (filterCategory && item.category !== filterCategory) return false;
      if (filterClassName && item.className !== filterClassName) return false;
      if (!q) return true;
      const blob = `${item.studentName} ${item.className} ${categoryLabel(item.category)} ${riskLevelLabel(item.level)}`.toLowerCase();
      return blob.includes(q);
    });
  }, [risks, search, filterLevel, filterCategory, filterClassName]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const hasActiveFilters = Boolean(search.trim() || filterLevel || filterCategory || filterClassName);
  const activeFilterCount =
    Number(Boolean(filterLevel)) + Number(Boolean(filterCategory)) + Number(Boolean(filterClassName));

  useEffect(() => {
    setPage(1);
  }, [search, filterLevel, filterCategory, filterClassName]);

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  const paginated = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, page]);

  function clearFilters() {
    setSearch("");
    setFilterLevel("");
    setFilterCategory("");
    setFilterClassName("");
  }

  const title = "Riskler";
  const subtitle =
    mode === "principal"
      ? "Okul genelindeki öğrenci risk sinyalleri"
      : "Rehberlik kapsamındaki risk sinyalleri";
  const layout = mode === "principal" ? "stack" : "tab";
  const filtersActive = filtersOpen || activeFilterCount > 0;

  if (query.isLoading) {
    return (
      <PageSheet layout={layout} subtitle={subtitle} title={title}>
        <LoadingBlock />
      </PageSheet>
    );
  }

  return (
    <PageSheet
      header={
        <SheetStats
          items={[
            { label: "Sinyal", value: stats.total },
            { label: "Yüksek risk", value: stats.high, alert: stats.high > 0 },
            { label: "Öğrenci", value: stats.students }
          ]}
        />
      }
      layout={layout}
      refreshing={query.isRefetching}
      subtitle={subtitle}
      title={title}
      onRefresh={() => void query.refetch()}
    >
      {query.isError ? <ErrorState message={query.error.message} onRetry={() => void query.refetch()} /> : null}

      {!query.isError ? (
        <>
          <View style={styles.searchFilterRow}>
            <View style={styles.searchWrap}>
              <Search color={colors.textMuted} size={17} strokeWidth={2.2} />
              <TextInput
                accessibilityLabel="Risk sinyallerinde ara"
                onChangeText={setSearch}
                placeholder="Öğrenci, sınıf veya kategori ara"
                placeholderTextColor={colors.textMuted}
                style={styles.searchInput}
                value={search}
              />
              {search ? (
                <Pressable accessibilityLabel="Aramayı temizle" accessibilityRole="button" hitSlop={12} onPress={() => setSearch("")}>
                  <X color={colors.textMuted} size={17} strokeWidth={2.2} />
                </Pressable>
              ) : null}
            </View>

            <Pressable
              accessibilityLabel={activeFilterCount > 0 ? `Filtreler, ${activeFilterCount} etkin` : "Filtreler"}
              accessibilityRole="button"
              accessibilityState={{ expanded: filtersOpen }}
              onPress={() => setFiltersOpen((current) => !current)}
              style={({ pressed }) => [styles.filterBtn, filtersActive && styles.filterBtnActive, pressed && styles.pressed]}
            >
              <SlidersHorizontal color={filtersActive ? colors.primaryText : colors.textMuted} size={18} strokeWidth={2.2} />
              {activeFilterCount > 0 ? (
                <View style={styles.filterBadge}>
                  <Text style={styles.filterBadgeText}>{activeFilterCount}</Text>
                </View>
              ) : null}
            </Pressable>
          </View>

          {filtersOpen ? (
            <View style={styles.filtersPanel}>
              <Text style={styles.filterLabel}>Risk seviyesi</Text>
              <View style={styles.chipRow}>
                <FilterChip active={!filterLevel} label="Tümü" onPress={() => setFilterLevel("")} />
                <FilterChip active={filterLevel === "high"} label="Yüksek" onPress={() => setFilterLevel("high")} />
                <FilterChip active={filterLevel === "medium"} label="Orta" onPress={() => setFilterLevel("medium")} />
                <FilterChip active={filterLevel === "low"} label="Düşük" onPress={() => setFilterLevel("low")} />
              </View>

              <Text style={styles.filterLabel}>Kategori</Text>
              <View style={styles.chipRow}>
                <FilterChip active={!filterCategory} label="Tümü" onPress={() => setFilterCategory("")} />
                {riskCategories.map((category) => (
                  <FilterChip
                    key={category}
                    active={filterCategory === category}
                    label={categoryLabel(category)}
                    onPress={() => setFilterCategory(category)}
                  />
                ))}
              </View>

              {classOptions.length > 0 ? (
                <>
                  <Text style={styles.filterLabel}>Sınıf</Text>
                  <View style={styles.chipRow}>
                    <FilterChip active={!filterClassName} label="Tümü" onPress={() => setFilterClassName("")} />
                    {classOptions.map((name) => (
                      <FilterChip
                        key={name}
                        active={filterClassName === name}
                        label={name}
                        onPress={() => setFilterClassName(name)}
                      />
                    ))}
                  </View>
                </>
              ) : null}

              {hasActiveFilters ? (
                <Pressable accessibilityRole="button" onPress={clearFilters} style={({ pressed }) => [styles.clearFiltersBtn, pressed && styles.pressed]}>
                  <Text style={styles.clearFiltersText}>Filtreleri temizle</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}

          <View style={styles.listHead}>
            <Text accessibilityRole="header" style={styles.sectionTitle}>
              Risk sinyalleri
            </Text>
            <Text style={styles.listCount}>{filtered.length} kayıt</Text>
          </View>

          {filtered.length === 0 ? (
            <EmptyState
              message={
                risks.length === 0
                  ? "Şu an değerlendirme bekleyen risk sinyali bulunmuyor."
                  : "Arama veya filtreye uyan risk sinyali yok."
              }
              title={risks.length === 0 ? "Risk sinyali yok" : "Sonuç bulunamadı"}
            />
          ) : (
            <>
              {paginated.map((risk) => (
                <RiskCard key={risk.id} risk={risk} />
              ))}

              {totalPages > 1 ? (
                <View style={styles.pagination}>
                  <Pressable
                    accessibilityLabel="Önceki sayfa"
                    accessibilityRole="button"
                    accessibilityState={{ disabled: page <= 1 }}
                    disabled={page <= 1}
                    onPress={() => setPage((current) => Math.max(1, current - 1))}
                    style={[styles.pageBtn, page <= 1 && styles.pageBtnDisabled]}
                  >
                    <ChevronLeft color={page <= 1 ? colors.textMuted : colors.primaryText} size={18} strokeWidth={2.4} />
                  </Pressable>
                  <Text style={styles.pageLabel}>
                    {page} / {totalPages}
                  </Text>
                  <Pressable
                    accessibilityLabel="Sonraki sayfa"
                    accessibilityRole="button"
                    accessibilityState={{ disabled: page >= totalPages }}
                    disabled={page >= totalPages}
                    onPress={() => setPage((current) => Math.min(totalPages, current + 1))}
                    style={[styles.pageBtn, page >= totalPages && styles.pageBtnDisabled]}
                  >
                    <ChevronRight color={page >= totalPages ? colors.textMuted : colors.primaryText} size={18} strokeWidth={2.4} />
                  </Pressable>
                </View>
              ) : null}
            </>
          )}
        </>
      ) : null}
    </PageSheet>
  );
}

function FilterChip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={[styles.chip, active && styles.chipActive]}
    >
      <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
    </Pressable>
  );
}

function RiskCard({ risk }: { risk: GuidanceRiskSignal }) {
  const levelTone = LEVEL_TONES[risk.level] ?? LEVEL_TONES.medium;

  return (
    <View style={[styles.riskCard, { borderLeftColor: levelTone.accent }]}>
      <View style={styles.riskTop}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{studentInitials(risk.studentName)}</Text>
        </View>
        <View style={styles.riskMain}>
          <Text numberOfLines={1} style={styles.studentName}>
            {risk.studentName}
          </Text>
          <View style={styles.metaRow}>
            <View style={styles.classBadge}>
              <School color={colors.textMuted} size={11} strokeWidth={2.2} />
              <Text numberOfLines={1} style={styles.classBadgeText}>
                {risk.className}
              </Text>
            </View>
            <Text style={styles.dateText}>{formatRelativeDate(risk.lastSeenAt)}</Text>
          </View>
        </View>
        <View style={[styles.levelBadge, { backgroundColor: levelTone.bg, borderColor: levelTone.border }]}>
          <View style={[styles.levelDot, { backgroundColor: levelTone.dot }]} />
          <Text style={[styles.levelText, { color: levelTone.text }]}>{riskLevelLabel(risk.level)}</Text>
        </View>
      </View>

      <View style={styles.riskBody}>
        <View style={styles.categoryRow}>
          <AlertTriangle color={levelTone.accent} size={15} strokeWidth={2.2} />
          <Text style={styles.categoryText}>{categoryLabel(risk.category)}</Text>
          <Text style={styles.sourceCount}>{risk.sourceCount} gözlem</Text>
        </View>
        <Text style={styles.summaryText}>{risk.summary}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.8 },
  searchFilterRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  searchWrap: {
    flex: 1,
    minHeight: 46,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 12
  },
  searchInput: { flex: 1, fontSize: 14.5, color: colors.text, paddingVertical: 10 },
  filterBtn: {
    width: 46,
    height: 46,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center"
  },
  filterBtnActive: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  filterBadge: {
    position: "absolute",
    top: -4,
    right: -4,
    minWidth: 18,
    height: 18,
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4
  },
  filterBadgeText: { color: "#ffffff", fontSize: 10.5, fontWeight: "700" },
  filtersPanel: {
    gap: 10,
    padding: 14,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface
  },
  filterLabel: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.textMuted,
    textTransform: "uppercase",
    letterSpacing: 0.5
  },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    minHeight: 40,
    justifyContent: "center",
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface
  },
  chipActive: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  chipText: { fontSize: 13, fontWeight: "600", color: colors.textSecondary },
  chipTextActive: { color: colors.primaryText },
  clearFiltersBtn: { alignSelf: "flex-start", minHeight: 40, justifyContent: "center" },
  clearFiltersText: { fontSize: 13.5, fontWeight: "600", color: colors.accent },
  listHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 8 },
  sectionTitle: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.textMuted,
    textTransform: "uppercase",
    letterSpacing: 0.5,
    paddingHorizontal: 4
  },
  listCount: { fontSize: 12.5, fontWeight: "500", color: colors.textMuted, paddingHorizontal: 4 },
  riskCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    borderLeftWidth: 4,
    padding: 14,
    gap: 12
  },
  riskTop: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.dangerSoft
  },
  avatarText: { fontSize: 14, fontWeight: "600", color: themed("#b91c1c", "#fca5a5") },
  riskMain: { flex: 1, gap: 4, minWidth: 0 },
  studentName: { fontSize: 15, lineHeight: 20, fontWeight: "600", color: colors.text },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  classBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 8,
    paddingVertical: 3,
    maxWidth: "60%"
  },
  classBadgeText: { fontSize: 11.5, fontWeight: "600", color: colors.textSecondary },
  dateText: { fontSize: 12.5, color: colors.textMuted },
  levelBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: radius.pill,
    borderWidth: 1,
    paddingHorizontal: 10,
    minHeight: 28
  },
  levelDot: { width: 7, height: 7, borderRadius: 4 },
  levelText: { fontSize: 12, fontWeight: "600" },
  riskBody: { gap: 6, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.border },
  categoryRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  categoryText: { flex: 1, fontSize: 13.5, fontWeight: "600", color: colors.text },
  sourceCount: { fontSize: 12.5, fontWeight: "500", color: colors.textMuted },
  summaryText: { fontSize: 13.5, lineHeight: 19, color: colors.textSecondary },
  pagination: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 16, marginVertical: 8 },
  pageBtn: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center"
  },
  pageBtnDisabled: { opacity: 0.45 },
  pageLabel: { fontSize: 14, fontWeight: "600", color: colors.text, minWidth: 64, textAlign: "center" }
});
