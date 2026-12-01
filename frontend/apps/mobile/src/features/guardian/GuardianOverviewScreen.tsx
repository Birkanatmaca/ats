import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { CalendarDays, ClipboardCheck, Megaphone } from "lucide-react-native";
import { StyleSheet, Text, View } from "react-native";
import { useGuardian } from "@/features/guardian/GuardianContext";
import { ChildSelector } from "@/features/guardian/ChildSelector";
import { GuardianHomeworkCard } from "@/features/guardian/GuardianHomeworkCard";
import { focusLessonId, itemsForSegment, lessonMoment } from "@/features/homework/homeworkUtils";
import { AttendanceRecordRow } from "@/features/shared/AttendanceRecordGrid";
import { StudentLessonRow } from "@/features/student/StudentLessonRow";
import { StudentSectionCard } from "@/features/student/StudentSectionCard";
import { api } from "@/shared/api/client";
import { queryKeys } from "@/shared/api/queryKeys";
import { useAuth } from "@/shared/auth/AuthContext";
import { colors, radius, roleColors } from "@/shared/theme/colors";
import { EmptyState } from "@/shared/ui/EmptyState";
import { ErrorState } from "@/shared/ui/ErrorState";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import { HomeSheet, HomeSheetAvatar } from "@/shared/ui/HomeSheet";
import { useResponsiveLayout } from "@/shared/ui/useResponsiveLayout";
import { formatDate } from "@/shared/utils/labels";
import { currentWeekday, lessonsForDay, weekdayLabel } from "@/shared/utils/lessonSchedule";

function greeting(now = new Date()): string {
  const hour = now.getHours();
  if (hour < 11) return "Günaydın";
  if (hour < 18) return "Merhaba";
  return "İyi akşamlar";
}

function todayLabel(now = new Date()): string {
  return `${weekdayLabel(now.getDay())}, ${now.toLocaleDateString("tr-TR", { day: "numeric", month: "long" })}`;
}

export function GuardianOverviewScreen() {
  const router = useRouter();
  const { session } = useAuth();
  const { isTablet, columnWidth } = useResponsiveLayout();
  const { selectedChild, selectedChildId, loading, error, refetch } = useGuardian();
  const enabled = Boolean(selectedChildId);

  const scheduleQ = useQuery({
    queryKey: queryKeys.guardianSchedule(selectedChildId),
    queryFn: () => api.guardianStudentSchedule(selectedChildId),
    enabled
  });
  const attendanceQ = useQuery({
    queryKey: queryKeys.guardianAttendance(selectedChildId),
    queryFn: () => api.guardianStudentAttendance(selectedChildId),
    enabled
  });
  const homeworkQ = useQuery({
    queryKey: queryKeys.guardianHomework(selectedChildId),
    queryFn: () => api.guardianStudentHomework(selectedChildId),
    enabled
  });
  const announcementsQ = useQuery({
    queryKey: queryKeys.announcements("user", false),
    queryFn: () => api.announcements()
  });

  const queries = [scheduleQ, attendanceQ, homeworkQ, announcementsQ];
  const refreshing = queries.some((q) => q.isRefetching);
  const onRefresh = () => {
    refetch();
    queries.forEach((q) => void q.refetch());
  };

  const now = new Date();
  const firstName = (session?.principal.name ?? "").trim().split(/\s+/)[0] ?? "";
  const title = firstName ? `${greeting(now)}, ${firstName}` : greeting(now);

  if (loading) {
    return (
      <HomeSheet eyebrow={todayLabel(now)} subtitle="Bilgiler yükleniyor…" title={title}>
        <LoadingBlock />
      </HomeSheet>
    );
  }

  if (!selectedChild) {
    return (
      <HomeSheet eyebrow={todayLabel(now)} refreshing={false} title={title} onRefresh={refetch}>
        {error ? <ErrorState message={error} onRetry={refetch} /> : null}
        <EmptyState
          message="Çocuğunuzu görebilmek için okul yönetiminin hesabınızı öğrenciyle eşleştirmesi gerekir."
          title="Bu hesaba bağlı öğrenci yok"
        />
      </HomeSheet>
    );
  }

  const todayLessons = lessonsForDay(scheduleQ.data?.lessons ?? [], currentWeekday());
  const focusId = focusLessonId(todayLessons, now);
  const todo = itemsForSegment(homeworkQ.data ?? [], "todo");
  const overdue = todo.filter((item) => item.status === "overdue").length;
  const records = [...(attendanceQ.data?.records ?? [])].sort((a, b) => b.date.localeCompare(a.date));
  const absences = records.filter((r) => r.status === "absent" || r.status === "late").length;
  const announcements = (announcementsQ.data ?? []).slice(0, 3);

  const half = isTablet ? { width: columnWidth } : ({ width: "100%" } as const);

  return (
    <HomeSheet
      eyebrow={todayLabel(now)}
      refreshing={refreshing}
      stats={[
        { label: "ders bugün", value: scheduleQ.isLoading ? "…" : String(todayLessons.length) },
        { label: "ödev bekliyor", value: homeworkQ.isLoading ? "…" : String(todo.length), alert: overdue > 0 },
        { label: "devamsızlık", value: attendanceQ.isLoading ? "…" : String(absences), alert: absences > 0 }
      ]}
      subtitle={`${selectedChild.fullName} · ${selectedChild.className} · No ${selectedChild.schoolNumber}`}
      title={title}
      leading={<HomeSheetAvatar name={selectedChild.fullName} />}
      onRefresh={onRefresh}
    >
      <ChildSelector />
      {error ? <ErrorState message={error} onRetry={refetch} /> : null}

      <View style={styles.grid}>
        <StudentSectionCard
          actionLabel="Program"
          icon={CalendarDays}
          style={half}
          title="Bugünkü dersler"
          tone={{ fg: colors.info, bg: colors.infoSoft }}
          onAction={() => router.push("/(app)/guardian/schedule" as never)}
        >
          {scheduleQ.isLoading ? (
            <LoadingBlock />
          ) : scheduleQ.isError ? (
            <ErrorState message={scheduleQ.error.message} onRetry={() => void scheduleQ.refetch()} />
          ) : todayLessons.length === 0 ? (
            <Text style={styles.emptyText}>Bugün ders görünmüyor.</Text>
          ) : (
            <View style={styles.list}>
              {todayLessons.map((lesson) => (
                <StudentLessonRow
                  key={lesson.id}
                  focused={lesson.id === focusId}
                  lesson={lesson}
                  moment={lessonMoment(lesson, now)}
                />
              ))}
            </View>
          )}
        </StudentSectionCard>

        <View style={half}>
          <GuardianHomeworkCard studentId={selectedChildId} />
        </View>

        <StudentSectionCard
          actionLabel="Tümü"
          icon={ClipboardCheck}
          style={half}
          title="Son yoklama kayıtları"
          tone={{ fg: roleColors.guardian.main, bg: roleColors.guardian.soft }}
          onAction={() => router.push("/(app)/guardian/attendance" as never)}
        >
          {attendanceQ.isLoading ? (
            <LoadingBlock />
          ) : attendanceQ.isError ? (
            <ErrorState message={attendanceQ.error.message} onRetry={() => void attendanceQ.refetch()} />
          ) : records.length === 0 ? (
            <Text style={styles.emptyText}>Henüz yoklama kaydı yok.</Text>
          ) : (
            <View style={styles.list}>
              {records.slice(0, 3).map((record) => (
                <AttendanceRecordRow key={record.id} flat record={record} />
              ))}
            </View>
          )}
        </StudentSectionCard>

        <StudentSectionCard
          icon={Megaphone}
          style={half}
          title="Son duyurular"
          tone={{ fg: colors.warning, bg: colors.warningSoft }}
          onAction={() => router.push("/(app)/guardian/announcements" as never)}
        >
          {announcementsQ.isLoading ? (
            <LoadingBlock />
          ) : announcementsQ.isError ? (
            <ErrorState message={announcementsQ.error.message} onRetry={() => void announcementsQ.refetch()} />
          ) : announcements.length === 0 ? (
            <Text style={styles.emptyText}>Yeni duyuru yok.</Text>
          ) : (
            <View style={styles.list}>
              {announcements.map((item) => (
                <View key={item.id} style={styles.announcement}>
                  {item.publishedAt ? <Text style={styles.announcementDate}>{formatDate(item.publishedAt)}</Text> : null}
                  <Text numberOfLines={1} style={styles.announcementTitle}>
                    {item.title}
                  </Text>
                  <Text numberOfLines={2} style={styles.announcementBody}>
                    {item.body}
                  </Text>
                </View>
              ))}
            </View>
          )}
        </StudentSectionCard>
      </View>
    </HomeSheet>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 12, alignItems: "flex-start" },
  list: { gap: 8 },
  emptyText: { fontSize: 14, color: colors.textMuted, lineHeight: 20 },
  announcement: {
    gap: 3,
    padding: 12,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border
  },
  announcementDate: { fontSize: 12, color: colors.textMuted, fontWeight: "500" },
  announcementTitle: { fontSize: 15, fontWeight: "600", color: colors.text },
  announcementBody: { fontSize: 13, color: colors.textSecondary, lineHeight: 18 }
});
