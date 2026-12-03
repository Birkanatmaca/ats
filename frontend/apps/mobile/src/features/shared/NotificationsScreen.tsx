import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter, type Href } from "expo-router";
import { BellOff, CheckCheck, ChevronRight, Inbox, Search, Settings, Trash2, X } from "lucide-react-native";
import { useMemo, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { Alert } from "@/shared/ui/alert";
import { TOPIC_META } from "@/features/shared/notificationTopicMeta";
import { api } from "@/shared/api/client";
import { queryKeys } from "@/shared/api/queryKeys";
import { useAuth } from "@/shared/auth/AuthContext";
import { resolveMobileShell } from "@/shared/auth/roleRoutes";
import { notificationTopic, notificationTopicLabel, type NotificationTopic } from "@/shared/push/pushCategories";
import { resolvePushRoute } from "@/shared/push/pushNavigation";
import { usePushPermission } from "@/shared/push/usePushPermission";
import { accents, colors, radius } from "@/shared/theme/colors";
import { ErrorState } from "@/shared/ui/ErrorState";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import { PageSheet } from "@/shared/ui/PageSheet";
import { formatDate } from "@/shared/utils/labels";

type NotificationItem = {
  id: string;
  title: string;
  body: string;
  kind: string;
  topic: NotificationTopic;
  readAt: string | null;
  createdAt: string;
};

type Filter = "all" | "unread" | NotificationTopic;

const DAY_MS = 24 * 60 * 60 * 1000;

function startOfDay(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

/** Listeyi "Bugün / Dün / Bu hafta / Daha eski" başlıklarına ayırır; sıra en yeniden eskiye. */
function groupByDay(items: NotificationItem[]) {
  const today = startOfDay(new Date());
  const groups: { label: string; items: NotificationItem[] }[] = [
    { label: "Bugün", items: [] },
    { label: "Dün", items: [] },
    { label: "Bu hafta", items: [] },
    { label: "Daha eski", items: [] }
  ];
  for (const item of items) {
    const time = new Date(item.createdAt).getTime();
    const index = Number.isNaN(time) || time < today - 6 * DAY_MS ? 3 : time >= today ? 0 : time >= today - DAY_MS ? 1 : 2;
    groups[index].items.push(item);
  }
  return groups.filter((group) => group.items.length > 0);
}

function formatWhen(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return formatDate(value);
  const minutes = Math.floor((Date.now() - date.getTime()) / 60_000);
  if (minutes < 1) return "Az önce";
  if (minutes < 60) return `${minutes} dk önce`;
  const clock = date.toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" });
  const today = startOfDay(new Date());
  if (date.getTime() >= today) return clock;
  if (date.getTime() >= today - DAY_MS) return `Dün ${clock}`;
  return formatDate(value);
}

export function NotificationsScreen({ mode, layout = "stack" }: { mode: "user" | "guardian"; layout?: "tab" | "stack" }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { session } = useAuth();
  const shell = session ? resolveMobileShell(session.principal.role) : null;
  const permission = usePushPermission();
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);

  const listKey = queryKeys.notifications(mode);
  const query = useQuery({
    queryKey: listKey,
    queryFn: async (): Promise<NotificationItem[]> => {
      const items = mode === "guardian" ? await api.guardianNotifications() : await api.notifications();
      return (items ?? [])
        .map((n) => ({
          id: n.id,
          title: n.title,
          body: n.body,
          kind: n.kind,
          topic: notificationTopic(n.kind),
          readAt: n.readAt ?? null,
          createdAt: n.createdAt
        }))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }
  });

  const markRead = (id: string) =>
    mode === "guardian" ? api.guardianNotificationMarkRead(id) : api.notificationMarkRead(id);

  const markMut = useMutation({
    mutationFn: markRead,
    // Okundu bilgisi hemen yansır; nokta ve rozet sunucu yanıtını beklemez.
    onMutate: (id) => {
      queryClient.setQueryData<NotificationItem[]>(listKey, (current) =>
        current?.map((item) => (item.id === id ? { ...item, readAt: item.readAt ?? new Date().toISOString() } : item))
      );
    },
    onSettled: () => void queryClient.invalidateQueries({ queryKey: listKey })
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) =>
      mode === "guardian" ? api.guardianNotificationDelete(id) : api.notificationDelete(id),
    onSuccess: (_data, id) => {
      setExpandedId((current) => (current === id ? null : current));
      void queryClient.invalidateQueries({ queryKey: listKey });
    },
    onError: (error) => Alert.alert("Silinemedi", error instanceof Error ? error.message : "Bildirim silinemedi.")
  });

  const notifications = query.data ?? [];
  const unreadCount = notifications.filter((n) => !n.readAt).length;

  // Yalnızca listede gerçekten bulunan konular filtre olarak çıkar.
  const topics = useMemo(() => {
    const seen = new Set<NotificationTopic>();
    for (const item of notifications) seen.add(item.topic);
    return [...seen];
  }, [notifications]);

  const filtered = useMemo(() => {
    const q = search.trim().toLocaleLowerCase("tr");
    return notifications.filter((item) => {
      if (filter === "unread" && item.readAt) return false;
      if (filter !== "all" && filter !== "unread" && item.topic !== filter) return false;
      if (!q) return true;
      return `${item.title} ${item.body} ${notificationTopicLabel(item.topic)}`.toLocaleLowerCase("tr").includes(q);
    });
  }, [notifications, filter, search]);

  const groups = useMemo(() => groupByDay(filtered), [filtered]);

  async function markAll() {
    setMarkingAll(true);
    try {
      const results = await Promise.allSettled(notifications.filter((n) => !n.readAt).map((n) => markRead(n.id)));
      if (results.some((result) => result.status === "rejected")) {
        Alert.alert("Bazıları işaretlenemedi", "Bağlantınızı kontrol edip yeniden deneyin.");
      }
    } finally {
      await queryClient.invalidateQueries({ queryKey: listKey });
      setMarkingAll(false);
    }
  }

  function confirmDelete(item: NotificationItem) {
    Alert.alert("Bildirimi sil", `"${item.title}" silinsin mi?`, [
      { text: "Vazgeç", style: "cancel" },
      { text: "Sil", style: "destructive", onPress: () => deleteMut.mutate(item.id) }
    ]);
  }

  /** Bildirimin ilgili ekranı; bildirimler ekranının kendisine dönüyorsa düğme gösterilmez. */
  function targetFor(item: NotificationItem): Href | null {
    if (!shell || shell === "super_admin_blocked" || item.topic === "general" || item.topic === "observation") return null;
    const route = resolvePushRoute(shell, { category: item.topic });
    return route && !String(route).endsWith("/notifications") ? route : null;
  }

  const settingsRoute = shell && shell !== "super_admin_blocked" && shell !== "driver" ? `/(app)/${shell}/notification-settings` : null;
  const permissionOff = permission.state?.status === "denied" || permission.state?.status === "undetermined";

  const filters: { key: Filter; label: string }[] = [
    { key: "all", label: "Tümü" },
    { key: "unread", label: unreadCount > 0 ? `Okunmamış · ${unreadCount}` : "Okunmamış" },
    ...(topics.length > 1 ? topics.map((topic) => ({ key: topic as Filter, label: notificationTopicLabel(topic) })) : [])
  ];

  return (
    <PageSheet
      header={
        <ScrollView horizontal contentContainerStyle={styles.headerChips} showsHorizontalScrollIndicator={false}>
          {filters.map((item) => {
            const active = filter === item.key;
            return (
              <Pressable
                key={item.key}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => setFilter(item.key)}
                style={[styles.headerChip, active && styles.headerChipActive]}
              >
                <Text style={[styles.headerChipText, active && styles.headerChipTextActive]}>{item.label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      }
      layout={layout}
      refreshing={query.isRefetching}
      subtitle={query.isSuccess ? (unreadCount > 0 ? `${unreadCount} okunmamış bildirim` : "Tümü okundu") : undefined}
      title="Bildirimler"
      trailing={
        settingsRoute ? (
          <Pressable
            accessibilityLabel="Bildirim ayarları"
            accessibilityRole="button"
            hitSlop={8}
            onPress={() => router.push(settingsRoute as never)}
            style={({ pressed }) => [styles.barBtn, pressed && styles.pressed]}
          >
            <Settings color="#ffffff" size={20} strokeWidth={2.1} />
          </Pressable>
        ) : undefined
      }
      onRefresh={() => void query.refetch()}
    >
      {permissionOff ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => void permission.enable()}
          style={({ pressed }) => [styles.permissionCard, pressed && styles.pressed]}
        >
          <View style={styles.permissionIcon}>
            <BellOff color={accents.amber.fg} size={18} strokeWidth={2.1} />
          </View>
          <View style={styles.permissionCopy}>
            <Text style={styles.permissionTitle}>Bu cihazda bildirimler kapalı</Text>
            <Text style={styles.permissionText}>
              Yeni bildirimler yalnızca uygulamayı açtığınızda görünür. Anında haberdar olmak için açın.
            </Text>
          </View>
          <ChevronRight color={colors.textMuted} size={18} strokeWidth={2} />
        </Pressable>
      ) : null}

      {query.isLoading ? (
        <LoadingBlock />
      ) : query.isError ? (
        <ErrorState message={query.error.message} onRetry={() => void query.refetch()} />
      ) : notifications.length === 0 ? (
        <View style={styles.emptyCard}>
          <View style={styles.emptyIcon}>
            <Inbox color={colors.primaryText} size={24} strokeWidth={2} />
          </View>
          <Text style={styles.emptyTitle}>Henüz bildirim yok</Text>
          <Text style={styles.emptyText}>Duyuru, yoklama ve destek güncellemeleri geldiğinde burada görünür.</Text>
        </View>
      ) : (
        <>
          <View style={styles.searchWrap}>
            <Search color={colors.textMuted} size={18} strokeWidth={2} />
            <TextInput
              accessibilityLabel="Bildirimlerde ara"
              autoCorrect={false}
              onChangeText={setSearch}
              placeholder="Bildirimlerde ara"
              placeholderTextColor={colors.textMuted}
              returnKeyType="search"
              style={styles.searchInput}
              value={search}
            />
            {search ? (
              <Pressable accessibilityLabel="Aramayı temizle" accessibilityRole="button" hitSlop={10} onPress={() => setSearch("")}>
                <X color={colors.textMuted} size={18} strokeWidth={2} />
              </Pressable>
            ) : null}
          </View>

          <View style={styles.toolbar}>
            <Text style={styles.toolbarCount}>{filtered.length} bildirim</Text>
            <Pressable
              accessibilityRole="button"
              disabled={unreadCount === 0 || markingAll}
              hitSlop={8}
              onPress={() => void markAll()}
              style={({ pressed }) => [styles.toolbarBtn, (unreadCount === 0 || markingAll) && styles.disabled, pressed && styles.pressed]}
            >
              {markingAll ? (
                <ActivityIndicator color={colors.accent} size="small" />
              ) : (
                <CheckCheck color={colors.accent} size={17} strokeWidth={2.2} />
              )}
              <Text style={styles.toolbarBtnText}>Tümünü okundu say</Text>
            </Pressable>
          </View>

          {groups.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyTitle}>{filter === "unread" && !search ? "Okunmamış bildirim kalmadı" : "Sonuç bulunamadı"}</Text>
              <Text style={styles.emptyText}>
                {filter === "unread" && !search ? "Tüm bildirimlerinizi okudunuz." : "Aramayı ya da filtreyi değiştirmeyi deneyin."}
              </Text>
            </View>
          ) : null}

          {groups.map((group) => (
            <View key={group.label} style={styles.group}>
              <Text accessibilityRole="header" style={styles.groupLabel}>
                {group.label}
              </Text>
              <View style={styles.groupCard}>
                {group.items.map((item, index) => (
                  <NotificationRow
                    key={item.id}
                    deleting={deleteMut.isPending && deleteMut.variables === item.id}
                    expanded={expandedId === item.id}
                    first={index === 0}
                    item={item}
                    target={targetFor(item)}
                    onDelete={() => confirmDelete(item)}
                    onOpen={(route) => router.push(route)}
                    onToggle={() => {
                      setExpandedId((current) => (current === item.id ? null : item.id));
                      if (!item.readAt) markMut.mutate(item.id);
                    }}
                  />
                ))}
              </View>
            </View>
          ))}
        </>
      )}
    </PageSheet>
  );
}

function NotificationRow({
  item,
  expanded,
  first,
  deleting,
  target,
  onToggle,
  onOpen,
  onDelete
}: {
  item: NotificationItem;
  expanded: boolean;
  first: boolean;
  deleting: boolean;
  target: Href | null;
  onToggle: () => void;
  onOpen: (route: Href) => void;
  onDelete: () => void;
}) {
  const meta = TOPIC_META[item.topic];
  const tone = accents[meta.accent];
  const unread = !item.readAt;

  return (
    <View style={[!first && styles.rowDivider, unread && styles.rowUnread]}>
      <Pressable
        accessibilityHint={expanded ? "Daraltmak için dokunun" : "Tamamını okumak için dokunun"}
        accessibilityLabel={`${unread ? "Okunmamış. " : ""}${item.title}. ${notificationTopicLabel(item.topic)}, ${formatWhen(item.createdAt)}`}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        onPress={onToggle}
        style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
      >
        <View style={[styles.rowIcon, { backgroundColor: tone.bg }]}>
          <meta.icon color={tone.fg} size={19} strokeWidth={2.1} />
        </View>
        <View style={styles.rowCopy}>
          <View style={styles.rowTitleLine}>
            <Text numberOfLines={expanded ? undefined : 1} style={[styles.rowTitle, unread && styles.rowTitleUnread]}>
              {item.title}
            </Text>
            {unread ? <View style={styles.unreadDot} /> : null}
          </View>
          <Text numberOfLines={expanded ? undefined : 2} style={[styles.rowBody, expanded && styles.rowBodyExpanded]}>
            {item.body}
          </Text>
          <Text style={styles.rowMeta}>
            <Text style={{ color: tone.fg, fontWeight: "600" }}>{notificationTopicLabel(item.topic)}</Text> · {formatWhen(item.createdAt)}
          </Text>
        </View>
      </Pressable>

      {expanded ? (
        <View style={styles.rowActions}>
          {target ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => onOpen(target)}
              style={({ pressed }) => [styles.actionBtn, styles.actionPrimary, pressed && styles.pressed]}
            >
              <Text style={styles.actionPrimaryText}>İlgili sayfayı aç</Text>
              <ChevronRight color={colors.primaryText} size={16} strokeWidth={2.2} />
            </Pressable>
          ) : (
            <View style={styles.actionSpacer} />
          )}
          <Pressable
            accessibilityLabel="Bildirimi sil"
            accessibilityRole="button"
            disabled={deleting}
            onPress={onDelete}
            style={({ pressed }) => [styles.actionBtn, styles.actionDanger, (pressed || deleting) && styles.pressed]}
          >
            {deleting ? <ActivityIndicator color={colors.danger} size="small" /> : <Trash2 color={colors.danger} size={16} strokeWidth={2.1} />}
            <Text style={styles.actionDangerText}>Sil</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.8 },
  disabled: { opacity: 0.45 },
  barBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.18)"
  },
  headerChips: { gap: 8, paddingRight: 8 },
  headerChip: {
    minHeight: 38,
    justifyContent: "center",
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.35)",
    backgroundColor: "rgba(255,255,255,0.14)"
  },
  headerChipActive: { backgroundColor: "#ffffff", borderColor: "#ffffff" },
  headerChipText: { fontSize: 13.5, fontWeight: "600", color: "#ffffff" },
  headerChipTextActive: { color: "#0f4bd0" },

  permissionCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface
  },
  permissionIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: accents.amber.bg
  },
  permissionCopy: { flex: 1, gap: 2 },
  permissionTitle: { fontSize: 14.5, fontWeight: "600", color: colors.text },
  permissionText: { fontSize: 13, lineHeight: 18, color: colors.textMuted },

  searchWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 46,
    paddingHorizontal: 14,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface
  },
  searchInput: { flex: 1, fontSize: 15, color: colors.text, paddingVertical: 10 },
  toolbar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 4 },
  toolbarCount: { fontSize: 13, fontWeight: "500", color: colors.textMuted },
  toolbarBtn: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 36 },
  toolbarBtnText: { fontSize: 13.5, fontWeight: "600", color: colors.accent },

  group: { gap: 8 },
  groupLabel: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.textMuted,
    textTransform: "uppercase",
    letterSpacing: 0.5,
    paddingHorizontal: 4,
    marginTop: 4
  },
  groupCard: {
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    overflow: "hidden"
  },
  rowDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  rowUnread: { backgroundColor: colors.primarySoft },
  row: { flexDirection: "row", gap: 12, padding: 14 },
  rowPressed: { opacity: 0.75 },
  rowIcon: { width: 40, height: 40, borderRadius: 13, alignItems: "center", justifyContent: "center" },
  rowCopy: { flex: 1, minWidth: 0, gap: 3 },
  rowTitleLine: { flexDirection: "row", alignItems: "center", gap: 8 },
  rowTitle: { flex: 1, fontSize: 15, lineHeight: 20, fontWeight: "500", color: colors.text },
  rowTitleUnread: { fontWeight: "700" },
  unreadDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: colors.coral },
  rowBody: { fontSize: 13.5, lineHeight: 19, color: colors.textMuted },
  rowBodyExpanded: { color: colors.textSecondary },
  rowMeta: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
  rowActions: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 14, paddingBottom: 14, paddingLeft: 66 },
  actionSpacer: { flex: 1 },
  actionBtn: {
    minHeight: 40,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 14,
    borderRadius: 12
  },
  actionPrimary: { flex: 1, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.primaryBorder },
  actionPrimaryText: { fontSize: 13.5, fontWeight: "600", color: colors.primaryText },
  actionDanger: { backgroundColor: colors.dangerSoft },
  actionDangerText: { fontSize: 13.5, fontWeight: "600", color: colors.danger },

  emptyCard: {
    alignItems: "center",
    gap: 8,
    paddingVertical: 32,
    paddingHorizontal: 24,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface
  },
  emptyIcon: {
    width: 52,
    height: 52,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.primarySoft,
    marginBottom: 4
  },
  emptyTitle: { fontSize: 16, fontWeight: "600", color: colors.text, textAlign: "center" },
  emptyText: { fontSize: 13.5, lineHeight: 19, color: colors.textMuted, textAlign: "center" }
});
