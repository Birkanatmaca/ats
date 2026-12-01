import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { BookOpen, CalendarDays, ChevronRight, ClipboardCheck, Megaphone, TrendingUp } from "lucide-react-native";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { HomeworkStatusPill } from "@/features/homework/HomeworkStatusPill";
import {
  dueRelativeLabel,
  focusLessonId,
  formatDueDate,
  homeworkStatusTone,
  itemsForSegment,
  lessonMoment
} from "@/features/homework/homeworkUtils";
import { StudentLessonRow } from "@/features/student/StudentLessonRow";
import { StudentSectionCard } from "@/features/student/StudentSectionCard";
import { useStudentProfile } from "@/features/student/useStudentProfile";
import { api } from "@/shared/api/client";
import { queryKeys } from "@/shared/api/queryKeys";
import { useAuth } from "@/shared/auth/AuthContext";
import { colors, radius, roleColors } from "@/shared/theme/colors";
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

export function StudentOverviewScreen() {
  const router = useRouter();
  const { session } = useAuth();
  const { isTablet, columnWidth } = useResponsiveLayout();

  const profileQ = useStudentProfile();
  const scheduleQ = useQuery({ queryKey: queryKeys.studentSchedule, queryFn: () => api.studentSchedule() });
  const homeworkQ = useQuery({ queryKey: queryKeys.studentHomework, queryFn: () => api.studentHomework() });
  const attendanceQ = useQuery({ queryKey: queryKeys.studentAttendance, queryFn: () => api.studentAttendance() });
  const academicQ = useQuery({ queryKey: queryKeys.studentAcademic, queryFn: () => api.studentAcademic(), retry: false });
  const announcementsQ = useQuery({
    queryKey: queryKeys.announcements("user", false),
    queryFn: () => api.announcements()
  });

  const queries = [profileQ, scheduleQ, homeworkQ, attendanceQ, academicQ, announcementsQ];
  const refreshing = queries.some((q) => q.isRefetching);
  const onRefresh = () => queries.forEach((q) => void q.refetch());

  const now = new Date();
  const fullName = profileQ.data?.fullName ?? session?.principal.name ?? "";
  const firstName = fullName.trim().split(/\s+/)[0] ?? "";

  const todayLessons = lessonsForDay(scheduleQ.data?.lessons ?? [], currentWeekday());
  const focusId = focusLessonId(todayLessons, now);

  const todo = itemsForSegment(homeworkQ.data ?? [], "todo");
  const overdueCount = todo.filter((item) => item.status === "overdue").length;
  const pendingCount = todo.length - overdueCount;

  const records = attendanceQ.data?.records ?? [];
  const absentCount = records.filter((r) => r.status === "absent").length;
  const lateCount = records.filter((r) => r.status === "late").length;

  const average = academicQ.data && academicQ.data.assessmentCount > 0 ? Math.round(academicQ.data.averagePercent) : null;
  const announcements = (announcementsQ.data ?? []).slice(0, 3);

  const classLine = profileQ.data
    ? `${profileQ.data.className} sınıfı · No ${profileQ.data.schoolNumber}`
    : profileQ.isLoading
      ? "Bilgilerin yükleniyor…"
      : undefined;

  const half = isTablet ? { width: columnWidth } : ({ width: "100%" } as const);

  return (
    <HomeSheet
      eyebrow={todayLabel(now)}
      refreshing={refreshing}
      stats={[
        { label: "ders bugün", value: String(todayLessons.length) },
        { label: "ödev bekliyor", value: homeworkQ.isLoading ? "…" : String(todo.length), alert: overdueCount > 0 },
        { label: "not ortalaması", value: average === null ? "—" : `%${average}` }
      ]}
      subtitle={classLine}
      title={firstName ? `${greeting(now)}, ${firstName}` : greeting(now)}
      leading={fullName ? <HomeSheetAvatar name={fullName} /> : undefined}
      onRefresh={onRefresh}
    >
      {profileQ.isError ? <ErrorState message={profileQ.error.message} onRetry={() => void profileQ.refetch()} /> : null}

      <View style={styles.grid}>
        <StudentSectionCard
          actionLabel="Program"
          icon={CalendarDays}
          style={half}
          title="Bugünkü derslerim"
          tone={{ fg: colors.info, bg: colors.infoSoft }}
          onAction={() => router.push("/(app)/student/schedule" as never)}
        >
          {scheduleQ.isLoading ? (
            <LoadingBlock />
          ) : scheduleQ.isError ? (
            <ErrorState message={scheduleQ.error.message} onRetry={() => void scheduleQ.refetch()} />
          ) : todayLessons.length === 0 ? (
            <Text style={styles.emptyText}>Bugün dersin yok. Keyfini çıkar!</Text>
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

        <StudentSectionCard
          actionLabel="Ödevler"
          icon={BookOpen}
          style={half}
          title="Yapılacak ödevler"
          tone={{ fg: roleColors.student.main, bg: roleColors.student.soft }}
          onAction={() => router.push("/(app)/student/homework" as never)}
        >
          {homeworkQ.isLoading ? (
            <LoadingBlock />
          ) : homeworkQ.isError ? (
            <ErrorState message={homeworkQ.error.message} onRetry={() => void homeworkQ.refetch()} />
          ) : todo.length === 0 ? (
            <Text style={styles.emptyText}>Bekleyen ödevin yok. Harika gidiyorsun!</Text>
          ) : (
            <>
              <View style={styles.countRow}>
                <View style={[styles.countBox, { backgroundColor: colors.infoSoft }]}>
                  <Text style={[styles.countValue, { color: colors.info }]}>{pendingCount}</Text>
                  <Text style={styles.countLabel}>bekliyor</Text>
                </View>
                <View style={[styles.countBox, { backgroundColor: overdueCount ? colors.dangerSoft : colors.surfaceAlt }]}>
                  <Text style={[styles.countValue, { color: overdueCount ? colors.danger : colors.textMuted }]}>
                    {overdueCount}
                  </Text>
                  <Text style={styles.countLabel}>gecikti</Text>
                </View>
              </View>
              <View style={styles.list}>
                {todo.slice(0, 3).map((item) => {
                  const tone = homeworkStatusTone(item.status);
                  return (
                    <Pressable
                      key={item.assignment.id}
                      accessibilityLabel={`${item.assignment.course}, ${item.assignment.title}`}
                      accessibilityRole="button"
                      onPress={() => router.push("/(app)/student/homework" as never)}
                      style={({ pressed }) => [styles.todoRow, pressed && styles.pressed]}
                    >
                      <View style={[styles.todoStripe, { backgroundColor: tone.fg }]} />
                      <View style={styles.todoCopy}>
                        <Text numberOfLines={1} style={styles.todoTitle}>
                          {item.assignment.title}
                        </Text>
                        <Text numberOfLines={1} style={[styles.todoMeta, { color: tone.fg }]}>
                          {item.assignment.course} · {formatDueDate(item.assignment.dueDate)} ·{" "}
                          {dueRelativeLabel(item.assignment.dueDate, now)}
                        </Text>
                      </View>
                      <ChevronRight color={colors.textMuted} size={18} strokeWidth={2.2} />
                    </Pressable>
                  );
                })}
              </View>
              {todo.length > 3 ? <Text style={styles.moreText}>+{todo.length - 3} ödev daha</Text> : null}
            </>
          )}
        </StudentSectionCard>

        <StudentSectionCard
          actionLabel="Notlarım"
          icon={TrendingUp}
          style={half}
          title="Nasıl gidiyorum?"
          tone={{ fg: colors.success, bg: colors.successSoft }}
          onAction={() => router.push("/(app)/student/academic" as never)}
        >
          <View style={styles.countRow}>
            <View style={[styles.countBox, { backgroundColor: colors.primarySoft }]}>
              <Text style={[styles.countValue, { color: colors.primary }]}>{average === null ? "—" : `%${average}`}</Text>
              <Text style={styles.countLabel}>ortalama</Text>
            </View>
            <View style={[styles.countBox, { backgroundColor: absentCount ? colors.dangerSoft : colors.successSoft }]}>
              <Text style={[styles.countValue, { color: absentCount ? colors.danger : colors.success }]}>{absentCount}</Text>
              <Text style={styles.countLabel}>devamsızlık</Text>
            </View>
            <View style={[styles.countBox, { backgroundColor: lateCount ? colors.warningSoft : colors.surfaceAlt }]}>
              <Text style={[styles.countValue, { color: lateCount ? colors.warning : colors.textMuted }]}>{lateCount}</Text>
              <Text style={styles.countLabel}>geç kalma</Text>
            </View>
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push("/(app)/student/attendance" as never)}
            style={({ pressed }) => [styles.linkRow, pressed && styles.pressed]}
          >
            <ClipboardCheck color={colors.textSecondary} size={16} strokeWidth={2.2} />
            <Text style={styles.linkText}>
              {records.length === 0 ? "Devamsızlık kaydın yok" : `${records.length} yoklama kaydını gör`}
            </Text>
            <ChevronRight color={colors.textMuted} size={16} strokeWidth={2.2} />
          </Pressable>
        </StudentSectionCard>

        <StudentSectionCard
          icon={Megaphone}
          style={half}
          title="Son duyurular"
          tone={{ fg: colors.warning, bg: colors.warningSoft }}
          onAction={() => router.push("/(app)/student/announcements" as never)}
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
                <Pressable
                  key={item.id}
                  accessibilityLabel={item.title}
                  accessibilityRole="button"
                  onPress={() => router.push("/(app)/student/announcements" as never)}
                  style={({ pressed }) => [styles.announcement, pressed && styles.pressed]}
                >
                  <View style={styles.announcementHead}>
                    {!item.readAt ? <HomeworkStatusPill label="Yeni" status="pending" /> : null}
                    {item.publishedAt ? <Text style={styles.announcementDate}>{formatDate(item.publishedAt)}</Text> : null}
                  </View>
                  <Text numberOfLines={1} style={styles.todoTitle}>
                    {item.title}
                  </Text>
                  <Text numberOfLines={2} style={styles.announcementBody}>
                    {item.body}
                  </Text>
                </Pressable>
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
  emptyText: { fontSize: 14, color: colors.textMuted, fontWeight: "400", lineHeight: 20 },
  countRow: { flexDirection: "row", gap: 8 },
  countBox: { flex: 1, minWidth: 0, borderRadius: radius.md, paddingVertical: 10, paddingHorizontal: 12, gap: 2 },
  countValue: { fontSize: 24, fontWeight: "700", letterSpacing: -0.5 },
  countLabel: { fontSize: 12, fontWeight: "600", color: colors.textSecondary },
  todoRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 56,
    paddingRight: 10,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden"
  },
  todoStripe: { width: 4, alignSelf: "stretch" },
  todoCopy: { flex: 1, minWidth: 0, gap: 2, paddingVertical: 8 },
  todoTitle: { fontSize: 15, fontWeight: "600", color: colors.text },
  todoMeta: { fontSize: 12, fontWeight: "600" },
  moreText: { fontSize: 12, fontWeight: "600", color: colors.textMuted },
  linkRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border
  },
  linkText: { flex: 1, fontSize: 13, fontWeight: "600", color: colors.textSecondary },
  announcement: {
    gap: 4,
    padding: 12,
    minHeight: 44,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border
  },
  announcementHead: { flexDirection: "row", alignItems: "center", gap: 8 },
  announcementDate: { fontSize: 12, color: colors.textMuted, fontWeight: "500" },
  announcementBody: { fontSize: 13, color: colors.textSecondary, lineHeight: 18 },
  pressed: { opacity: 0.8 }
});
