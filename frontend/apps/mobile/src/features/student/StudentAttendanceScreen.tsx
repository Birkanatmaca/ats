import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { AttendanceRecordGrid } from "@/features/shared/AttendanceRecordGrid";
import { StudentHero, StudentHeroStat } from "@/features/student/StudentHero";
import { api } from "@/shared/api/client";
import { queryKeys } from "@/shared/api/queryKeys";
import type { GuardianAttendanceRecord } from "@/shared/api/types";
import { colors } from "@/shared/theme/colors";
import { EmptyState } from "@/shared/ui/EmptyState";
import { ErrorState } from "@/shared/ui/ErrorState";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import { Screen } from "@/shared/ui/Screen";

export function StudentAttendanceScreen() {
  const query = useQuery({ queryKey: queryKeys.studentAttendance, queryFn: () => api.studentAttendance() });

  const records = useMemo(
    () => [...(query.data?.records ?? [])].sort((a, b) => b.date.localeCompare(a.date)),
    [query.data]
  );
  const count = (status: GuardianAttendanceRecord["status"]) => records.filter((r) => r.status === status).length;
  const absent = count("absent");
  const late = count("late");
  const excused = count("excused");

  return (
    <Screen refreshing={query.isRefetching} topInsetExtra={6} onRefresh={() => void query.refetch()}>
      <StudentHero
        subtitle={absent + late === 0 ? "Devamsızlığın yok, böyle devam!" : "Yoklama kayıtların aşağıda"}
        title="Devamsızlık"
      >
        <StudentHeroStat label="gelmedi" tone={absent ? colors.danger : undefined} value={String(absent)} />
        <StudentHeroStat label="geç kaldı" tone={late ? colors.warning : undefined} value={String(late)} />
        <StudentHeroStat label="izinli" value={String(excused)} />
      </StudentHero>

      {query.isLoading ? <LoadingBlock /> : null}
      {query.isError ? <ErrorState message={query.error.message} onRetry={() => void query.refetch()} /> : null}
      {!query.isLoading && !query.isError && records.length === 0 ? (
        <EmptyState message="Öğretmenlerin yoklama aldıkça kayıtların burada görünür." title="Yoklama kaydı yok" />
      ) : null}

      <AttendanceRecordGrid records={records} />
    </Screen>
  );
}
