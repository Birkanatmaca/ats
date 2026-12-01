import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { HomeworkCard } from "@/features/homework/HomeworkCard";
import { HomeworkSegmentedFilter } from "@/features/homework/HomeworkSegmentedFilter";
import { countBySegment, itemsForSegment, type HomeworkSegment } from "@/features/homework/homeworkUtils";
import { StudentHero, StudentHeroStat } from "@/features/student/StudentHero";
import { StudentHomeworkSheet } from "@/features/student/StudentHomeworkSheet";
import { api } from "@/shared/api/client";
import { queryKeys } from "@/shared/api/queryKeys";
import { colors, roleColors } from "@/shared/theme/colors";
import { EmptyState } from "@/shared/ui/EmptyState";
import { ErrorState } from "@/shared/ui/ErrorState";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import { Screen } from "@/shared/ui/Screen";
import { CONTENT_MAX_WIDTH, useResponsiveLayout } from "@/shared/ui/useResponsiveLayout";

const EMPTY: Record<HomeworkSegment, { title: string; message: string }> = {
  todo: { title: "Yapılacak ödev yok", message: "Yeni ödev verildiğinde burada görünecek." },
  submitted: { title: "Bekleyen teslim yok", message: "Teslim ettiğin ve henüz değerlendirilmeyen ödevler burada durur." },
  graded: { title: "Henüz değerlendirme yok", message: "Öğretmenin puan ve geri bildirim verdiğinde burada görürsün." }
};

export function StudentHomeworkScreen() {
  const { isTablet, columnWidth } = useResponsiveLayout();
  const [segment, setSegment] = useState<HomeworkSegment>("todo");
  const [openId, setOpenId] = useState<string | null>(null);

  const query = useQuery({ queryKey: queryKeys.studentHomework, queryFn: () => api.studentHomework() });
  const items = query.data ?? [];
  const counts = countBySegment(items);
  const visible = itemsForSegment(items, segment);
  const overdue = items.filter((item) => item.status === "overdue").length;
  const openItem = items.find((item) => item.assignment.id === openId) ?? null;

  return (
    <Screen
      contentMaxWidth={CONTENT_MAX_WIDTH}
      refreshing={query.isRefetching}
      topInsetExtra={6}
      onRefresh={() => void query.refetch()}
    >
      <StudentHero
        subtitle={
          counts.todo === 0
            ? "Bekleyen ödevin yok, harika!"
            : overdue > 0
              ? `${overdue} ödevin teslim tarihi geçti`
              : `${counts.todo} ödev seni bekliyor`
        }
        title="Ödevlerim"
      >
        <StudentHeroStat label="yapılacak" tone={overdue > 0 ? colors.danger : undefined} value={String(counts.todo)} />
        <StudentHeroStat label="teslim edildi" value={String(counts.submitted)} />
        <StudentHeroStat label="notlandı" tone={colors.success} value={String(counts.graded)} />
      </StudentHero>

      <HomeworkSegmentedFilter counts={counts} value={segment} onChange={setSegment} />

      {query.isLoading ? <LoadingBlock /> : null}
      {query.isError ? <ErrorState message={query.error.message} onRetry={() => void query.refetch()} /> : null}
      {!query.isLoading && !query.isError && visible.length === 0 ? (
        <EmptyState message={EMPTY[segment].message} title={EMPTY[segment].title} />
      ) : null}

      <View style={styles.grid}>
        {visible.map((item) => (
          <HomeworkCard
            key={item.assignment.id}
            item={item}
            style={isTablet ? { width: columnWidth } : styles.full}
            onPress={() => setOpenId(item.assignment.id)}
          />
        ))}
      </View>

      <StudentHomeworkSheet item={openItem} onClose={() => setOpenId(null)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  full: { width: "100%" }
});
