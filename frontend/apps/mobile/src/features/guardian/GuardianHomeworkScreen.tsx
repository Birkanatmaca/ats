import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { GuardianPage } from "@/features/guardian/GuardianPage";
import { useResponsiveLayout } from "@/shared/ui/useResponsiveLayout";
import { useGuardian } from "@/features/guardian/GuardianContext";
import { HomeworkCard } from "@/features/homework/HomeworkCard";
import { HomeworkDetailContent } from "@/features/homework/HomeworkDetailContent";
import { HomeworkSegmentedFilter } from "@/features/homework/HomeworkSegmentedFilter";
import { HomeworkStatusPill } from "@/features/homework/HomeworkStatusPill";
import { countBySegment, itemsForSegment, type HomeworkSegment } from "@/features/homework/homeworkUtils";
import { api } from "@/shared/api/client";
import { queryKeys } from "@/shared/api/queryKeys";
import type { StudentHomeworkItem } from "@/shared/api/types";
import { colors, radius } from "@/shared/theme/colors";
import { BottomSheet } from "@/shared/ui/BottomSheet";
import { EmptyState } from "@/shared/ui/EmptyState";
import { ErrorState } from "@/shared/ui/ErrorState";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import { SheetStats } from "@/shared/ui/SheetStats";

const EMPTY: Record<HomeworkSegment, string> = {
  todo: "Bekleyen ödev yok.",
  submitted: "Değerlendirme bekleyen teslim yok.",
  graded: "Henüz değerlendirilmiş ödev yok."
};

export function GuardianHomeworkScreen() {
  const { selectedChildId } = useGuardian();
  const { isTablet, columnWidth } = useResponsiveLayout();
  const [segment, setSegment] = useState<HomeworkSegment>("todo");
  const [open, setOpen] = useState<StudentHomeworkItem | null>(null);
  const [sheetVisible, setSheetVisible] = useState(false);

  const query = useQuery({
    queryKey: queryKeys.guardianHomework(selectedChildId),
    queryFn: () => api.guardianStudentHomework(selectedChildId),
    enabled: Boolean(selectedChildId)
  });

  const items = query.data ?? [];
  const counts = countBySegment(items);
  const visible = itemsForSegment(items, segment);

  return (
    <GuardianPage
      header={
        <SheetStats
          items={[
            { label: "Yapılacak", value: counts.todo, alert: items.some((item) => item.status === "overdue") },
            { label: "Teslim edildi", value: counts.submitted },
            { label: "Notlandı", value: counts.graded }
          ]}
        />
      }
      refreshing={query.isRefetching}
      title="Ödevler"
      onRefresh={() => void query.refetch()}
    >
      <HomeworkSegmentedFilter counts={counts} value={segment} onChange={setSegment} />

      {query.isLoading ? <LoadingBlock /> : null}
      {query.isError ? <ErrorState message={query.error.message} onRetry={() => void query.refetch()} /> : null}
      {!query.isLoading && !query.isError && visible.length === 0 ? (
        <EmptyState message="Ödev durumu değiştikçe bu liste güncellenir." title={EMPTY[segment]} />
      ) : null}

      <View style={styles.grid}>
        {visible.map((item) => (
          <View key={item.assignment.id} style={isTablet ? { width: columnWidth } : styles.full}>
            <HomeworkCard
              item={item}
              onPress={() => {
                setOpen(item);
                setSheetVisible(true);
              }}
            />
          </View>
        ))}
      </View>

      <BottomSheet
        footer={
          <Pressable onPress={() => setSheetVisible(false)} style={({ pressed }) => [styles.closeBtn, pressed && styles.pressed]}>
            <Text style={styles.closeBtnText}>Kapat</Text>
          </Pressable>
        }
        headerAccessory={open ? <HomeworkStatusPill status={open.status} /> : undefined}
        subtitle={open ? [open.assignment.course, open.assignment.className].filter(Boolean).join(" · ") : undefined}
        title={open?.assignment.title}
        visible={sheetVisible}
        onClose={() => setSheetVisible(false)}
      >
        <ScrollView bounces={false} contentContainerStyle={styles.sheetBody} showsVerticalScrollIndicator={false}>
          {open ? <HomeworkDetailContent item={open} /> : null}
          {open && !open.submission ? (
            <View style={styles.note}>
              <Text style={styles.noteText}>
                {open.status === "overdue"
                  ? "Bu ödev henüz teslim edilmedi ve teslim tarihi geçti."
                  : "Bu ödev henüz teslim edilmedi."}{" "}
                Teslimi öğrenci kendi hesabından yapar.
              </Text>
            </View>
          ) : null}
        </ScrollView>
      </BottomSheet>
    </GuardianPage>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 12, alignItems: "flex-start" },
  full: { width: "100%" },
  sheetBody: { paddingHorizontal: 20, paddingBottom: 16, gap: 16 },
  note: { padding: 12, borderRadius: radius.md, backgroundColor: colors.surfaceAlt, borderWidth: 1, borderColor: colors.border },
  noteText: { fontSize: 13, lineHeight: 18, color: colors.textSecondary, fontWeight: "400" },
  closeBtn: {
    minHeight: 50,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.primary
  },
  closeBtnText: { fontSize: 15, fontWeight: "600", color: "#fff" },
  pressed: { opacity: 0.85 }
});
