import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ChevronDown, ChevronRight, ChevronUp, Plus } from "lucide-react-native";
import { useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { SupportCreateSheet } from "@/features/shared/SupportCreateSheet";
import { SUPPORT_STEPS, SUPPORT_TYPES, supportStepIndex, supportTypeMeta } from "@/features/shared/supportMeta";
import { api } from "@/shared/api/client";
import { queryKeys } from "@/shared/api/queryKeys";
import type { SupportTicket } from "@/shared/api/types";
import { accents, colors, radius } from "@/shared/theme/colors";
import { ErrorState } from "@/shared/ui/ErrorState";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import { PageSheet } from "@/shared/ui/PageSheet";
import { formatDate, supportTicketStatusLabel } from "@/shared/utils/labels";

type StatusFilter = "all" | "open" | "resolved";

const STATUS_ACCENT = { open: "blue", in_review: "amber", resolved: "green", closed: "green" } as const;

function isOpen(ticket: SupportTicket) {
  return ticket.status === "open" || ticket.status === "in_review";
}

/**
 * Destek: üstte talep sayıları, altında hızlı başlangıç kutuları ve kullanıcının talepleri.
 * Talepler OGTA destek ekibine gider; durum değişince kullanıcıya bildirim gönderilir.
 */
export function SupportScreen() {
  const queryClient = useQueryClient();
  const [sheet, setSheet] = useState<{ open: boolean; type?: string }>({ open: false });
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const query = useQuery({ queryKey: queryKeys.supportTickets, queryFn: () => api.supportTickets() });

  const createMut = useMutation({
    mutationFn: (payload: { type: string; subject: string; message: string }) => api.createSupportTicket(payload),
    onSuccess: (ticket) => {
      setStatusFilter("all");
      setExpandedId(ticket.id);
      void queryClient.invalidateQueries({ queryKey: queryKeys.supportTickets });
    }
  });

  const tickets = useMemo(
    () => [...(query.data ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [query.data]
  );
  const openCount = tickets.filter(isOpen).length;
  const resolvedCount = tickets.length - openCount;

  const filtered = tickets.filter(
    (item) => statusFilter === "all" || (statusFilter === "open" ? isOpen(item) : !isOpen(item))
  );

  const filters: { key: StatusFilter; label: string }[] = [
    { key: "all", label: `Tümü · ${tickets.length}` },
    { key: "open", label: `Açık · ${openCount}` },
    { key: "resolved", label: `Çözüldü · ${resolvedCount}` }
  ];

  return (
    <>
      <PageSheet
        header={
          <View style={styles.stats}>
            <Stat label="Toplam" value={tickets.length} />
            <View style={styles.statDivider} />
            <Stat label="Açık" value={openCount} />
            <View style={styles.statDivider} />
            <Stat label="Çözüldü" value={resolvedCount} />
          </View>
        }
        layout="stack"
        refreshing={query.isRefetching}
        subtitle="Talep oluşturun, durumunu takip edin"
        title="Destek"
        trailing={
          <Pressable
            accessibilityLabel="Yeni destek talebi"
            accessibilityRole="button"
            hitSlop={8}
            onPress={() => setSheet({ open: true })}
            style={({ pressed }) => [styles.barBtn, pressed && styles.pressed]}
          >
            <Plus color="#ffffff" size={22} strokeWidth={2.3} />
          </Pressable>
        }
        onRefresh={() => void query.refetch()}
      >
        <Text accessibilityRole="header" style={styles.sectionTitle}>
          Nasıl yardımcı olabiliriz?
        </Text>
        <View style={styles.quickGrid}>
          {SUPPORT_TYPES.map((item) => {
            const tone = accents[item.accent];
            return (
              <Pressable
                key={item.value}
                accessibilityHint={item.hint}
                accessibilityRole="button"
                onPress={() => setSheet({ open: true, type: item.value })}
                style={({ pressed }) => [styles.quickTile, pressed && styles.pressed]}
              >
                <View style={[styles.quickIcon, { backgroundColor: tone.bg }]}>
                  <item.icon color={tone.fg} size={20} strokeWidth={2.1} />
                </View>
                <Text style={styles.quickLabel}>{item.action}</Text>
                <Text numberOfLines={2} style={styles.quickHint}>
                  {item.hint}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Text accessibilityRole="header" style={[styles.sectionTitle, styles.sectionGap]}>
          Taleplerim
        </Text>

        {query.isLoading ? (
          <LoadingBlock />
        ) : query.isError ? (
          <ErrorState message={query.error.message} onRetry={() => void query.refetch()} />
        ) : tickets.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>Henüz talebiniz yok</Text>
            <Text style={styles.emptyText}>
              Bir sorun yaşarsanız ya da öneriniz olursa yukarıdan talep oluşturun; yanıtı buradan takip edersiniz.
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => setSheet({ open: true })}
              style={({ pressed }) => [styles.emptyBtn, pressed && styles.pressed]}
            >
              <Plus color="#ffffff" size={18} strokeWidth={2.3} />
              <Text style={styles.emptyBtnText}>Yeni talep oluştur</Text>
            </Pressable>
          </View>
        ) : (
          <>
            <View style={styles.filterRow}>
              {filters.map((item) => {
                const active = statusFilter === item.key;
                return (
                  <Pressable
                    key={item.key}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => setStatusFilter(item.key)}
                    style={[styles.chip, active && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>{item.label}</Text>
                  </Pressable>
                );
              })}
            </View>

            {filtered.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyTitle}>{statusFilter === "open" ? "Açık talebiniz yok" : "Çözülen talep yok"}</Text>
                <Text style={styles.emptyText}>Diğer talepleri görmek için filtreyi değiştirin.</Text>
              </View>
            ) : null}

            {filtered.map((item) => (
              <TicketCard
                key={item.id}
                expanded={expandedId === item.id}
                item={item}
                onToggle={() => setExpandedId((current) => (current === item.id ? null : item.id))}
              />
            ))}
          </>
        )}
      </PageSheet>

      <SupportCreateSheet
        initialType={sheet.type}
        saving={createMut.isPending}
        visible={sheet.open}
        onClose={() => setSheet((current) => ({ ...current, open: false }))}
        onSubmit={async (payload) => {
          await createMut.mutateAsync(payload);
        }}
      />
    </>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <View accessibilityLabel={`${label}: ${value}`} accessible style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function TicketCard({ item, expanded, onToggle }: { item: SupportTicket; expanded: boolean; onToggle: () => void }) {
  const meta = supportTypeMeta(item.type);
  const tone = accents[meta.accent];
  const statusTone = accents[STATUS_ACCENT[item.status as keyof typeof STATUS_ACCENT] ?? "blue"];
  const step = supportStepIndex(item.status);
  const updated = item.updatedAt && item.updatedAt.slice(0, 10) !== item.createdAt.slice(0, 10) ? item.updatedAt : null;

  return (
    <Pressable
      accessibilityLabel={`${item.subject}. ${meta.label}, ${supportTicketStatusLabel(item.status)}`}
      accessibilityRole="button"
      accessibilityState={{ expanded }}
      onPress={onToggle}
      style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
    >
      <View style={styles.cardTop}>
        <View style={[styles.cardIcon, { backgroundColor: tone.bg }]}>
          <meta.icon color={tone.fg} size={19} strokeWidth={2.1} />
        </View>
        <View style={styles.cardCopy}>
          <Text numberOfLines={expanded ? undefined : 2} style={styles.cardTitle}>
            {item.subject}
          </Text>
          <Text numberOfLines={1} style={styles.cardMeta}>
            {meta.label} · {formatDate(item.createdAt)}
          </Text>
        </View>
        {expanded ? (
          <ChevronUp color={colors.textMuted} size={18} strokeWidth={2.1} />
        ) : (
          <ChevronDown color={colors.textMuted} size={18} strokeWidth={2.1} />
        )}
      </View>

      {expanded ? (
        <>
          <Text style={styles.cardMessage}>{item.message}</Text>
          <View style={styles.steps}>
            {SUPPORT_STEPS.map((entry, index) => {
              const done = index <= step;
              return (
                <View key={entry.status} style={styles.step}>
                  <View style={styles.stepLine}>
                    <View style={[styles.stepBar, index === 0 && styles.stepBarHidden, done && styles.stepBarDone]} />
                    <View style={[styles.stepDot, done && styles.stepDotDone]}>
                      {done ? <Check color="#ffffff" size={12} strokeWidth={3} /> : null}
                    </View>
                    <View
                      style={[
                        styles.stepBar,
                        index === SUPPORT_STEPS.length - 1 && styles.stepBarHidden,
                        index < step && styles.stepBarDone
                      ]}
                    />
                  </View>
                  <Text style={[styles.stepLabel, done && styles.stepLabelDone]}>{entry.label}</Text>
                </View>
              );
            })}
          </View>
          {updated ? <Text style={styles.cardMeta}>Son güncelleme: {formatDate(updated)}</Text> : null}
        </>
      ) : (
        <View style={styles.cardBottom}>
          <View style={[styles.statusPill, { backgroundColor: statusTone.bg }]}>
            <View style={[styles.statusDot, { backgroundColor: statusTone.fg }]} />
            <Text style={[styles.statusText, { color: statusTone.fg }]}>{supportTicketStatusLabel(item.status)}</Text>
          </View>
          <View style={styles.cardMore}>
            <Text style={styles.cardMoreText}>Ayrıntı</Text>
            <ChevronRight color={colors.textMuted} size={15} strokeWidth={2.1} />
          </View>
        </View>
      )}
    </Pressable>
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
  stats: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 14,
    borderRadius: radius.lg,
    backgroundColor: "rgba(255,255,255,0.14)"
  },
  stat: { flex: 1, alignItems: "center", gap: 2 },
  statValue: { fontSize: 24, fontWeight: "700", color: "#ffffff" },
  statLabel: { fontSize: 12.5, fontWeight: "500", color: "rgba(255,255,255,0.88)" },
  statDivider: { width: 1, height: 30, backgroundColor: "rgba(255,255,255,0.24)" },

  sectionTitle: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.textMuted,
    textTransform: "uppercase",
    letterSpacing: 0.5,
    paddingHorizontal: 4
  },
  sectionGap: { marginTop: 8 },
  quickGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  quickTile: {
    flexGrow: 1,
    flexBasis: "46%",
    gap: 4,
    padding: 14,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface
  },
  quickIcon: { width: 40, height: 40, borderRadius: 13, alignItems: "center", justifyContent: "center", marginBottom: 6 },
  quickLabel: { fontSize: 15, fontWeight: "600", color: colors.text },
  quickHint: { fontSize: 12.5, lineHeight: 17, color: colors.textMuted },

  filterRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    minHeight: 38,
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
    gap: 12,
    padding: 14,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface
  },
  cardPressed: { opacity: 0.85 },
  cardTop: { flexDirection: "row", alignItems: "center", gap: 12 },
  cardIcon: { width: 40, height: 40, borderRadius: 13, alignItems: "center", justifyContent: "center" },
  cardCopy: { flex: 1, minWidth: 0, gap: 2 },
  cardTitle: { fontSize: 15, lineHeight: 20, fontWeight: "600", color: colors.text },
  cardMeta: { fontSize: 12.5, color: colors.textMuted },
  cardMessage: { fontSize: 14, lineHeight: 21, color: colors.textSecondary },
  cardBottom: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  statusPill: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 10, minHeight: 28, borderRadius: radius.pill },
  statusDot: { width: 7, height: 7, borderRadius: 4 },
  statusText: { fontSize: 12.5, fontWeight: "600" },
  cardMore: { flexDirection: "row", alignItems: "center", gap: 2 },
  cardMoreText: { fontSize: 12.5, fontWeight: "500", color: colors.textMuted },

  steps: { flexDirection: "row", paddingTop: 4 },
  step: { flex: 1, alignItems: "center", gap: 6 },
  stepLine: { flexDirection: "row", alignItems: "center", alignSelf: "stretch" },
  stepBar: { flex: 1, height: 3, backgroundColor: colors.border },
  stepBarDone: { backgroundColor: colors.success },
  stepBarHidden: { opacity: 0 },
  stepDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.surface
  },
  stepDotDone: { borderColor: colors.success, backgroundColor: colors.success },
  stepLabel: { fontSize: 12, fontWeight: "500", color: colors.textMuted },
  stepLabelDone: { color: colors.text, fontWeight: "600" },

  emptyCard: {
    alignItems: "center",
    gap: 8,
    paddingVertical: 28,
    paddingHorizontal: 24,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface
  },
  emptyTitle: { fontSize: 16, fontWeight: "600", color: colors.text, textAlign: "center" },
  emptyText: { fontSize: 13.5, lineHeight: 19, color: colors.textMuted, textAlign: "center" },
  emptyBtn: {
    minHeight: 46,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 18,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    marginTop: 8
  },
  emptyBtnText: { fontSize: 14.5, fontWeight: "600", color: "#ffffff" }
});
