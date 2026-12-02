import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { ChevronRight, Plus, Search, X } from "lucide-react-native";
import { useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { GuidanceCaseCreateSheet } from "@/features/guidance/GuidanceCaseCreateSheet";
import { casePriorityLabel, casePriorityTone, caseStatusLabel } from "@/features/guidance/utils";
import { api } from "@/shared/api/client";
import { queryKeys } from "@/shared/api/queryKeys";
import type { GuidanceCase } from "@/shared/api/types";
import { useAuth } from "@/shared/auth/AuthContext";
import { colors, radius } from "@/shared/theme/colors";
import { EmptyState } from "@/shared/ui/EmptyState";
import { ErrorState } from "@/shared/ui/ErrorState";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import { PageSheet } from "@/shared/ui/PageSheet";
import { SheetStats } from "@/shared/ui/SheetStats";
import { formatDate } from "@/shared/utils/labels";

const TITLE = "Vaka dosyaları";
const SUBTITLE = "Öğrenci bazlı rehberlik vaka dosyaları";

const STATUS_FILTERS = [
  { value: "", label: "Tümü" },
  { value: "open", label: "Açık" },
  { value: "monitoring", label: "İzleniyor" },
  { value: "closed", label: "Kapalı" }
] as const;

function CaseCard({ item, onPress }: { item: GuidanceCase; onPress: () => void }) {
  const tone = casePriorityTone(item.priority);
  return (
    <Pressable
      accessibilityLabel={`${item.title}. ${item.studentName}, ${casePriorityLabel(item.priority)}, ${caseStatusLabel(item.status)}`}
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <View style={styles.cardTop}>
        <View style={[styles.priorityBadge, { backgroundColor: tone.bg, borderColor: tone.border }]}>
          <Text style={[styles.priorityText, { color: tone.text }]}>{casePriorityLabel(item.priority)}</Text>
        </View>
        <View style={styles.statusRow}>
          <Text style={styles.statusText}>{caseStatusLabel(item.status)}</Text>
          <ChevronRight color={colors.textMuted} size={15} strokeWidth={2.1} />
        </View>
      </View>
      <Text style={styles.cardTitle}>{item.title}</Text>
      <Text style={styles.cardMeta}>
        {item.studentName} · {item.className}
      </Text>
      <Text numberOfLines={2} style={styles.cardSummary}>
        {item.masked ? "[Gizli özet]" : item.summary || "Özet girilmemiş."}
      </Text>
      <Text style={styles.cardFoot}>
        Sorumlu: {item.ownerName} · {formatDate(item.updatedAt)}
      </Text>
    </Pressable>
  );
}

/**
 * Vaka dosyaları listesi. Rehberlik (`/guidance/cases`) ve müdür (`/principal/guidance-cases`, `embedded`)
 * rotalarının ikisi de yığın ekranıdır; geri düğmesi başlık satırında durur.
 */
export function GuidanceCasesScreen(_props: { embedded?: boolean } = {}) {
  const router = useRouter();
  const { session } = useAuth();
  const canCreate = session?.principal.role === "guidance";
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const casesQ = useQuery({
    queryKey: [...queryKeys.guidanceCases, statusFilter],
    queryFn: () => api.guidanceCases(statusFilter ? { status: statusFilter } : undefined)
  });
  const statsQ = useQuery({ queryKey: queryKeys.guidanceCaseStats, queryFn: () => api.guidanceCaseStats() });
  const studentsQ = useQuery({ queryKey: queryKeys.guidanceStudents, queryFn: () => api.guidanceStudents() });

  const filtered = useMemo(() => {
    const q = search.trim().toLocaleLowerCase("tr-TR");
    return (casesQ.data ?? []).filter((item) => {
      if (!q) return true;
      return `${item.title} ${item.studentName} ${item.className} ${item.summary}`.toLocaleLowerCase("tr-TR").includes(q);
    });
  }, [casesQ.data, search]);

  const createMut = useMutation({
    mutationFn: api.createGuidanceCase,
    onSuccess: (created) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.guidanceCases });
      void queryClient.invalidateQueries({ queryKey: queryKeys.guidanceCaseStats });
      setCreateOpen(false);
      setCreateError(null);
      router.push(`/(app)/guidance/cases/${created.id}`);
    },
    onError: (err) => setCreateError(err instanceof Error ? err.message : "Vaka oluşturulamadı.")
  });

  const onRefresh = () => {
    void casesQ.refetch();
    void statsQ.refetch();
  };

  // `embedded` müdür rotasını işaretler; iki rota da tab bar dışındaki yığın ekranı olduğu için düzen aynıdır.
  const layout = "stack" as const;

  if (casesQ.isLoading) {
    return (
      <PageSheet layout={layout} subtitle={SUBTITLE} title={TITLE}>
        <LoadingBlock />
      </PageSheet>
    );
  }

  return (
    <>
      <PageSheet
        header={
          statsQ.data ? (
            <SheetStats
              items={[
                { label: "Açık", value: statsQ.data.openCount },
                { label: "İzleniyor", value: statsQ.data.monitoringCount },
                { label: "Kritik", value: statsQ.data.criticalCount, alert: statsQ.data.criticalCount > 0 }
              ]}
            />
          ) : undefined
        }
        layout={layout}
        refreshing={casesQ.isRefetching}
        subtitle={SUBTITLE}
        title={TITLE}
        trailing={
          canCreate ? (
            <Pressable
              accessibilityLabel="Yeni vaka dosyası"
              accessibilityRole="button"
              hitSlop={8}
              onPress={() => setCreateOpen(true)}
              style={({ pressed }) => [styles.barBtn, pressed && styles.pressed]}
            >
              <Plus color="#ffffff" size={22} strokeWidth={2.3} />
            </Pressable>
          ) : undefined
        }
        onRefresh={onRefresh}
      >
        <View style={styles.searchWrap}>
          <Search color={colors.textMuted} size={17} strokeWidth={2.2} />
          <TextInput
            accessibilityLabel="Vaka dosyalarında ara"
            onChangeText={setSearch}
            placeholder="Öğrenci veya vaka ara"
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

        <View style={styles.filters}>
          {STATUS_FILTERS.map((item) => {
            const active = statusFilter === item.value;
            return (
              <Pressable
                key={item.value || "all"}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => setStatusFilter(item.value)}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{item.label}</Text>
              </Pressable>
            );
          })}
        </View>

        {casesQ.isError ? <ErrorState message={casesQ.error.message} onRetry={onRefresh} /> : null}
        {!casesQ.isError && filtered.length === 0 ? (
          <EmptyState
            message={
              canCreate ? "Henüz vaka dosyası yok. Sağ üstten yeni vaka açabilirsiniz." : "Bu filtreye uyan vaka dosyası yok."
            }
            title="Vaka yok"
          />
        ) : null}

        {filtered.map((item) => (
          <CaseCard key={item.id} item={item} onPress={() => router.push(`/(app)/guidance/cases/${item.id}`)} />
        ))}
      </PageSheet>

      <GuidanceCaseCreateSheet
        error={createError}
        loading={createMut.isPending}
        onClose={() => {
          setCreateOpen(false);
          setCreateError(null);
        }}
        onSubmit={(payload) => createMut.mutate(payload)}
        open={createOpen && canCreate}
        students={studentsQ.data ?? []}
      />
    </>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.8 },
  barBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.18)"
  },
  searchWrap: {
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
  filters: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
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
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
    gap: 6
  },
  cardTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  priorityBadge: { borderRadius: radius.pill, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 4 },
  priorityText: { fontSize: 12, fontWeight: "600" },
  statusRow: { flexDirection: "row", alignItems: "center", gap: 2 },
  statusText: { fontSize: 12.5, fontWeight: "600", color: colors.textMuted },
  cardTitle: { fontSize: 15, lineHeight: 20, fontWeight: "600", color: colors.text },
  cardMeta: { fontSize: 12.5, color: colors.textMuted },
  cardSummary: { fontSize: 13.5, lineHeight: 19, color: colors.textSecondary },
  cardFoot: { fontSize: 12.5, color: colors.textMuted, marginTop: 2 }
});
