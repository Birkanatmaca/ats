import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { useGuardian } from "@/features/guardian/GuardianContext";
import { GuardianHero } from "@/features/guardian/GuardianHero";
import { AttendanceRecordGrid } from "@/features/shared/AttendanceRecordGrid";
import { StudentHeroStat } from "@/features/student/StudentHero";
import { api } from "@/shared/api/client";
import { queryKeys } from "@/shared/api/queryKeys";
import type { GuardianAttendanceRecord } from "@/shared/api/types";
import { colors } from "@/shared/theme/colors";
import { EmptyState } from "@/shared/ui/EmptyState";
import { ErrorState } from "@/shared/ui/ErrorState";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import { Screen } from "@/shared/ui/Screen";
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
    <Screen refreshing={query.isRefetching} topInsetExtra={6} onRefresh={() => void query.refetch()}>
      <GuardianHero title="Devamsızlık">
        <StudentHeroStat label="gelmedi" tone={absent ? colors.danger : undefined} value={String(absent)} />
        <StudentHeroStat label="geç kaldı" tone={late ? colors.warning : undefined} value={String(late)} />
        <StudentHeroStat label="izinli" value={String(excused)} />
      </GuardianHero>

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
    </Screen>
  );
}
