import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { AttendanceRecordGrid } from "@/features/shared/AttendanceRecordGrid";
import { api } from "@/shared/api/client";
import { queryKeys } from "@/shared/api/queryKeys";
import type { GuardianAttendanceRecord } from "@/shared/api/types";
import { EmptyState } from "@/shared/ui/EmptyState";
import { ErrorState } from "@/shared/ui/ErrorState";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import { PageSheet } from "@/shared/ui/PageSheet";
import { SheetStats } from "@/shared/ui/SheetStats";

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
    <PageSheet
      header={
        <SheetStats
          items={[
            { label: "Gelmedi", value: absent, alert: absent > 0 },
            { label: "Geç kaldı", value: late },
            { label: "İzinli", value: excused }
          ]}
        />
      }
      refreshing={query.isRefetching}
      subtitle={absent + late === 0 ? "Devamsızlığın yok, böyle devam!" : `${records.length} yoklama kaydı`}
      title="Devamsızlık"
      onRefresh={() => void query.refetch()}
    >
      {query.isLoading ? <LoadingBlock /> : null}
      {query.isError ? <ErrorState message={query.error.message} onRetry={() => void query.refetch()} /> : null}
      {!query.isLoading && !query.isError && records.length === 0 ? (
        <EmptyState message="Öğretmenlerin yoklama aldıkça kayıtların burada görünür." title="Yoklama kaydı yok" />
      ) : null}

      <AttendanceRecordGrid records={records} />
    </PageSheet>
  );
}
