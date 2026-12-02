import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { useGuardian } from "@/features/guardian/GuardianContext";
import { GuardianPage } from "@/features/guardian/GuardianPage";
import { AttendanceRecordGrid } from "@/features/shared/AttendanceRecordGrid";
import { api } from "@/shared/api/client";
import { queryKeys } from "@/shared/api/queryKeys";
import type { GuardianAttendanceRecord } from "@/shared/api/types";
import { EmptyState } from "@/shared/ui/EmptyState";
import { ErrorState } from "@/shared/ui/ErrorState";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import { SheetStats } from "@/shared/ui/SheetStats";
import { SearchBar } from "@/shared/ui/SearchBar";

export function GuardianAttendanceScreen() {
  const { selectedChildId } = useGuardian();
  const [search, setSearch] = useState("");

  const query = useQuery({
    queryKey: queryKeys.guardianAttendance(selectedChildId),
    queryFn: () => api.guardianStudentAttendance(selectedChildId),
    enabled: Boolean(selectedChildId)
  });

  const records = useMemo(
    () => [...(query.data?.records ?? [])].sort((a, b) => b.date.localeCompare(a.date)),
    [query.data]
  );
  const filtered = useMemo(() => {
    const q = search.trim().toLocaleLowerCase("tr-TR");
    if (!q) return records;
    return records.filter((r) => r.lesson.toLocaleLowerCase("tr-TR").includes(q) || r.date.includes(q));
  }, [records, search]);

  const count = (status: GuardianAttendanceRecord["status"]) => records.filter((r) => r.status === status).length;
  const absent = count("absent");
  const late = count("late");
  const excused = count("excused");

  return (
    <GuardianPage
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
      title="Devamsızlık"
      onRefresh={() => void query.refetch()}
    >
      {records.length > 4 ? <SearchBar onChangeText={setSearch} placeholder="Ders veya tarih ara..." value={search} /> : null}
      {query.isLoading ? <LoadingBlock /> : null}
      {query.isError ? <ErrorState message={query.error.message} onRetry={() => void query.refetch()} /> : null}
      {!query.isLoading && !query.isError && filtered.length === 0 ? (
        <EmptyState
          message={
            records.length === 0
              ? "Öğretmenler yoklama aldıkça kayıtlar burada görünür."
              : "Aramanızla eşleşen kayıt bulunamadı."
          }
          title={records.length === 0 ? "Devamsızlık kaydı yok" : "Kayıt bulunamadı"}
        />
      ) : null}

      <AttendanceRecordGrid records={filtered} />
    </GuardianPage>
  );
}
