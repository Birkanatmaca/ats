import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { Bell, Megaphone } from "lucide-react-native";
import { TeacherActiveLessonCard } from "@/features/teacher/TeacherActiveLessonCard";
import { TeacherOgtaAiStrip } from "@/features/teacher/TeacherOgtaAiStrip";
import { TeacherOfflineSyncCard } from "@/features/teacher/TeacherOfflineSyncCard";
import { TeacherQuickActions } from "@/features/teacher/TeacherQuickActions";
import { TeacherRecentObservationsPanel } from "@/features/teacher/TeacherRecentObservationsPanel";
import { TeacherTodayLessonsPanel } from "@/features/teacher/TeacherTodayLessonsPanel";
import { api } from "@/shared/api/client";
import { useUnreadNotifications } from "@/shared/push/useUnreadNotifications";
import { queryKeys } from "@/shared/api/queryKeys";
import { useAuth } from "@/shared/auth/AuthContext";
import { ErrorState } from "@/shared/ui/ErrorState";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import { HomeSheet, HomeSheetAvatar, type HomeSheetAction } from "@/shared/ui/HomeSheet";
import { TabletColumns } from "@/shared/ui/TabletColumns";
import {
  currentWeekday,
  isLessonInAttendanceWindow,
  lessonsForDay,
  sortLessons
} from "@/shared/utils/lessonSchedule";

function greeting(now = new Date()): string {
  const hour = now.getHours();
  if (hour < 11) return "Günaydın";
  if (hour < 18) return "Merhaba";
  return "İyi akşamlar";
}

function todayLabel(now = new Date()): string {
  return now.toLocaleDateString("tr-TR", { weekday: "long", day: "numeric", month: "long" });
}

export function TeacherOverviewScreen() {
  const { session } = useAuth();
  const router = useRouter();
  const today = currentWeekday();

  const tenantQ = useQuery({ queryKey: queryKeys.tenant, queryFn: () => api.tenant() });
  const calendarQ = useQuery({ queryKey: queryKeys.teacherCalendar, queryFn: () => api.teacherCalendar() });
  const lessonQ = useQuery({ queryKey: queryKeys.teacherCurrentLesson, queryFn: () => api.currentLesson() });
  const obsQ = useQuery({ queryKey: queryKeys.teacherObservations, queryFn: () => api.observations() });
  const studentsQ = useQuery({ queryKey: queryKeys.teacherStudents, queryFn: () => api.teacherStudents() });
  const unreadQ = useUnreadNotifications("user");

  const lessons = sortLessons(calendarQ.data ?? []);
  const todayLessons = lessonsForDay(lessons, today);
  const activeLesson = lessonQ.data?.found ? lessonQ.data.lesson : undefined;
  const focusLesson =
    activeLesson ??
    todayLessons.find((lesson) => isLessonInAttendanceWindow(lesson)) ??
    // Sıradaki ders henüz bitmemiş ilk derstir; gün bittiyse geçmiş bir ders "sıradaki" gösterilmez.
    todayLessons.find((lesson) => new Date(lesson.endsAt).getTime() > Date.now()) ??
    null;
  const dayFinished = !focusLesson && todayLessons.length > 0;
  const focusLessonInWindow = focusLesson ? isLessonInAttendanceWindow(focusLesson) : false;

  const sessionQ = useQuery({
    queryKey: queryKeys.attendanceSession(focusLesson?.id ?? "none"),
    queryFn: () => api.getAttendanceSessionByLesson(focusLesson!.id),
    enabled: Boolean(focusLesson?.id && focusLessonInWindow),
    retry: false
  });

  const myObs = (obsQ.data ?? [])
    .filter((item) => item.authorId === session?.principal.userId || item.authorName === session?.principal.name)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const pendingAttendance = (sessionQ.data?.records ?? []).filter((record) => record.status === "unknown").length;
  const attendanceTotal = sessionQ.data?.records.length ?? 0;

  const refreshing =
    calendarQ.isRefetching || lessonQ.isRefetching || obsQ.isRefetching || studentsQ.isRefetching || sessionQ.isRefetching;
  const onRefresh = () => {
    void calendarQ.refetch();
    void lessonQ.refetch();
    void obsQ.refetch();
    void studentsQ.refetch();
    void unreadQ.refetch();
    if (focusLesson?.id && focusLessonInWindow) void sessionQ.refetch();
  };

  const fullName = session?.principal.name ?? "";
  const firstName = fullName.trim().split(/\s+/)[0] ?? "";
  const title = firstName ? `${greeting()}, ${firstName}` : greeting();
  const subtitle = `Öğretmen · ${tenantQ.data?.name ?? "Okulunuz"}`;
  const avatar = fullName ? <HomeSheetAvatar name={fullName} /> : undefined;
  const actions: HomeSheetAction[] = [
    { key: "announcements", label: "Duyurular", icon: Megaphone, onPress: () => router.push("/(app)/teacher/announcements" as never) },
    {
      key: "notifications",
      label: "Bildirimler",
      icon: Bell,
      badge: unreadQ.data ?? 0,
      onPress: () => router.push("/(app)/teacher/notifications" as never)
    }
  ];

  if (calendarQ.isLoading) {
    return (
      <HomeSheet actions={actions} eyebrow={todayLabel()} subtitle={subtitle} title={title} leading={avatar}>
        <LoadingBlock />
      </HomeSheet>
    );
  }

  return (
    <HomeSheet
      actions={actions}
      eyebrow={todayLabel()}
      refreshing={refreshing}
      stats={[
        { label: "ders bugün", value: String(todayLessons.length) },
        { label: "aktif sınıf", value: focusLesson?.className ?? "—" }
      ]}
      subtitle={subtitle}
      title={title}
      leading={avatar}
      onRefresh={onRefresh}
    >
      {calendarQ.isError ? <ErrorState message={calendarQ.error.message} onRetry={onRefresh} /> : null}

      <TabletColumns>
        <TeacherActiveLessonCard
          lesson={focusLesson}
          loading={sessionQ.isFetching && focusLessonInWindow}
          pendingCount={pendingAttendance}
          reason={dayFinished ? "Bugünkü dersleriniz tamamlandı." : lessonQ.data?.reason}
          totalCount={attendanceTotal}
        />
        <TeacherTodayLessonsPanel activeLessonId={activeLesson?.id} lessons={todayLessons} />
        <TeacherOgtaAiStrip />
        <TeacherRecentObservationsPanel observations={myObs} />
      </TabletColumns>

      <TeacherOfflineSyncCard />
      <TeacherQuickActions />
    </HomeSheet>
  );
}
