import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { TeacherAcademicResultsPanel } from "@/features/teacher/TeacherAcademicResultsPanel";
import { api } from "@/shared/api/client";
import { queryKeys } from "@/shared/api/queryKeys";
import { EmptyState } from "@/shared/ui/EmptyState";
import { ErrorState } from "@/shared/ui/ErrorState";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import { PageSheet } from "@/shared/ui/PageSheet";
import { sortLessons } from "@/shared/utils/lessonSchedule";

/** Sınav ve quiz puanlarının girildiği sayfa (önceden Dersler sayfasının içindeydi). */
export function TeacherGradesScreen() {
  const calendarQ = useQuery({ queryKey: queryKeys.teacherCalendar, queryFn: () => api.teacherCalendar() });
  const lessons = useMemo(() => sortLessons(calendarQ.data ?? []), [calendarQ.data]);

  return (
    <PageSheet
      layout="stack"
      refreshing={calendarQ.isRefetching}
      subtitle="Sınav ve quiz puanlarını kaydedin"
      title="Not girişi"
      onRefresh={() => void calendarQ.refetch()}
    >
      {calendarQ.isLoading ? <LoadingBlock /> : null}
      {calendarQ.isError ? <ErrorState message={calendarQ.error.message} onRetry={() => void calendarQ.refetch()} /> : null}
      {!calendarQ.isLoading && !calendarQ.isError && lessons.length === 0 ? (
        <EmptyState message="Not girebilmek için size atanmış bir ders olmalı." title="Ders bulunamadı" />
      ) : null}
      <TeacherAcademicResultsPanel lessons={lessons} />
    </PageSheet>
  );
}
