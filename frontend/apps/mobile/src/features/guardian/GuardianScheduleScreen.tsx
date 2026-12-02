import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { ChildSelector } from "@/features/guardian/ChildSelector";
import { useGuardian } from "@/features/guardian/GuardianContext";
import { WeekSchedulePage } from "@/features/shared/WeekSchedulePage";
import { api } from "@/shared/api/client";
import { queryKeys } from "@/shared/api/queryKeys";

export function GuardianScheduleScreen() {
  const { selectedChildId, selectedChild, loading } = useGuardian();

  const query = useQuery({
    queryKey: queryKeys.guardianSchedule(selectedChildId),
    queryFn: () => api.guardianStudentSchedule(selectedChildId),
    enabled: Boolean(selectedChildId)
  });
  const lessons = useMemo(() => query.data?.lessons ?? [], [query.data]);

  return (
    <WeekSchedulePage
      emptyMessage={selectedChildId ? "Ders programı henüz yayınlanmadı." : "Bu hesaba bağlı öğrenci bulunamadı."}
      error={query.isError ? query.error.message : null}
      lessons={lessons}
      loading={loading || query.isLoading}
      refreshing={query.isRefetching}
      subtitle={selectedChild ? `${selectedChild.fullName} · ${selectedChild.className} · haftada ${lessons.length} ders` : undefined}
      title="Ders programı"
      top={<ChildSelector />}
      onRefresh={() => void query.refetch()}
      onRetry={() => void query.refetch()}
    />
  );
}
