import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { WeekSchedule } from "@/features/shared/WeekSchedule";
import { StudentHero } from "@/features/student/StudentHero";
import { useStudentProfile } from "@/features/student/useStudentProfile";
import { api } from "@/shared/api/client";
import { queryKeys } from "@/shared/api/queryKeys";
import { ErrorState } from "@/shared/ui/ErrorState";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import { Screen } from "@/shared/ui/Screen";

export function StudentScheduleScreen() {
  const profileQ = useStudentProfile();
  const query = useQuery({ queryKey: queryKeys.studentSchedule, queryFn: () => api.studentSchedule() });
  const lessons = useMemo(() => query.data?.lessons ?? [], [query.data]);

  return (
    <Screen refreshing={query.isRefetching} topInsetExtra={6} onRefresh={() => void query.refetch()}>
      <StudentHero
        subtitle={`${lessons.length} ders saati${profileQ.data ? ` · ${profileQ.data.className}` : ""}`}
        title="Ders programım"
      />
      {query.isLoading ? <LoadingBlock /> : null}
      {query.isError ? <ErrorState message={query.error.message} onRetry={() => void query.refetch()} /> : null}
      <WeekSchedule
        emptyMessage="Ders programın henüz yayınlanmadı."
        lessons={lessons}
        ready={!query.isLoading && !query.isError}
      />
    </Screen>
  );
}
