import { useRouter } from "expo-router";
import { ChevronRight, NotebookPen, Plus } from "lucide-react-native";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { Observation } from "@/shared/api/types";
import { accentFor, accents, colors } from "@/shared/theme/colors";
import { categoryLabel, formatDate } from "@/shared/utils/labels";

type Props = {
  observations: Observation[];
};

function initials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toLocaleUpperCase("tr-TR") ?? "")
    .join("");
}

/** Öğretmenin son gözlemleri: öğrenci baş harfleri, not özeti ve kategori rozeti. */
export function TeacherRecentObservationsPanel({ observations }: Props) {
  const router = useRouter();
  const recent = observations.slice(0, 3);
  const openAll = () => router.push("/(app)/teacher/(tabs)/observations");

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <View style={styles.headLeft}>
          <View style={[styles.headIcon, { backgroundColor: accents.violet.bg }]}>
            <NotebookPen color={accents.violet.fg} size={18} strokeWidth={2.2} />
          </View>
          <View>
            <Text style={styles.title}>Son gözlemler</Text>
            <Text style={styles.subtitle}>
              {observations.length === 0 ? "Henüz kayıt yok" : `${observations.length} kayıt`}
            </Text>
          </View>
        </View>
        <Pressable
          accessibilityLabel="Tüm gözlemler"
          accessibilityRole="button"
          hitSlop={8}
          onPress={openAll}
          style={({ pressed }) => [styles.link, pressed && styles.pressed]}
        >
          <Text style={styles.linkText}>Tümü</Text>
          <ChevronRight color={colors.primaryText} size={15} strokeWidth={2.4} />
        </Pressable>
      </View>

      {recent.length === 0 ? (
        <Pressable accessibilityRole="button" onPress={openAll} style={({ pressed }) => [styles.emptyRow, pressed && styles.pressed]}>
          <View style={styles.emptyIcon}>
            <Plus color={colors.primaryText} size={18} strokeWidth={2.4} />
          </View>
          <Text style={styles.emptyText}>İlk gözleminizi ekleyin</Text>
        </Pressable>
      ) : (
        <View>
          {recent.map((item, index) => (
            <Pressable
              key={item.id}
              accessibilityLabel={`${item.studentName}, ${categoryLabel(item.category)}`}
              accessibilityRole="button"
              onPress={openAll}
              style={({ pressed }) => [styles.row, index > 0 && styles.rowDivider, pressed && styles.pressed]}
            >
              <View style={[styles.avatar, { backgroundColor: accentFor(item.studentName).bg }]}>
                <Text style={[styles.avatarText, { color: accentFor(item.studentName).fg }]}>{initials(item.studentName)}</Text>
              </View>
              <View style={styles.main}>
                <View style={styles.nameRow}>
                  <Text numberOfLines={1} style={styles.student}>
                    {item.studentName}
                  </Text>
                  <Text style={styles.date}>{formatDate(item.createdAt)}</Text>
                </View>
                {item.note ? (
                  <Text numberOfLines={2} style={styles.note}>
                    {item.note}
                  </Text>
                ) : null}
                <View style={[styles.chip, { backgroundColor: accentFor(item.category).bg }]}>
                  <Text style={[styles.chipText, { color: accentFor(item.category).fg }]}>{categoryLabel(item.category)}</Text>
                </View>
              </View>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 18,
    gap: 12
  },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  headLeft: { flexDirection: "row", alignItems: "center", gap: 12 },
  headIcon: { width: 38, height: 38, borderRadius: 13, alignItems: "center", justifyContent: "center" },
  title: { fontSize: 17, fontWeight: "600", color: colors.text, letterSpacing: -0.2 },
  subtitle: { fontSize: 12.5, color: colors.textMuted, marginTop: 1 },
  link: { flexDirection: "row", alignItems: "center", gap: 2, minHeight: 32 },
  linkText: { fontSize: 13, fontWeight: "600", color: colors.primaryText },
  pressed: { opacity: 0.6 },
  emptyRow: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 48 },
  emptyIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.primarySoft
  },
  emptyText: { fontSize: 14, fontWeight: "500", color: colors.textSecondary },
  row: { flexDirection: "row", alignItems: "flex-start", gap: 12, paddingVertical: 12 },
  rowDivider: { borderTopWidth: 1, borderTopColor: colors.border },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.primarySoft
  },
  avatarText: { fontSize: 13.5, fontWeight: "700", color: colors.primaryText },
  main: { flex: 1, minWidth: 0, gap: 5 },
  nameRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  student: { flex: 1, fontSize: 15, fontWeight: "600", color: colors.text },
  date: { fontSize: 12, color: colors.textMuted, fontWeight: "500" },
  note: { fontSize: 13, lineHeight: 18, color: colors.textSecondary },
  chip: {
    alignSelf: "flex-start",
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: colors.surfaceAlt
  },
  chipText: { fontSize: 11.5, fontWeight: "600", color: colors.textSecondary }
});
