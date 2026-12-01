import { useQueries, useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { ArrowRight, Check, ChevronRight, Clock, MapPin, Minus } from "lucide-react-native";
import { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { LessonHomeworkReminder } from "@/features/teacher/LessonHomeworkReminder";
import { api } from "@/shared/api/client";
import { queryKeys } from "@/shared/api/queryKeys";
import type { AttendanceLessonStatus, Lesson } from "@/shared/api/types";
import { colors } from "@/shared/theme/colors";
import { EmptyState } from "@/shared/ui/EmptyState";
import { ErrorState } from "@/shared/ui/ErrorState";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import { PageSheet } from "@/shared/ui/PageSheet";
import { Screen } from "@/shared/ui/Screen";
import {
  currentWeekday,
  isLessonInAttendanceWindow,
  lessonsForDay,
  SCHOOL_WEEK_DAYS,
  sortLessons,
  weekdayLabel
} from "@/shared/utils/lessonSchedule";

type ViewMode = "day" | "week";

/** Marka turuncusu: yalnızca "bugün" ve "şimdi" işaretlerinde. */
const ORANGE = "#fc3e1e";
/** Beyaz zemin üstündeki seçili yazılar için logo mavisi. */
const BRAND_BLUE = "#003cb8";
const SHORT_DAYS = ["Paz", "Pzt", "Sal", "Çar", "Per", "Cum", "Cmt"];

function isPast(lesson: Lesson, isToday: boolean, now = new Date()) {
  if (!isToday) return false;
  const [hour, minute] = lesson.endTime.split(":").map(Number);
  if (!Number.isFinite(hour) || !Number.isFinite(minute)) return false;
  return now.getHours() * 60 + now.getMinutes() > hour * 60 + minute;
}

/**
 * Öğretmenin ders programı. Üstte hafta şeridi (gün seç), altında o günün dersleri
 * zaman çizgisi olarak akar. "Hafta" görünümü tüm günleri alt alta gösterir.
 * Renk yalnızca seçili günde, durum rozetlerinde ve yoklama düğmesinde kullanılır.
 */
export function TeacherLessonsScreen() {
  const router = useRouter();
  const today = currentWeekday();
  const [viewMode, setViewMode] = useState<ViewMode>("day");
  const [selectedDay, setSelectedDay] = useState(today === 0 ? 1 : today);
  const [classFilter, setClassFilter] = useState("");

  const calendarQ = useQuery({ queryKey: queryKeys.teacherCalendar, queryFn: () => api.teacherCalendar() });
  const currentQ = useQuery({ queryKey: queryKeys.teacherCurrentLesson, queryFn: () => api.currentLesson() });

  const lessons = useMemo(() => sortLessons(calendarQ.data ?? []), [calendarQ.data]);
  const activeLessonId = currentQ.data?.found ? currentQ.data.lesson?.id : undefined;

  const classOptions = useMemo(() => {
    const names = new Set(lessons.map((item) => item.className).filter(Boolean));
    return [...names].sort((a, b) => a.localeCompare(b, "tr", { numeric: true }));
  }, [lessons]);

  // Hafta içi her zaman görünür; cumartesi yalnızca ders varsa.
  const days = useMemo(
    () => SCHOOL_WEEK_DAYS.filter((day) => day <= 5 || lessons.some((item) => item.dayOfWeek === day)),
    [lessons]
  );

  const defaultDay = useMemo(() => {
    if (lessons.some((item) => item.dayOfWeek === today)) return today;
    return days.find((day) => lessons.some((item) => item.dayOfWeek === day)) ?? 1;
  }, [days, lessons, today]);

  useEffect(() => {
    setSelectedDay((current) => (days.includes(current as (typeof days)[number]) && current !== 0 ? current : defaultDay));
  }, [days, defaultDay]);

  // İlk açılışta bugün ders yoksa dersi olan ilk güne geç.
  useEffect(() => {
    if (lessons.length > 0) setSelectedDay(defaultDay);
    // Yalnızca program ilk yüklendiğinde çalışmalı.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lessons.length > 0]);

  // Bugünkü her dersin yoklama durumu (alındı / sürüyor / alınmadı).
  const statusQs = useQueries({
    queries: lessonsForDay(lessons, today).map((lesson) => ({
      queryKey: queryKeys.attendanceLessonStatus(lesson.id),
      queryFn: () => api.attendanceLessonStatus(lesson.id),
      staleTime: 30_000
    }))
  });

  const matches = (item: Lesson) => !classFilter || item.className === classFilter;
  const dayLessons = lessonsForDay(lessons, selectedDay).filter(matches);
  const weekGroups = days
    .map((day) => ({ day, lessons: lessonsForDay(lessons, day).filter(matches) }))
    .filter((group) => group.lessons.length > 0);

  const classCount = classOptions.length;
  const openAttendance = () => router.push("/(app)/teacher/(tabs)/attendance");

  if (calendarQ.isLoading) {
    return (
      <Screen>
        <LoadingBlock />
      </Screen>
    );
  }

  if (calendarQ.isError) {
    return (
      <Screen>
        <ErrorState message={calendarQ.error.message} onRetry={() => void calendarQ.refetch()} />
      </Screen>
    );
  }

  // Seçili haftanın tarihleri: pazartesiden başlar.
  const monday = new Date();
  monday.setHours(12, 0, 0, 0);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  const dateOf = (day: number) => {
    const date = new Date(monday);
    date.setDate(monday.getDate() + ((day + 6) % 7));
    return date;
  };
  const longDate = (day: number) => dateOf(day).toLocaleDateString("tr-TR", { day: "numeric", month: "long" });
  const todayLessons = lessonsForDay(lessons, today);
  const todayCount = todayLessons.length;

  const toggle = (
    <View accessibilityRole="tablist" style={styles.toggle}>
      {(["day", "week"] as const).map((mode) => {
        const active = viewMode === mode;
        return (
          <Pressable
            key={mode}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onPress={() => setViewMode(mode)}
            style={[styles.toggleBtn, active && styles.toggleBtnActive]}
          >
            <Text style={[styles.toggleText, active && styles.toggleTextActive]}>{mode === "day" ? "Günlük" : "Haftalık"}</Text>
          </Pressable>
        );
      })}
    </View>
  );

  // Renkli şeritteki hafta takvimi: günlük görünümde gün seçer, haftalıkta özet gösterir.
  const weekStrip =
    lessons.length === 0 ? null : (
      <View accessibilityRole="tablist" style={styles.week}>
        {days.map((day) => {
          const count = lessonsForDay(lessons, day).filter(matches).length;
          const selected = viewMode === "day" && day === selectedDay;
          const isToday = day === today;
          return (
            <Pressable
              key={day}
              accessibilityLabel={`${weekdayLabel(day)} ${longDate(day)}, ${count} ders${isToday ? ", bugün" : ""}`}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              onPress={() => {
                setSelectedDay(day);
                setViewMode("day");
              }}
              style={[styles.day, selected && styles.daySelected]}
            >
              <Text style={[styles.dayName, selected && styles.dayNameSelected]}>{SHORT_DAYS[day]}</Text>
              <Text style={[styles.dayDate, selected && styles.dayDateSelected]}>{dateOf(day).getDate()}</Text>
              <Text style={[styles.dayCount, selected && styles.dayCountSelected]}>{count === 0 ? "boş" : `${count} ders`}</Text>
              {isToday ? <View style={[styles.todayDot, selected && styles.todayDotSelected]} /> : null}
            </Pressable>
          );
        })}
      </View>
    );

  return (
    <PageSheet
      header={weekStrip}
      refreshing={calendarQ.isRefetching}
      subtitle={lessons.length === 0 ? "Yayınlanmış ders yok" : `Bu hafta ${lessons.length} ders · ${classCount} sınıf · bugün ${todayCount}`}
      title="Ders programım"
      trailing={lessons.length === 0 ? undefined : toggle}
      onRefresh={() => {
        void calendarQ.refetch();
        statusQs.forEach((query) => void query.refetch());
      }}
    >
      {lessons.length === 0 ? (
        <EmptyState message="Yayınlanmış programda size atanmış ders bulunamadı." title="Ders programı boş" />
      ) : (
        <>
          {classOptions.length > 1 ? (
            <ScrollView horizontal contentContainerStyle={styles.chips} showsHorizontalScrollIndicator={false} style={styles.chipScroll}>
              <FilterChip active={!classFilter} label="Tüm sınıflar" onPress={() => setClassFilter("")} />
              {classOptions.map((name) => (
                <FilterChip key={name} active={classFilter === name} label={name} onPress={() => setClassFilter(name)} />
              ))}
            </ScrollView>
          ) : null}

          {viewMode === "day" ? (
            <>
              <DayHeading count={dayLessons.length} date={longDate(selectedDay)} isToday={selectedDay === today} name={weekdayLabel(selectedDay)} />
              {dayLessons.length === 0 ? (
                <View style={styles.emptyDay}>
                  <Text style={styles.emptyTitle}>Bu gün dersiniz yok</Text>
                  <Text style={styles.emptyText}>Başka bir gün seçerek programınıza bakabilirsiniz.</Text>
                </View>
              ) : (
                dayLessons.map((lesson) => (
                  <LessonCard
                    key={lesson.id}
                    activeLessonId={activeLessonId}
                    isToday={selectedDay === today}
                    lesson={lesson}
                    onOpenAttendance={openAttendance}
                  />
                ))
              )}
            </>
          ) : weekGroups.length === 0 ? (
            <EmptyState message="Seçili sınıf için ders bulunamadı." title="Ders yok" />
          ) : (
            weekGroups.map((group) => (
              <View key={group.day} style={styles.group}>
                <DayHeading count={group.lessons.length} date={longDate(group.day)} isToday={group.day === today} name={weekdayLabel(group.day)} />
                {group.lessons.map((lesson) => (
                  <LessonCard
                    key={lesson.id}
                    activeLessonId={activeLessonId}
                    isToday={group.day === today}
                    lesson={lesson}
                    onOpenAttendance={openAttendance}
                  />
                ))}
              </View>
            ))
          )}
        </>
      )}

      {todayLessons.length > 0 ? (
        <>
          <Text style={styles.sectionLabel}>Bugünkü yoklamalar</Text>
          <View style={styles.attendanceCard}>
            {todayLessons.map((lesson, index) => (
              <AttendanceRow
                key={lesson.id}
                divider={index > 0}
                lesson={lesson}
                status={statusQs[index]?.data}
                onPress={openAttendance}
              />
            ))}
          </View>
        </>
      ) : null}
    </PageSheet>
  );
}

/** Bir dersin yoklama durumu satırı; dokununca yoklama sayfası açılır. */
function AttendanceRow({
  lesson,
  status,
  divider,
  onPress
}: {
  lesson: Lesson;
  status?: AttendanceLessonStatus;
  divider: boolean;
  onPress: () => void;
}) {
  const state = !status
    ? { label: "Kontrol ediliyor", detail: "", tone: "idle" as const }
    : status.status === "finalized"
      ? { label: "Yoklama alındı", detail: `${status.marked}/${status.total} öğrenci`, tone: "done" as const }
      : status.status === "open"
        ? { label: "Yoklama sürüyor", detail: `${status.marked}/${status.total} işaretlendi`, tone: "open" as const }
        : status.windowOpen
          ? { label: "Yoklama alınmadı", detail: "Şimdi alınabilir", tone: "todo" as const }
          : isPast(lesson, true)
            ? { label: "Yoklama alınmadı", detail: "Süresi geçti", tone: "missed" as const }
            : { label: "Henüz zamanı gelmedi", detail: `${lesson.startTime.slice(0, 5)} dersi`, tone: "idle" as const };
  const Icon = state.tone === "done" ? Check : state.tone === "idle" ? Clock : state.tone === "open" ? Clock : Minus;
  const color =
    state.tone === "done"
      ? colors.success
      : state.tone === "open"
        ? colors.warning
        : state.tone === "todo"
          ? colors.primaryText
          : state.tone === "missed"
            ? colors.danger
            : colors.textMuted;
  const soft =
    state.tone === "done"
      ? colors.successSoft
      : state.tone === "open"
        ? colors.warningSoft
        : state.tone === "todo"
          ? colors.primarySoft
          : state.tone === "missed"
            ? colors.dangerSoft
            : colors.background;

  return (
    <Pressable
      accessibilityLabel={`${lesson.className} ${lesson.subjectName}: ${state.label}`}
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.attendanceRow, divider && styles.attendanceDivider, pressed && styles.pressed]}
    >
      <View style={[styles.attendanceIcon, { backgroundColor: soft }]}>
        <Icon color={color} size={18} strokeWidth={2.4} />
      </View>
      <View style={styles.attendanceCopy}>
        <Text numberOfLines={1} style={styles.attendanceTitle}>
          {lesson.className} · {lesson.subjectName}
        </Text>
        <Text numberOfLines={1} style={styles.attendanceMeta}>
          <Text style={{ color, fontWeight: "600" }}>{state.label}</Text>
          {state.detail ? ` · ${state.detail}` : ""}
        </Text>
      </View>
      <ChevronRight color={colors.textMuted} size={18} strokeWidth={2.2} />
    </Pressable>
  );
}

function DayHeading({ name, date, isToday, count }: { name: string; date: string; isToday: boolean; count: number }) {
  return (
    <View style={styles.heading}>
      <Text style={styles.headingTitle}>
        {name}, {date}
      </Text>
      {isToday ? (
        <View style={styles.todayPill}>
          <Text style={styles.todayPillText}>Bugün</Text>
        </View>
      ) : null}
      <Text style={styles.headingCount}>{count} ders</Text>
    </View>
  );
}

function FilterChip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={[styles.chip, active && styles.chipActive]}
    >
      <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
    </Pressable>
  );
}

/** Tek ders: solda saat bloğu, ortada ders ve sınıf, sağda durum. */
function LessonCard({
  lesson,
  activeLessonId,
  isToday,
  onOpenAttendance
}: {
  lesson: Lesson;
  activeLessonId?: string;
  isToday: boolean;
  onOpenAttendance: () => void;
}) {
  const active = lesson.id === activeLessonId;
  const windowOpen = isLessonInAttendanceWindow(lesson);
  const past = !active && !windowOpen && isPast(lesson, isToday);

  return (
    <View style={[styles.lesson, active && styles.lessonActive]}>
      <View style={styles.lessonRow}>
        <View style={[styles.timeBlock, active && styles.timeBlockActive, past && styles.timeBlockPast]}>
          <Text style={[styles.timeStart, active && styles.timeTextActive, past && styles.muted]}>{lesson.startTime.slice(0, 5)}</Text>
          <Text style={[styles.timeEnd, active && styles.timeTextActive]}>{lesson.endTime.slice(0, 5)}</Text>
        </View>

        <View style={styles.lessonCopy}>
          <Text numberOfLines={1} style={[styles.subject, past && styles.muted]}>
            {lesson.subjectName}
          </Text>
          <View style={styles.metaRow}>
            <View style={styles.classPill}>
              <Text style={styles.classPillText}>{lesson.className}</Text>
            </View>
            <MapPin color={colors.textMuted} size={12} strokeWidth={2.1} />
            <Text numberOfLines={1} style={styles.meta}>
              {lesson.room || "Derslik belirtilmedi"}
            </Text>
          </View>
        </View>

        {active ? (
          <View style={[styles.badge, styles.badgeActive]}>
            <Text style={[styles.badgeText, styles.badgeTextActive]}>Şimdi</Text>
          </View>
        ) : past ? (
          <View style={[styles.badge, styles.badgeDone]}>
            <Text style={[styles.badgeText, styles.badgeTextDone]}>Bitti</Text>
          </View>
        ) : null}
      </View>

      {isToday ? <LessonHomeworkReminder classId={lesson.classId} subjectName={lesson.subjectName} /> : null}

      {windowOpen ? (
        <Pressable
          accessibilityLabel={`${lesson.className} ${lesson.subjectName} yoklamasını aç`}
          accessibilityRole="button"
          onPress={onOpenAttendance}
          style={({ pressed }) => [styles.action, pressed && styles.pressed]}
        >
          <Text style={styles.actionText}>Yoklamayı aç</Text>
          <ArrowRight color="#ffffff" size={15} strokeWidth={2.4} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  // Renkli şeridin üstünde: yarı saydam zemin, seçili olan beyaz.
  toggle: { flexDirection: "row", padding: 3, borderRadius: 13, backgroundColor: "rgba(255,255,255,0.2)" },
  toggleBtn: { minHeight: 34, paddingHorizontal: 12, alignItems: "center", justifyContent: "center", borderRadius: 10 },
  toggleBtnActive: { backgroundColor: "#ffffff" },
  toggleText: { fontSize: 13, fontWeight: "600", color: "rgba(255,255,255,0.92)" },
  toggleTextActive: { color: BRAND_BLUE },
  week: { flexDirection: "row", gap: 6 },
  day: {
    flex: 1,
    minHeight: 84,
    alignItems: "center",
    justifyContent: "center",
    gap: 1,
    borderRadius: 18,
    backgroundColor: "rgba(255,255,255,0.16)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.22)"
  },
  daySelected: { backgroundColor: "#ffffff", borderColor: "#ffffff" },
  dayName: { fontSize: 12, fontWeight: "600", color: "rgba(255,255,255,0.88)" },
  dayNameSelected: { color: colors.textMuted },
  dayDate: { fontSize: 21, fontWeight: "700", color: "#ffffff", letterSpacing: -0.4 },
  dayDateSelected: { color: BRAND_BLUE },
  dayCount: { fontSize: 11, fontWeight: "600", color: "rgba(255,255,255,0.88)" },
  dayCountSelected: { color: colors.textSecondary },
  todayDot: { position: "absolute", top: 7, right: 7, width: 6, height: 6, borderRadius: 3, backgroundColor: "#ffffff" },
  todayDotSelected: { backgroundColor: ORANGE },
  chipScroll: { flexGrow: 0 },
  chips: { gap: 8 },
  chip: {
    minHeight: 36,
    paddingHorizontal: 14,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 999,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border
  },
  chipActive: { backgroundColor: colors.primarySoft, borderColor: colors.primaryBorder },
  chipText: { fontSize: 13, fontWeight: "500", color: colors.textSecondary },
  chipTextActive: { color: colors.primaryText, fontWeight: "600" },
  group: { gap: 10 },
  heading: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 2, marginTop: 4 },
  headingTitle: { fontSize: 16, fontWeight: "600", color: colors.text, letterSpacing: -0.2 },
  todayPill: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999, backgroundColor: "rgba(252, 62, 30, 0.12)" },
  todayPillText: { fontSize: 11.5, fontWeight: "700", color: ORANGE },
  headingCount: { flex: 1, textAlign: "right", fontSize: 13, fontWeight: "500", color: colors.textMuted },
  emptyDay: {
    alignItems: "center",
    gap: 4,
    paddingVertical: 26,
    paddingHorizontal: 18,
    borderRadius: 22,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border
  },
  emptyTitle: { fontSize: 15, fontWeight: "600", color: colors.text },
  emptyText: { fontSize: 13, color: colors.textMuted, textAlign: "center" },
  lesson: {
    backgroundColor: colors.surface,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12,
    gap: 12
  },
  lessonActive: { borderColor: colors.primary, borderWidth: 1.5 },
  lessonRow: { flexDirection: "row", alignItems: "center", gap: 14 },
  timeBlock: {
    width: 68,
    minHeight: 60,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 16,
    backgroundColor: colors.primarySoft
  },
  timeBlockActive: { backgroundColor: colors.primary },
  timeBlockPast: { backgroundColor: colors.background },
  timeStart: { fontSize: 17, fontWeight: "700", color: colors.primaryText, letterSpacing: -0.3 },
  timeEnd: { fontSize: 12, fontWeight: "500", color: colors.textMuted },
  timeTextActive: { color: "#ffffff" },
  lessonCopy: { flex: 1, minWidth: 0, gap: 6 },
  subject: { fontSize: 17, fontWeight: "600", color: colors.text, letterSpacing: -0.2 },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 5 },
  classPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    marginRight: 3,
    borderRadius: 8,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border
  },
  classPillText: { fontSize: 12, fontWeight: "700", color: colors.textSecondary },
  meta: { flex: 1, fontSize: 12.5, fontWeight: "500", color: colors.textMuted },
  muted: { color: colors.textMuted },
  badge: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  badgeActive: { backgroundColor: colors.successSoft },
  badgeDone: { backgroundColor: colors.background },
  badgeText: { fontSize: 11.5, fontWeight: "600" },
  badgeTextActive: { color: colors.success },
  badgeTextDone: { color: colors.textMuted },
  action: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    minHeight: 44,
    borderRadius: 14,
    backgroundColor: colors.primary
  },
  actionText: { fontSize: 14, fontWeight: "600", color: "#ffffff" },
  pressed: { opacity: 0.6 },
  attendanceCard: {
    backgroundColor: colors.surface,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14
  },
  attendanceRow: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 64, paddingVertical: 10 },
  attendanceDivider: { borderTopWidth: 1, borderTopColor: colors.border },
  attendanceIcon: { width: 40, height: 40, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  attendanceCopy: { flex: 1, minWidth: 0, gap: 2 },
  attendanceTitle: { fontSize: 15, fontWeight: "600", color: colors.text },
  attendanceMeta: { fontSize: 12.5, color: colors.textMuted },
  sectionLabel: { fontSize: 16, fontWeight: "600", color: colors.text, letterSpacing: -0.2, marginTop: 8, paddingHorizontal: 2 }
});
