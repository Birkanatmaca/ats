import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCheck, ChevronDown, ChevronUp, Megaphone, Plus, Search, Users, X } from "lucide-react-native";
import { useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { AnnouncementCreateSheet } from "@/features/shared/AnnouncementCreateSheet";
import { api } from "@/shared/api/client";
import { queryKeys } from "@/shared/api/queryKeys";
import type { Announcement } from "@/shared/api/types";
import { useAuth } from "@/shared/auth/AuthContext";
import { accents, colors } from "@/shared/theme/colors";
import { ErrorState } from "@/shared/ui/ErrorState";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import { PageSheet } from "@/shared/ui/PageSheet";
import { TabletColumns } from "@/shared/ui/TabletColumns";
import { announcementAudienceLabel, formatDate } from "@/shared/utils/labels";

type Filter = "every" | "unread" | "week" | "teachers" | "guardians" | "drafts";
type GroupKey = "today" | "week" | "older" | "drafts";

const DAY = 24 * 60 * 60 * 1000;
const GROUP_LABELS: Record<GroupKey, string> = { drafts: "Taslak ve planlı", today: "Bugün", week: "Bu hafta", older: "Daha eski" };
const GROUP_ORDER: GroupKey[] = ["drafts", "today", "week", "older"];

function audienceAccent(audience: string) {
  if (audience.startsWith("class:")) return accents.violet;
  if (audience === "teachers") return accents.blue;
  if (audience === "guardians") return accents.green;
  return accents.orange;
}

function isDraft(item: Announcement) {
  return item.status === "draft" || item.status === "scheduled";
}

function publishedTime(item: Announcement) {
  const time = item.publishedAt ? new Date(item.publishedAt).getTime() : NaN;
  return Number.isFinite(time) ? time : 0;
}

function relativeDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return formatDate(value);
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const days = Math.ceil((startOfToday.getTime() - date.getTime()) / DAY);
  if (days <= 0) return `Bugün ${date.toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" })}`;
  if (days === 1) return "Dün";
  if (days < 7) return `${days} gün önce`;
  return formatDate(value);
}

function groupOf(item: Announcement): GroupKey {
  if (isDraft(item)) return "drafts";
  const time = publishedTime(item);
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  if (time >= startOfToday.getTime()) return "today";
  if (time >= Date.now() - 7 * DAY) return "week";
  return "older";
}

/**
 * Duyurular. Okunmamışlar öne çıkar, liste güne göre gruplanır; duyuru açılınca okundu sayılır.
 * Yönetici ayrıca taslakları, okunma oranını görür ve yeni duyuru oluşturur.
 */
export function AnnouncementsScreen({ mode, layout = "stack" }: { mode: "user" | "guardian" | "principal"; layout?: "tab" | "stack" }) {
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("every");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  // Sunucu yanıtı gelmeden okundu göstermek için.
  const [readLocally, setReadLocally] = useState<Record<string, true>>({});

  const isPrincipal = mode === "principal" || session?.principal.role === "principal" || session?.principal.role === "system_admin";
  const queryKey = queryKeys.announcements(mode, isPrincipal);

  const query = useQuery({
    queryKey,
    queryFn: () => (mode === "guardian" ? api.guardianAnnouncements() : api.announcements(isPrincipal ? { manage: true } : undefined))
  });

  const readMut = useMutation({
    mutationFn: async (ids: string[]) => {
      await Promise.all(ids.map((id) => api.markAnnouncementRead(id)));
    },
    onMutate: (ids) => setReadLocally((all) => ({ ...all, ...Object.fromEntries(ids.map((id) => [id, true as const])) })),
    onSettled: () => void queryClient.invalidateQueries({ queryKey })
  });

  const createMut = useMutation({
    mutationFn: (payload: { title: string; body: string; audiences: NonNullable<Announcement["audiences"]>; publish: boolean }) =>
      api.createAnnouncement(payload),
    onSuccess: () => {
      setCreateError(null);
      void queryClient.invalidateQueries({ queryKey: queryKeys.announcements(mode) });
    },
    onError: (err) => setCreateError(err instanceof Error ? err.message : "Duyuru oluşturulamadı.")
  });

  const announcements = useMemo(
    () => [...(query.data ?? [])].sort((a, b) => publishedTime(b) - publishedTime(a)),
    [query.data]
  );
  // Yönetici kendi yayınladığı duyuruları "okunmamış" olarak takip etmez.
  const isUnread = (item: Announcement) => !isPrincipal && !isDraft(item) && !item.readAt && !readLocally[item.id];
  const unread = announcements.filter(isUnread);
  const weekAgo = Date.now() - 7 * DAY;
  const recent = announcements.filter((item) => publishedTime(item) >= weekAgo).length;
  const drafts = announcements.filter(isDraft).length;

  const filters: { key: Filter; label: string; count?: number }[] = isPrincipal
    ? [
        { key: "every", label: "Tümü" },
        { key: "week", label: "Bu hafta", count: recent },
        { key: "drafts", label: "Taslak", count: drafts },
        { key: "teachers", label: "Öğretmenler" },
        { key: "guardians", label: "Veliler" }
      ]
    : [
        { key: "every", label: "Tümü" },
        { key: "unread", label: "Okunmamış", count: unread.length },
        { key: "week", label: "Bu hafta", count: recent }
      ];

  const q = search.trim().toLocaleLowerCase("tr-TR");
  const filtered = announcements.filter((item) => {
    if (filter === "unread" && !isUnread(item)) return false;
    if (filter === "week" && publishedTime(item) < weekAgo) return false;
    if (filter === "drafts" && !isDraft(item)) return false;
    if ((filter === "teachers" || filter === "guardians") && item.audience !== filter) return false;
    if (!q) return true;
    return `${item.title} ${item.body} ${announcementAudienceLabel(item.audience, item.audiences)}`.toLocaleLowerCase("tr-TR").includes(q);
  });

  const groups = GROUP_ORDER.map((key) => ({ key, items: filtered.filter((item) => groupOf(item) === key) })).filter((group) => group.items.length > 0);

  function toggle(item: Announcement) {
    const next = expandedId === item.id ? null : item.id;
    setExpandedId(next);
    if (next && isUnread(item)) readMut.mutate([item.id]);
  }

  return (
    <>
      <PageSheet
        header={
          <View style={styles.statRow}>
            {isPrincipal ? (
              <>
                <HeaderStat label="toplam" value={announcements.length} />
                <HeaderStat label="son 7 gün" value={recent} />
                <HeaderStat label="taslak" value={drafts} />
              </>
            ) : (
              <>
                <HeaderStat highlight={unread.length > 0} label="okunmamış" value={unread.length} />
                <HeaderStat label="son 7 gün" value={recent} />
                <HeaderStat label="toplam" value={announcements.length} />
              </>
            )}
          </View>
        }
        layout={layout}
        refreshing={query.isRefetching}
        subtitle={isPrincipal ? "Kurum duyurularını yönetin" : unread.length ? `${unread.length} okunmamış duyurunuz var` : "Tüm duyurular okundu"}
        title="Duyurular"
        trailing={
          isPrincipal ? (
            <Pressable
              accessibilityLabel="Yeni duyuru oluştur"
              accessibilityRole="button"
              onPress={() => {
                setCreateError(null);
                setCreateOpen(true);
              }}
              style={({ pressed }) => [styles.addBtn, pressed && styles.pressed]}
            >
              <Plus color={colors.primary} size={17} strokeWidth={2.6} />
              <Text style={styles.addBtnText}>Yeni</Text>
            </Pressable>
          ) : undefined
        }
        onRefresh={() => void query.refetch()}
      >
        <View style={styles.searchWrap}>
          <Search color={colors.textMuted} size={17} strokeWidth={2.2} />
          <TextInput
            onChangeText={setSearch}
            placeholder="Başlık ya da içerik ara"
            placeholderTextColor={colors.textMuted}
            style={styles.searchInput}
            value={search}
          />
          {search ? (
            <Pressable accessibilityLabel="Aramayı temizle" hitSlop={10} onPress={() => setSearch("")}>
              <X color={colors.textMuted} size={17} strokeWidth={2.2} />
            </Pressable>
          ) : null}
        </View>

        <View style={styles.filterRow}>
          {filters.map((item) => {
            const active = filter === item.key;
            return (
              <Pressable
                key={item.key}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => setFilter(item.key)}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{item.label}</Text>
                {item.count ? (
                  <View style={[styles.chipCount, active && styles.chipCountActive]}>
                    <Text style={[styles.chipCountText, active && styles.chipCountTextActive]}>{item.count}</Text>
                  </View>
                ) : null}
              </Pressable>
            );
          })}
        </View>

        {unread.length > 1 ? (
          <Pressable
            accessibilityRole="button"
            disabled={readMut.isPending}
            onPress={() => readMut.mutate(unread.map((item) => item.id))}
            style={({ pressed }) => [styles.readAll, pressed && styles.pressed]}
          >
            <CheckCheck color={accents.green.fg} size={16} strokeWidth={2.4} />
            <Text style={styles.readAllText}>Tümünü okundu işaretle</Text>
          </Pressable>
        ) : null}

        {query.isLoading ? <LoadingBlock /> : null}
        {query.isError ? <ErrorState message={query.error.message} onRetry={() => void query.refetch()} /> : null}

        {!query.isLoading && !query.isError && groups.length === 0 ? (
          <View style={styles.empty}>
            <View style={styles.emptyIcon}>
              <Megaphone color={accents.blue.fg} size={22} strokeWidth={2.2} />
            </View>
            <Text style={styles.emptyTitle}>
              {announcements.length === 0 ? "Duyuru yok" : filter === "unread" && !q ? "Hepsi okundu" : "Sonuç bulunamadı"}
            </Text>
            <Text style={styles.emptyText}>
              {announcements.length === 0
                ? "Henüz yayınlanmış bir duyuru bulunmuyor."
                : filter === "unread" && !q
                  ? "Okunmamış duyurunuz kalmadı."
                  : "Arama ya da filtreye uyan duyuru bulunamadı."}
            </Text>
          </View>
        ) : null}

        {groups.map((group) => (
          <View key={group.key} style={styles.group}>
            <View style={styles.groupHead}>
              <Text style={styles.groupTitle}>{GROUP_LABELS[group.key]}</Text>
              <Text style={styles.groupCount}>{group.items.length}</Text>
            </View>
            <TabletColumns>
              {group.items.map((item) => (
                <AnnouncementCard
                  key={item.id}
                  expanded={expandedId === item.id}
                  isPrincipal={isPrincipal}
                  item={item}
                  unread={isUnread(item)}
                  onToggle={() => toggle(item)}
                />
              ))}
            </TabletColumns>
          </View>
        ))}
      </PageSheet>

      {isPrincipal ? (
        <AnnouncementCreateSheet
          error={createError}
          onClose={() => setCreateOpen(false)}
          onSubmit={async (payload) => {
            setCreateError(null);
            await createMut.mutateAsync(payload);
          }}
          saving={createMut.isPending}
          visible={createOpen}
        />
      ) : null}
    </>
  );
}

function HeaderStat({ label, value, highlight }: { label: string; value: number; highlight?: boolean }) {
  return (
    <View style={[styles.stat, highlight && styles.statHighlight]}>
      <Text style={[styles.statValue, highlight && styles.statValueHighlight]}>{value}</Text>
      <Text numberOfLines={1} style={[styles.statLabel, highlight && styles.statLabelHighlight]}>
        {label}
      </Text>
    </View>
  );
}

function AnnouncementCard({
  item,
  expanded,
  isPrincipal,
  unread,
  onToggle
}: {
  item: Announcement;
  expanded: boolean;
  isPrincipal: boolean;
  unread: boolean;
  onToggle: () => void;
}) {
  const accent = audienceAccent(item.audience);
  const draft = isDraft(item);
  const long = item.body.length > 120;
  const preview = long && !expanded ? `${item.body.slice(0, 120).trimEnd()}…` : item.body;
  const dateLabel = item.publishedAt ? relativeDate(item.publishedAt) : item.status === "scheduled" ? "Planlandı" : "Taslak";
  const target = item.targetCount ?? 0;
  const readRatio = target > 0 ? Math.min(1, (item.readCount ?? 0) / target) : 0;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ expanded }}
      onPress={onToggle}
      style={({ pressed }) => [styles.card, unread && styles.cardUnread, pressed && styles.pressed]}
    >
      <View style={styles.cardTop}>
        <View style={[styles.cardIcon, { backgroundColor: draft ? colors.background : accent.bg }]}>
          <Megaphone color={draft ? colors.textMuted : accent.fg} size={18} strokeWidth={2.2} />
          {unread ? <View style={styles.unreadDot} /> : null}
        </View>
        <View style={styles.cardCopy}>
          <Text style={[styles.cardTitle, unread && styles.cardTitleUnread]}>{item.title}</Text>
          <View style={styles.metaRow}>
            <View style={[styles.pill, { backgroundColor: accent.bg }]}>
              <Users color={accent.fg} size={11} strokeWidth={2.4} />
              <Text style={[styles.pillText, { color: accent.fg }]}>{announcementAudienceLabel(item.audience, item.audiences)}</Text>
            </View>
            {draft ? (
              <View style={[styles.pill, { backgroundColor: colors.background }]}>
                <Text style={[styles.pillText, { color: colors.textMuted }]}>{item.status === "scheduled" ? "Planlı" : "Taslak"}</Text>
              </View>
            ) : null}
            {unread ? (
              <View style={[styles.pill, { backgroundColor: accents.orange.bg }]}>
                <Text style={[styles.pillText, { color: accents.orange.fg }]}>Yeni</Text>
              </View>
            ) : null}
            <Text style={styles.date}>{dateLabel}</Text>
          </View>
        </View>
        {expanded ? <ChevronUp color={colors.textMuted} size={18} strokeWidth={2.2} /> : <ChevronDown color={colors.textMuted} size={18} strokeWidth={2.2} />}
      </View>

      <Text style={[styles.body, expanded && styles.bodyExpanded]}>{preview}</Text>
      {long && !expanded ? <Text style={styles.readMore}>Devamını oku</Text> : null}
      {expanded && item.publishedAt ? <Text style={styles.fullDate}>{formatDate(item.publishedAt)} tarihinde yayınlandı</Text> : null}

      {isPrincipal && !draft && item.targetCount != null ? (
        <View style={styles.readRow}>
          <View style={styles.readTrack}>
            <View style={[styles.readFill, { width: `${Math.round(readRatio * 100)}%` }]} />
          </View>
          <Text style={styles.readText}>
            {item.readCount ?? 0}/{target} okudu
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  statRow: { flexDirection: "row", gap: 8 },
  stat: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 16,
    backgroundColor: "rgba(255,255,255,0.14)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.24)",
    gap: 1
  },
  statHighlight: { backgroundColor: "#fff", borderColor: "#fff" },
  statValue: { fontSize: 20, fontWeight: "700", color: "#fff", letterSpacing: -0.3 },
  statValueHighlight: { color: accents.orange.fg },
  statLabel: { fontSize: 11.5, fontWeight: "500", color: "rgba(255,255,255,0.86)" },
  statLabelHighlight: { color: colors.textMuted },
  addBtn: { flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 13, paddingVertical: 8, borderRadius: 999, backgroundColor: "#fff" },
  addBtnText: { fontSize: 13.5, fontWeight: "700", color: colors.primary },
  pressed: { opacity: 0.86 },

  searchWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    paddingHorizontal: 14,
    minHeight: 46,
    borderRadius: 14,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border
  },
  searchInput: { flex: 1, fontSize: 14.5, color: colors.text, paddingVertical: 10 },
  filterRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border
  },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontSize: 12.5, fontWeight: "600", color: colors.textMuted },
  chipTextActive: { color: "#fff" },
  chipCount: { minWidth: 20, paddingHorizontal: 5, paddingVertical: 1, borderRadius: 999, backgroundColor: colors.background, alignItems: "center" },
  chipCountActive: { backgroundColor: "rgba(255,255,255,0.22)" },
  chipCountText: { fontSize: 11, fontWeight: "700", color: colors.textMuted },
  chipCountTextActive: { color: "#fff" },
  readAll: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, backgroundColor: accents.green.bg },
  readAllText: { fontSize: 12.5, fontWeight: "700", color: accents.green.fg },

  group: { gap: 10 },
  groupHead: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 2 },
  groupTitle: { fontSize: 13, fontWeight: "700", color: colors.textMuted, textTransform: "uppercase", letterSpacing: 0.5 },
  groupCount: { fontSize: 12, fontWeight: "700", color: colors.textMuted },

  card: { backgroundColor: colors.surface, borderRadius: 20, borderWidth: 1, borderColor: colors.border, padding: 14, gap: 9 },
  cardUnread: { borderColor: accents.orange.fg },
  cardTop: { flexDirection: "row", alignItems: "flex-start", gap: 11 },
  cardIcon: { width: 40, height: 40, borderRadius: 13, alignItems: "center", justifyContent: "center" },
  unreadDot: {
    position: "absolute",
    top: -3,
    right: -3,
    width: 11,
    height: 11,
    borderRadius: 6,
    backgroundColor: accents.orange.fg,
    borderWidth: 2,
    borderColor: colors.surface
  },
  cardCopy: { flex: 1, gap: 7 },
  cardTitle: { fontSize: 15.5, fontWeight: "600", color: colors.text, lineHeight: 20, letterSpacing: -0.2 },
  cardTitleUnread: { fontWeight: "700" },
  metaRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 },
  pill: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  pillText: { fontSize: 11, fontWeight: "700" },
  date: { fontSize: 11.5, fontWeight: "500", color: colors.textMuted },
  body: { fontSize: 13.5, lineHeight: 20, color: colors.textMuted },
  bodyExpanded: { color: colors.text },
  readMore: { fontSize: 12.5, fontWeight: "700", color: colors.primary },
  fullDate: { fontSize: 11.5, fontWeight: "500", color: colors.textMuted },
  readRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  readTrack: { flex: 1, height: 6, borderRadius: 999, backgroundColor: colors.background, overflow: "hidden" },
  readFill: { height: 6, borderRadius: 999, backgroundColor: accents.green.fg },
  readText: { fontSize: 11.5, fontWeight: "600", color: colors.textMuted },

  empty: { alignItems: "center", gap: 6, paddingVertical: 34, paddingHorizontal: 22, borderRadius: 20, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  emptyIcon: { width: 48, height: 48, borderRadius: 16, backgroundColor: accents.blue.bg, alignItems: "center", justifyContent: "center", marginBottom: 4 },
  emptyTitle: { fontSize: 15.5, fontWeight: "700", color: colors.text },
  emptyText: { fontSize: 13, color: colors.textMuted, textAlign: "center", lineHeight: 19 }
});
