import { useSuspendedModules } from "@/shared/modules/suspendedModules";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/shared/api/client";
import { queryKeys } from "@/shared/api/queryKeys";
import { PrincipalAcademicOverviewCard } from "@/features/principal/PrincipalAcademicOverviewCard";
import { PrincipalBillingOverviewCard } from "@/features/principal/PrincipalBillingOverviewCard";
import { PrincipalGuidanceCasesCard } from "@/features/principal/PrincipalGuidanceCasesCard";
import { PrincipalLifeOverviewCard } from "@/features/principal/PrincipalLifeOverviewCard";
import { PrincipalOgtaAiStrip } from "@/features/principal/PrincipalOgtaAiStrip";
import { PrincipalPendingAttendanceCard } from "@/features/principal/PrincipalPendingAttendanceCard";
import { PrincipalQuickActions } from "@/features/principal/PrincipalQuickActions";
import { PrincipalServiceOverviewCard } from "@/features/principal/PrincipalServiceOverviewCard";
import { ErrorState } from "@/shared/ui/ErrorState";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import { useAuth } from "@/shared/auth/AuthContext";
import { HomeSheet, HomeSheetAvatar } from "@/shared/ui/HomeSheet";
import { TabletColumns } from "@/shared/ui/TabletColumns";

function greeting(now = new Date()): string {
  const hour = now.getHours();
  if (hour < 11) return "Günaydın";
  if (hour < 18) return "Merhaba";
  return "İyi akşamlar";
}

function todayLabel(now = new Date()): string {
  return now.toLocaleDateString("tr-TR", { weekday: "long", day: "numeric", month: "long" });
}

export function PrincipalOverviewScreen() {
  const suspended = useSuspendedModules();
  const { session } = useAuth();
  const summaryQ = useQuery({ queryKey: queryKeys.principalSummary, queryFn: () => api.dashboard() });
  const tenantQ = useQuery({ queryKey: queryKeys.tenant, queryFn: () => api.tenant() });

  const s = summaryQ.data;
  const onRefresh = () => {
    void summaryQ.refetch();
    void tenantQ.refetch();
  };

  const fullName = session?.principal.name ?? "";
  const firstName = fullName.trim().split(/\s+/)[0] ?? "";
  const title = firstName ? `${greeting()}, ${firstName}` : greeting();
  const subtitle = `Müdür · ${tenantQ.data?.name ?? "Okulunuz"}`;
  const avatar = fullName ? <HomeSheetAvatar name={fullName} /> : undefined;

  if (summaryQ.isLoading) {
    return (
      <HomeSheet eyebrow={todayLabel()} subtitle={subtitle} title={title} leading={avatar}>
        <LoadingBlock />
      </HomeSheet>
    );
  }

  return (
    <HomeSheet
      eyebrow={todayLabel()}
      refreshing={summaryQ.isRefetching}
      stats={[
        { label: "öğrenci", value: String(s?.activeStudents ?? 0) },
        { label: "öğretmen", value: String(s?.activeTeachers ?? 0) },
        { label: "yoklama", value: `%${s?.attendanceCompletionPct ?? 0}` },
        { label: "gelmeyen", value: String(s?.absentToday ?? 0), alert: (s?.absentToday ?? 0) > 0 }
      ]}
      subtitle={subtitle}
      title={title}
      leading={avatar}
      onRefresh={onRefresh}
    >
      {summaryQ.isError ? <ErrorState message={summaryQ.error.message} onRetry={onRefresh} /> : null}
      <TabletColumns>
        <PrincipalPendingAttendanceCard summary={s} />
        <PrincipalBillingOverviewCard />
        <PrincipalAcademicOverviewCard />
        <PrincipalLifeOverviewCard />
        {suspended.transport ? null : <PrincipalServiceOverviewCard />}
        {suspended.guidance ? null : <PrincipalGuidanceCasesCard />}
      </TabletColumns>
      <PrincipalOgtaAiStrip />
      <PrincipalQuickActions />
    </HomeSheet>
  );
}
