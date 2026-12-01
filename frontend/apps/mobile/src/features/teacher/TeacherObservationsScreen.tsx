import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, Plus, Search, X } from "lucide-react-native";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { TeacherObservationCreateSheet } from "@/features/teacher/TeacherObservationCreateSheet";
import { api } from "@/shared/api/client";
import { queryKeys } from "@/shared/api/queryKeys";
import type { Observation } from "@/shared/api/types";
import { useAuth } from "@/shared/auth/AuthContext";
import { tabBarClearance } from "@/shared/navigation/tabBarMetrics";
import { accentFor, colors } from "@/shared/theme/colors";
import { ErrorState } from "@/shared/ui/ErrorState";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import { PageSheet } from "@/shared/ui/PageSheet";
import { platformShadow } from "@/shared/ui/platformShadow";
import { TabletColumns } from "@/shared/ui/TabletColumns";
import { useIsTablet } from "@/shared/ui/useResponsiveLayout";
import { categoryLabel, formatDate } from "@/shared/utils/labels";

const PAGE_SIZE = 20;

function initials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toLocaleUpperCase("tr-TR") ?? "")
    .join("");
}

/**
 * Öğretmenin gözlemleri. Üstte mavi alanda üç özet sayı, altında beyaz alanda arama,
 * kategori etiketleri ve gözlem kartları. Sağ alttaki düğme yeni gözlem akışını açar.
 */
export function TeacherObservationsScreen() {
  const { session } = useAuth();
  const insets = useSafeAreaInsets();
  const isTablet = useIsTablet();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [shown, setShown] = useState(PAGE_SIZE);

  const obsQ = useQuery({ queryKey: queryKeys.teacherObservations, queryFn: () => api.observations() });

  const mine = useMemo(
    () =>
      (obsQ.data ?? [])
        .filter((item) => item.authorId === session?.principal.userId || item.authorName === session?.principal.name)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [obsQ.data, session]
  );

  const stats = useMemo(() => {
    const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    return {
      total: mine.length,
      recent: mine.filter((item) => new Date(item.createdAt).getTime() >= weekAgo).length,
      students: new Set(mine.map((item) => item.studentId)).size
    };
  }, [mine]);

  // Yalnızca kayıtlarda geçen kategoriler etiket olarak gösterilir.
  const categories = useMemo(() => [...new Set(mine.map((item) => item.category))], [mine]);

  const filtered = useMemo(() => {
    const q = search.trim().toLocaleLowerCase("tr-TR");
    return mine.filter((item) => {
      if (category && item.category !== category) return false;
      if (!q) return true;
      return `${item.studentName} ${item.className} ${categoryLabel(item.category)} ${item.note}`
        .toLocaleLowerCase("tr-TR")
        .includes(q);
    });
  }, [mine, search, category]);

  const createMut = useMutation({
    mutationFn: (payload: { studentId: string; category: string; note: string }) => api.createObservation(payload),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: queryKeys.teacherObservations })
  });

  const header = (
    <View style={styles.stats}>
      <Stat label="toplam" value={stats.total} />
      <Stat label="son 7 gün" value={stats.recent} />
      <Stat label="öğrenci" value={stats.students} />
    </View>
  );

  return (
    <View style={styles.root}>
      <PageSheet
        header={header}
        refreshing={obsQ.isRefetching}
        subtitle="Öğrenciler hakkında tuttuğunuz notlar"
        title="Gözlemler"
        onRefresh={() => void obsQ.refetch()}
      >
        {obsQ.isLoading ? <LoadingBlock /> : null}
        {obsQ.isError ? <ErrorState message={obsQ.error.message} onRetry={() => void obsQ.refetch()} /> : null}

        {mine.length > 0 ? (
          <>
            <View style={styles.search}>
              <Search color={colors.textMuted} size={18} strokeWidth={2.2} />
              <TextInput
                autoCorrect={false}
                onChangeText={(value) => {
                  setSearch(value);
                  setShown(PAGE_SIZE);
                }}
                placeholder="Öğrenci, sınıf ya da not ara"
                placeholderTextColor={colors.textMuted}
                style={styles.searchInput}
                value={search}
              />
              {search ? (
                <Pressable accessibilityLabel="Aramayı temizle" hitSlop={8} onPress={() => setSearch("")}>
                  <X color={colors.textMuted} size={17} strokeWidth={2.2} />
                </Pressable>
              ) : null}
            </View>

            {categories.length > 1 ? (
              <ScrollView horizontal contentContainerStyle={styles.chips} showsHorizontalScrollIndicator={false} style={styles.chipScroll}>
                <Chip active={!category} label="Tümü" onPress={() => setCategory("")} />
                {categories.map((value) => (
                  <Chip
                    key={value}
                    active={category === value}
                    label={categoryLabel(value)}
                    tone={accentFor(value)}
                    onPress={() => setCategory(category === value ? "" : value)}
                  />
                ))}
              </ScrollView>
            ) : null}

            <View style={styles.heading}>
              <Text style={styles.headingTitle}>{search || category ? "Sonuçlar" : "Tüm gözlemler"}</Text>
              <Text style={styles.headingCount}>{filtered.length} kayıt</Text>
            </View>
          </>
        ) : null}

        {!obsQ.isLoading && !obsQ.isError && mine.length === 0 ? (
          <View style={styles.empty}>
            <View style={styles.emptyIcon}>
              <Plus color={colors.primaryText} size={24} strokeWidth={2.2} />
            </View>
            <Text style={styles.emptyTitle}>Henüz gözleminiz yok</Text>
            <Text style={styles.emptyText}>Sağ alttaki düğmeyle bir öğrenci seçip ilk gözleminizi yazın.</Text>
          </View>
        ) : null}

        {mine.length > 0 && filtered.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>Sonuç bulunamadı</Text>
            <Text style={styles.emptyText}>Aramayı ya da kategori seçimini değiştirin.</Text>
          </View>
        ) : null}

        <TabletColumns>
          {filtered.slice(0, shown).map((item) => (
            <ObservationCard
              key={item.id}
              expanded={expandedId === item.id}
              observation={item}
              onToggle={() => setExpandedId((current) => (current === item.id ? null : item.id))}
            />
          ))}
        </TabletColumns>

        {filtered.length > shown ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => setShown((current) => current + PAGE_SIZE)}
            style={({ pressed }) => [styles.more, pressed && styles.pressed]}
          >
            <Text style={styles.moreText}>Daha fazla göster ({filtered.length - shown})</Text>
          </Pressable>
        ) : null}
      </PageSheet>

      <Pressable
        accessibilityLabel="Yeni gözlem ekle"
        accessibilityRole="button"
        onPress={() => setCreateOpen(true)}
        style={({ pressed }) => [
          styles.fab,
          { bottom: isTablet ? insets.bottom + 28 : tabBarClearance(insets.bottom) + 10 },
          platformShadow("0 10px 24px rgba(29,78,216,0.36)", {
            shadowColor: "#1d4ed8",
            shadowOffset: { width: 0, height: 8 },
            shadowOpacity: 0.32,
            shadowRadius: 14,
            elevation: 8
          }),
          pressed && styles.fabPressed
        ]}
      >
        <Plus color="#ffffff" size={20} strokeWidth={2.6} />
        <Text style={styles.fabText}>Yeni gözlem</Text>
      </Pressable>

      <TeacherObservationCreateSheet
        saving={createMut.isPending}
        visible={createOpen}
        onClose={() => setCreateOpen(false)}
        onSubmit={async (payload) => {
          await createMut.mutateAsync(payload);
        }}
      />
    </View>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text numberOfLines={1} style={styles.statLabel}>
        {label}
      </Text>
    </View>
  );
}

function Chip({
  label,
  active,
  tone,
  onPress
}: {
  label: string;
  active: boolean;
  tone?: { fg: string; bg: string };
  onPress: () => void;
}) {
  const fg = tone?.fg ?? colors.primaryText;
  const bg = tone?.bg ?? colors.primarySoft;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={[styles.chip, active && { backgroundColor: bg, borderColor: fg }]}
    >
      {tone ? <View style={[styles.chipDot, { backgroundColor: fg }]} /> : null}
      <Text style={[styles.chipText, active && { color: fg, fontWeight: "600" }]}>{label}</Text>
    </Pressable>
  );
}

function ObservationCard({ observation, expanded, onToggle }: { observation: Observation; expanded: boolean; onToggle: () => void }) {
  const person = accentFor(observation.studentName);
  const tone = accentFor(observation.category);
  const long = observation.note.length > 110;

  return (
    <Pressable
      accessibilityLabel={`${observation.studentName}, ${categoryLabel(observation.category)}`}
      accessibilityRole="button"
      disabled={!long}
      onPress={onToggle}
      style={({ pressed }) => [styles.card, pressed && long && styles.pressed]}
    >
      <View style={styles.cardHead}>
        <View style={[styles.avatar, { backgroundColor: person.bg }]}>
          <Text style={[styles.avatarText, { color: person.fg }]}>{initials(observation.studentName)}</Text>
        </View>
        <View style={styles.cardCopy}>
          <Text numberOfLines={1} style={styles.name}>
            {observation.studentName}
          </Text>
          <Text numberOfLines={1} style={styles.meta}>
            {[observation.className, formatDate(observation.createdAt)].filter(Boolean).join(" · ")}
          </Text>
        </View>
        <View style={[styles.tag, { backgroundColor: tone.bg }]}>
          <Text numberOfLines={1} style={[styles.tagText, { color: tone.fg }]}>
            {categoryLabel(observation.category)}
          </Text>
        </View>
      </View>
      <Text numberOfLines={expanded ? undefined : 3} style={styles.note}>
        {observation.note}
      </Text>
      {long ? (
        <View style={styles.expand}>
          <Text style={styles.expandText}>{expanded ? "Daha az göster" : "Devamını oku"}</Text>
          <ChevronDown
            color={colors.primaryText}
            size={15}
            strokeWidth={2.4}
            style={expanded ? styles.flipped : undefined}
          />
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  stats: { flexDirection: "row", gap: 8 },
  stat: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 18,
    backgroundColor: "rgba(255,255,255,0.16)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.22)",
    gap: 1
  },
  statValue: { fontSize: 24, fontWeight: "700", color: "#ffffff", letterSpacing: -0.5 },
  statLabel: { fontSize: 12, fontWeight: "600", color: "rgba(255,255,255,0.88)" },
  search: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 50,
    paddingHorizontal: 14,
    borderRadius: 16,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border
  },
  searchInput: { flex: 1, fontSize: 15, color: colors.text, paddingVertical: 10 },
  chipScroll: { flexGrow: 0 },
  chips: { gap: 8 },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    minHeight: 36,
    paddingHorizontal: 13,
    borderRadius: 999,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border
  },
  chipDot: { width: 7, height: 7, borderRadius: 4 },
  chipText: { fontSize: 13, fontWeight: "500", color: colors.textSecondary },
  heading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 2, marginTop: 4 },
  headingTitle: { fontSize: 16, fontWeight: "600", color: colors.text, letterSpacing: -0.2 },
  headingCount: { fontSize: 13, fontWeight: "500", color: colors.textMuted },
  empty: {
    alignItems: "center",
    gap: 6,
    paddingVertical: 32,
    paddingHorizontal: 22,
    borderRadius: 22,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border
  },
  emptyIcon: {
    width: 54,
    height: 54,
    borderRadius: 27,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.primarySoft,
    marginBottom: 4
  },
  emptyTitle: { fontSize: 16, fontWeight: "600", color: colors.text },
  emptyText: { fontSize: 13.5, lineHeight: 19, color: colors.textMuted, textAlign: "center" },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    gap: 12
  },
  cardHead: { flexDirection: "row", alignItems: "center", gap: 12 },
  avatar: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  avatarText: { fontSize: 15, fontWeight: "700" },
  cardCopy: { flex: 1, minWidth: 0, gap: 1 },
  name: { fontSize: 16, fontWeight: "600", color: colors.text },
  meta: { fontSize: 12.5, color: colors.textMuted },
  tag: { maxWidth: 140, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  tagText: { fontSize: 11.5, fontWeight: "600" },
  note: { fontSize: 14.5, lineHeight: 21, color: colors.textSecondary },
  expand: { flexDirection: "row", alignItems: "center", gap: 3 },
  expandText: { fontSize: 13, fontWeight: "600", color: colors.primaryText },
  flipped: { transform: [{ rotate: "180deg" }] },
  more: {
    minHeight: 46,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 16,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border
  },
  moreText: { fontSize: 14, fontWeight: "600", color: colors.primaryText },
  pressed: { opacity: 0.6 },
  fab: {
    position: "absolute",
    right: 18,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 54,
    paddingLeft: 18,
    paddingRight: 22,
    borderRadius: 27,
    backgroundColor: colors.primary
  },
  fabPressed: { opacity: 0.9, transform: [{ scale: 0.97 }] },
  fabText: { fontSize: 15, fontWeight: "600", color: "#ffffff" }
});
