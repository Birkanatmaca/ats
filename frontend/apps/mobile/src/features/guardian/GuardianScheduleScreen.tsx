import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { useGuardian } from "@/features/guardian/GuardianContext";
import { GuardianHero } from "@/features/guardian/GuardianHero";
import { WeekSchedule } from "@/features/shared/WeekSchedule";
import { api } from "@/shared/api/client";
import { queryKeys } from "@/shared/api/queryKeys";
import { roleColors } from "@/shared/theme/colors";
import { EmptyState } from "@/shared/ui/EmptyState";
import { ErrorState } from "@/shared/ui/ErrorState";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import { Screen } from "@/shared/ui/Screen";

export function GuardianScheduleScreen() {
  const { selectedChildId, selectedChild } = useGuardian();

  const query = useQuery({
    queryKey: queryKeys.guardianSchedule(selectedChildId),
    queryFn: () => api.guardianStudentSchedule(selectedChildId),
    enabled: Boolean(selectedChildId)
  });
  const lessons = useMemo(() => query.data?.lessons ?? [], [query.data]);

  return (
    <Screen refreshing={query.isRefetching} topInsetExtra={6} onRefresh={() => void query.refetch()}>
      <GuardianHero
        subtitle={
          selectedChild ? `${selectedChild.fullName} · ${selectedChild.className} · ${lessons.length} ders saati` : undefined
        }
        title="Ders programı"
      />
      {!selectedChildId ? <EmptyState message="Bu hesaba bağlı öğrenci bulunamadı." title="Öğrenci yok" /> : null}
      {query.isLoading ? <LoadingBlock /> : null}
      {query.isError ? <ErrorState message={query.error.message} onRetry={() => void query.refetch()} /> : null}
      {selectedChildId ? (
        <WeekSchedule accent={roleColors.guardian.main} lessons={lessons} ready={!query.isLoading && !query.isError} />
      ) : null}
    </Screen>
  );
}
