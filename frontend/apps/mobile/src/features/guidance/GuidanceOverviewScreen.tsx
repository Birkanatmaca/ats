import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { Bell, Megaphone } from "lucide-react-native";
import { GuidanceOgtaAiStrip } from "@/features/guidance/GuidanceOgtaAiStrip";
import { GuidanceOverviewStats } from "@/features/guidance/GuidanceOverviewStats";
import { GuidanceQuickActions } from "@/features/guidance/GuidanceQuickActions";
import { api } from "@/shared/api/client";
import { queryKeys } from "@/shared/api/queryKeys";
import { useAuth } from "@/shared/auth/AuthContext";
import { useUnreadNotifications } from "@/shared/push/useUnreadNotifications";
import { ErrorState } from "@/shared/ui/ErrorState";
import { HomeSheet, HomeSheetAvatar, type HomeSheetAction } from "@/shared/ui/HomeSheet";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import { TabletColumns } from "@/shared/ui/TabletColumns";

function greeting(now = new Date()): string {
  const hour = now.getHours();
  if (hour < 12) return "Günaydın";
  if (hour < 18) return "İyi günler";
  return "İyi akşamlar";
}

function todayLabel(now = new Date()): string {
  return now.toLocaleDateString("tr-TR", { weekday: "long", day: "numeric", month: "long" });
}

/** Rehberlik öğretmeninin ana sayfası: diğer rollerle aynı turuncu selamlama + beyaz alan düzeni. */
export function GuidanceOverviewScreen() {
  const router = useRouter();
  const { session } = useAuth();
  const tenantQ = useQuery({ queryKey: queryKeys.tenant, queryFn: () => api.tenant() });
  const unreadQ = useUnreadNotifications("user");
  const obsQ = useQuery({ queryKey: queryKeys.guidanceObservations, queryFn: () => api.observationsFiltered() });
  const studentsQ = useQuery({ queryKey: queryKeys.guidanceStudents, queryFn: () => api.guidanceStudents() });
  const notesQ = useQuery({ queryKey: queryKeys.guidanceNotes, queryFn: () => api.guidanceNotes() });
  const trackingsQ = useQuery({ queryKey: queryKeys.guidanceRiskTrackings, queryFn: () => api.guidanceRiskTrackings() });
  const plansQ = useQuery({ queryKey: queryKeys.guidanceSupportPlans, queryFn: () => api.guidanceSupportPlans() });

  const casesQ = useQuery({ queryKey: queryKeys.guidanceCases, queryFn: () => api.guidanceCases() });
  const caseStatsQ = useQuery({ queryKey: queryKeys.guidanceCaseStats, queryFn: () => api.guidanceCaseStats() });

  const openPlans = (plansQ.data ?? []).filter((item) => item.status === "open").length;
  const openCases = (casesQ.data ?? []).filter((item) => item.status !== "closed").length;

  const refreshing =
    obsQ.isRefetching ||
    studentsQ.isRefetching ||
    notesQ.isRefetching ||
    trackingsQ.isRefetching ||
    plansQ.isRefetching ||
    casesQ.isRefetching ||
    caseStatsQ.isRefetching;
  const onRefresh = () => {
    void obsQ.refetch();
    void studentsQ.refetch();
    void notesQ.refetch();
    void trackingsQ.refetch();
    void plansQ.refetch();
    void casesQ.refetch();
    void caseStatsQ.refetch();
    void unreadQ.refetch();
  };

  const fullName = session?.principal.name ?? "";
  const firstName = fullName.trim().split(/\s+/)[0] ?? "";
  const title = firstName ? `${greeting()}, ${firstName}` : greeting();
  const subtitle = `Rehber Öğretmeni · ${tenantQ.data?.name ?? "Okulunuz"}`;
  const avatar = fullName ? <HomeSheetAvatar name={fullName} /> : undefined;
  const actions: HomeSheetAction[] = [
    { key: "announcements", label: "Duyurular", icon: Megaphone, onPress: () => router.push("/(app)/guidance/announcements") },
    {
      key: "notifications",
      label: "Bildirimler",
      icon: Bell,
      badge: unreadQ.data ?? 0,
      onPress: () => router.push("/(app)/guidance/notifications")
    }
  ];

  if (obsQ.isLoading) {
    return (
      <HomeSheet actions={actions} eyebrow={todayLabel()} leading={avatar} subtitle={subtitle} title={title}>
        <LoadingBlock />
      </HomeSheet>
    );
  }

  const trackingCount = trackingsQ.data?.length ?? 0;
  const criticalCases = caseStatsQ.data?.criticalCount ?? 0;

  return (
    <HomeSheet
      actions={actions}
      eyebrow={todayLabel()}
      leading={avatar}
      refreshing={refreshing}
      stats={[
        { label: "öğrenci", value: String(studentsQ.data?.length ?? 0) },
        { label: "risk takibi", value: String(trackingCount), alert: trackingCount > 0 },
        { label: "açık vaka", value: String(openCases), alert: criticalCases > 0 }
      ]}
      subtitle={subtitle}
      title={title}
      onRefresh={onRefresh}
    >
      {obsQ.isError ? <ErrorState message={obsQ.error.message} onRetry={onRefresh} /> : null}
      <TabletColumns>
        <GuidanceOverviewStats
          data={{
            observationCount: obsQ.data?.length ?? 0,
            noteCount: notesQ.data?.length ?? 0,
            openPlanCount: openPlans,
            criticalCaseCount: criticalCases
          }}
        />
        <GuidanceOgtaAiStrip />
      </TabletColumns>
      <GuidanceQuickActions />
    </HomeSheet>
  );
}
