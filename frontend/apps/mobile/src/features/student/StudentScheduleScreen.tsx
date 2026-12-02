import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { WeekSchedulePage } from "@/features/shared/WeekSchedulePage";
import { useStudentProfile } from "@/features/student/useStudentProfile";
import { api } from "@/shared/api/client";
import { queryKeys } from "@/shared/api/queryKeys";

export function StudentScheduleScreen() {
  const profileQ = useStudentProfile();
  const query = useQuery({ queryKey: queryKeys.studentSchedule, queryFn: () => api.studentSchedule() });
  const lessons = useMemo(() => query.data?.lessons ?? [], [query.data]);

  return (
    <WeekSchedulePage
      emptyMessage="Ders programın henüz yayınlanmadı."
      error={query.isError ? query.error.message : null}
      lessons={lessons}
      loading={query.isLoading}
      refreshing={query.isRefetching}
      subtitle={`${profileQ.data ? `${profileQ.data.className} · ` : ""}haftada ${lessons.length} ders`}
      title="Ders programı"
      onRefresh={() => void query.refetch()}
      onRetry={() => void query.refetch()}
    />
  );
}
