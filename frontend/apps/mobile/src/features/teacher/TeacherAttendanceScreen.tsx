import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Clock3,
  PencilLine,
  Search,
  TriangleAlert,
  XCircle
} from "lucide-react-native";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { api } from "@/shared/api/client";
import { queryKeys } from "@/shared/api/queryKeys";
import type { AttendanceRecord, AttendanceSession, Lesson } from "@/shared/api/types";
import { useOfflineAttendance } from "@/features/teacher/offline/OfflineAttendanceContext";
import { loadTeacherCalendarCache, saveTeacherCalendarCache } from "@/features/teacher/offline/storage";
import { useAuth } from "@/shared/auth/AuthContext";
import { OfflineStatusBanner } from "@/features/teacher/offline/OfflineStatusBanner";
import { PendingAttendanceQueue } from "@/features/teacher/offline/PendingAttendanceQueue";
import { SyncConflictSheet } from "@/features/teacher/offline/SyncConflictSheet";
import { tabBarClearance } from "@/shared/navigation/tabBarMetrics";
import { accentFor, colors } from "@/shared/theme/colors";
import { EmptyState } from "@/shared/ui/EmptyState";
import { ErrorState } from "@/shared/ui/ErrorState";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import { PageSheet } from "@/shared/ui/PageSheet";
import { platformShadow } from "@/shared/ui/platformShadow";
import { useIsTablet } from "@/shared/ui/useResponsiveLayout";
import {
  attendanceWindowLabel,
  currentWeekday,
  formatLessonRange,
  isLessonInAttendanceWindow,
  lessonsForDay,
  sortLessons,
  weekdayLabel
} from "@/shared/utils/lessonSchedule";
import { themed } from "@/shared/theme/dynamic";

type Status = AttendanceRecord["status"];

const statuses: Array<{ value: Status; label: string; color: string; bg: string }> = [
  { value: "present", label: "Geldi", color: "#12a67c", bg: "#ecfdf5" },
  { value: "absent", label: "Gelmedi", color: "#e5484d", bg: "#fef2f2" },
  { value: "late", label: "Geç", color: "#e8930c", bg: "#fffbeb" },
  { value: "excused", label: "İzinli", color: "#0284c7", bg: "#f0f9ff" }
];

const HERO = "#1d4ed8";
const ATTENDANCE_WINDOW_MS = 10 * 60 * 1000;

type WindowAccessInfo = {
  open: boolean;
  windowLabel: string;
  lessonRange: string;
  title: string;
  message: string;
};

function windowAccessInfo(lesson: Lesson, now: Date): WindowAccessInfo {
  const open = isLessonInAttendanceWindow(lesson, now);
  const windowLabel = attendanceWindowLabel(lesson);
  const lessonRange = formatLessonRange(lesson);
  const start = new Date(lesson.startsAt).getTime() - ATTENDANCE_WINDOW_MS;
  const end = new Date(lesson.endsAt).getTime() + ATTENDANCE_WINDOW_MS;
  const time = now.getTime();

  if (open) {
    return {
      open: true,
      windowLabel,
      lessonRange,
      title: "Yoklama penceresi açık",
      message: `${lesson.className} · ${lesson.subjectName} · Ders ${lessonRange}`
    };
  }

  if (time < start) {
    return {
      open: false,
      windowLabel,
      lessonRange,
      title: "Yoklama henüz açılmadı",
      message: `Ders saati ${lessonRange}. Yoklama penceresi ${windowLabel} aralığında açılır — şu an erişilemez.`
    };
  }

  return {
    open: false,
    windowLabel,
    lessonRange,
    title: "Yoklama penceresi kapandı",
    message: `Ders saati ${lessonRange}. Son yoklama aralığı ${windowLabel} idi — şu an erişilemez.`
  };
}

async function openSession(lesson: Lesson): Promise<AttendanceSession> {
  try {
    return await api.getAttendanceSessionByLesson(lesson.id);
  } catch {
    return await api.createAttendanceSession(lesson.id);
  }
}

function statusIcon(value: Status, active = false, size = 14) {
  const tone = active ? "#fff" : undefined;
  switch (value) {
    case "present":
      return <CheckCircle2 color={tone ?? "#16a34a"} size={size} strokeWidth={2.2} />;
    case "absent":
      return <XCircle color={tone ?? themed("#dc2626", "#fca5a5")} size={size} strokeWidth={2.2} />;
    case "late":
      return <Clock3 color={tone ?? themed("#d97706", "#fbbf24")} size={size} strokeWidth={2.2} />;
    case "excused":
      return <AlertCircle color={tone ?? colors.accent} size={size} strokeWidth={2.2} />;
    default:
      return <Clock3 color={themed("#8791a8", "#7e89a3")} size={size} strokeWidth={2.2} />;
  }
}

function sessionStatusTone(params: {
  sessionMatches: boolean;
  windowOpen: boolean;
  isFinalized: boolean;
}): { text: string; detail: string; tone: "closed" | "done" | "pending" } {
  const { sessionMatches, windowOpen, isFinalized } = params;
  if (!sessionMatches && !windowOpen) {
    return { text: "Erişilemez", detail: "Yoklama penceresi dışında", tone: "closed" as const };
  }
  if (sessionMatches && isFinalized) {
    return { text: "Yoklama alındı", detail: "Kayıt tamamlandı", tone: "done" };
  }
  return {
    text: "Yoklama alınmadı",
    detail: sessionMatches ? "Liste açık — kaydı tamamlayın" : "Listeyi açın",
    tone: "pending"
  };
}

export function TeacherAttendanceScreen() {
  const queryClient = useQueryClient();
  const insets = useSafeAreaInsets();
  const isTablet = useIsTablet();
  const { session: authSession } = useAuth();
  const {
    online,
    cacheOpenedSession,
    persistSessionChanges,
    loadDraftSession,
    getDraftForLesson,
    pendingCount: offlinePendingCount
  } = useOfflineAttendance();
  const tenantId = authSession?.principal?.tenantId ?? "";
  const teacherId = authSession?.principal?.userId ?? "";
  const today = currentWeekday();
  const [cachedCalendar, setCachedCalendar] = useState<Lesson[] | null>(null);
  const [selectedClassId, setSelectedClassId] = useState("");
  const [selectedLessonId, setSelectedLessonId] = useState("");
  const [session, setSession] = useState<AttendanceSession | null>(null);
  const [search, setSearch] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => new Date());
  const autoOpenedRef = useRef<string | null>(null);

  const calendarQ = useQuery({ queryKey: queryKeys.teacherCalendar, queryFn: () => api.teacherCalendar() });
  const currentQ = useQuery({ queryKey: queryKeys.teacherCurrentLesson, queryFn: () => api.currentLesson() });

  useEffect(() => {
    if (!tenantId || !teacherId || !calendarQ.data?.length) return;
    void saveTeacherCalendarCache(tenantId, teacherId, calendarQ.data);
  }, [calendarQ.data, teacherId, tenantId]);

  useEffect(() => {
    if (!tenantId || !teacherId) return;
    if (calendarQ.data?.length || online) return;
    void loadTeacherCalendarCache(tenantId, teacherId).then((lessons) => {
      if (lessons.length > 0) {
        setCachedCalendar(lessons);
      }
    });
  }, [calendarQ.data, online, teacherId, tenantId]);

  const lessons = sortLessons(calendarQ.data ?? cachedCalendar ?? []);
  const todayLessons = lessonsForDay(lessons, today);
  const activeLesson = currentQ.data?.found ? currentQ.data.lesson : undefined;

  const classOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const lesson of todayLessons) {
      map.set(lesson.classId, lesson.className);
    }
    return [...map.entries()]
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name, "tr", { numeric: true }));
  }, [todayLessons]);

  const defaultLesson =
    activeLesson && todayLessons.some((l) => l.id === activeLesson.id)
      ? activeLesson
      : todayLessons.find((l) => isLessonInAttendanceWindow(l, now)) ?? todayLessons[0];

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!defaultLesson) return;
    setSelectedClassId((current) => current || defaultLesson.classId);
    setSelectedLessonId((current) => (todayLessons.some((l) => l.id === current) ? current : defaultLesson.id));
  }, [defaultLesson, todayLessons]);

  const lessonOptions = useMemo(
    () => todayLessons.filter((lesson) => !selectedClassId || lesson.classId === selectedClassId),
    [selectedClassId, todayLessons]
  );

  const selectedLesson = lessonOptions.find((l) => l.id === selectedLessonId) ?? lessonOptions[0];
  const windowAccess = selectedLesson ? windowAccessInfo(selectedLesson, now) : null;
  const offlineDraft = selectedLesson ? getDraftForLesson(selectedLesson.id) : undefined;
  const finalizePending = Boolean(offlineDraft?.finalizePending);

  const windowOpen = selectedLesson ? isLessonInAttendanceWindow(selectedLesson, now) : false;
  const sessionMatches = Boolean(session && selectedLesson && session.lessonId === selectedLesson.id);
  const isFinalized = Boolean(session?.finalizedAt) && !finalizePending;
  const canEdit =
    sessionMatches && !isFinalized && !finalizePending && (windowOpen || !online);
  const canReopen = sessionMatches && windowOpen && isFinalized;

  useEffect(() => {
    if (!selectedLesson || sessionMatches) return;
    const cached = loadDraftSession(selectedLesson.id);
    if (cached) {
      setSession(cached);
      setMessage(online ? null : "Bekleyen çevrimdışı yoklama yüklendi.");
    }
  }, [selectedLesson, sessionMatches, loadDraftSession, online]);

  useEffect(() => {
    if (!session || !selectedLesson) return;
    const hasPendingDraft = Boolean(offlineDraft && offlineDraft.syncStatus !== "synced");
    if (!isLessonInAttendanceWindow(selectedLesson, now) && !hasPendingDraft && online) {
      setSession(null);
      setMessage(null);
    }
  }, [session, selectedLesson, now, offlineDraft, online]);

  const openMutation = useMutation({
    mutationFn: (lesson: Lesson) => openSession(lesson),
    onSuccess: (loaded, lesson) => {
      setSession(loaded);
      setMessage(`${loaded.className} · ${loaded.subjectName} listesi hazır.`);
      setError(null);
      void cacheOpenedSession(loaded, lesson);
    },
    onError: (err) => {
      if (selectedLesson) {
        const cached = loadDraftSession(selectedLesson.id);
        if (cached) {
          setSession(cached);
          setMessage("Çevrimdışı taslak yüklendi.");
          setError(null);
          return;
        }
      }
      setError(err instanceof Error ? err.message : "Oturum açılamadı.");
    }
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!session) throw new Error("Oturum yok");
      if (!online) {
        await persistSessionChanges(session, { finalizePending: true });
        return session;
      }
      const saved = await api.updateAttendanceRecords(session.id, session.records);
      return api.finalizeAttendanceSession(saved.id);
    },
    onSuccess: (finalized) => {
      setSession(finalized);
      setMessage(online ? "Yoklama kaydedildi." : "Yoklama tamamlandı. Senkron bekliyor.");
      setError(null);
      void queryClient.invalidateQueries({ queryKey: queryKeys.teacherCalendar });
      if (online) {
        void cacheOpenedSession(finalized, selectedLesson ?? undefined);
      }
    },
    onError: (err) => setError(err instanceof Error ? err.message : "Kayıt başarısız.")
  });

  const reopenMutation = useMutation({
    mutationFn: async () => {
      if (!session) throw new Error("Oturum yok");
      return api.reopenAttendanceSession(session.id);
    },
    onSuccess: (reopened) => {
      setSession(reopened);
      setMessage("Yoklama düzenleme için yeniden açıldı.");
      setError(null);
    },
    onError: (err) => setError(err instanceof Error ? err.message : "Yeniden açılamadı.")
  });

  const handleOpenLesson = useCallback(
    (lesson: Lesson) => {
      if (!online) {
        const cached = loadDraftSession(lesson.id);
        if (cached) {
          setSelectedLessonId(lesson.id);
          setSelectedClassId(lesson.classId);
          setSession(cached);
          setMessage("Çevrimdışı taslak yüklendi.");
          setError(null);
          return;
        }
        setError("Bağlantı yok. Liste daha önce çevrimiçi açılmamış.");
        return;
      }
      if (!isLessonInAttendanceWindow(lesson, now)) {
        setError("Yoklama penceresi kapalı (ders başlangıcından 10 dk önce – bitişinden 10 dk sonra).");
        return;
      }
      setSelectedLessonId(lesson.id);
      setSelectedClassId(lesson.classId);
      setError(null);
      openMutation.mutate(lesson);
    },
    [now, online, openMutation, loadDraftSession]
  );

  useEffect(() => {
    if (!activeLesson || !isLessonInAttendanceWindow(activeLesson, now)) return;
    if (session?.lessonId === activeLesson.id) return;
    if (autoOpenedRef.current === activeLesson.id) return;
    autoOpenedRef.current = activeLesson.id;
    handleOpenLesson(activeLesson);
  }, [activeLesson, now, session?.lessonId, handleOpenLesson]);

  const completedCount = session?.records.filter((r) => r.status !== "unknown").length ?? 0;
  const absentCount = session?.records.filter((r) => r.status === "absent").length ?? 0;
  const totalRecords = session?.records.length ?? 0;
  const pendingCount = totalRecords - completedCount;
  const progressPct = totalRecords > 0 ? Math.round((completedCount / totalRecords) * 100) : 0;

  const filteredRecords = useMemo(() => {
    if (!session) return [];
    const q = search.trim().toLocaleLowerCase("tr-TR");
    if (!q) return session.records;
    return session.records.filter(
      (r) =>
        r.studentName.toLocaleLowerCase("tr-TR").includes(q) ||
        r.number.toLocaleLowerCase("tr-TR").includes(q)
    );
  }, [session, search]);

  const updateStatus = useCallback(
    (studentId: string, status: Status) => {
      setSession((current) => {
        if (!current) return current;
        const next = {
          ...current,
          records: current.records.map((r) => (r.studentId === studentId ? { ...r, status } : r))
        };
        void persistSessionChanges(next, { syncStatus: online ? "draft" : "queued" });
        return next;
      });
    },
    [online, persistSessionChanges]
  );

  const markAllPresent = () => {
    setSession((current) => {
      if (!current) return current;
      const next = { ...current, records: current.records.map((r) => ({ ...r, status: "present" as const })) };
      void persistSessionChanges(next, { syncStatus: online ? "draft" : "queued" });
      return next;
    });
  };

  function handleClassChange(classId: string) {
    setSelectedClassId(classId);
    const nextLesson = todayLessons.find((lesson) => lesson.classId === classId);
    if (nextLesson) {
      if (session && session.lessonId !== nextLesson.id) {
        setSession(null);
        setMessage(null);
      }
      setSelectedLessonId(nextLesson.id);
    }
  }

  function handleLessonSelect(lesson: Lesson) {
    if (session && session.lessonId !== lesson.id) {
      setSession(null);
      setMessage(null);
    }
    setSelectedLessonId(lesson.id);
  }

  const statusInfo = sessionStatusTone({ sessionMatches, windowOpen, isFinalized });
  const loading = openMutation.isPending || saveMutation.isPending || reopenMutation.isPending;
  const refreshing = calendarQ.isRefetching;
  const onRefresh = () => void calendarQ.refetch();

  // Tek durum kartı: pencere, liste ve tamamlanma durumunu sırayla anlatır.
  const state: { tone: Tone; title: string; detail: string } = !selectedLesson
    ? { tone: "idle", title: "Bugün dersiniz yok", detail: "Yoklama alınacak ders bulunmuyor." }
    : finalizePending
      ? { tone: "info", title: "Tamamlandı, gönderilmeyi bekliyor", detail: "Bağlantı gelince kendiliğinden kaydedilecek." }
      : sessionMatches && isFinalized
        ? { tone: "done", title: "Yoklama alındı", detail: `${completedCount}/${totalRecords} öğrenci işaretlendi.` }
        : sessionMatches
          ? {
              tone: "open",
              title: pendingCount > 0 ? `${pendingCount} öğrenci bekliyor` : "Tüm öğrenciler işaretlendi",
              detail: pendingCount > 0 ? "Her öğrenci için bir durum seçin." : "Kaydetmek için Tamamla'ya dokunun."
            }
          : windowAccess?.open
            ? { tone: "ready", title: "Yoklama alınabilir", detail: `Pencere ${windowAccess.windowLabel} arasında açık.` }
            : {
                tone: "closed",
                title: windowAccess?.title ?? "Yoklama kapalı",
                detail: windowAccess ? `Yoklama ${windowAccess.windowLabel} arasında alınır.` : ""
              };
  const tone = TONES[state.tone];
  const StateIcon = tone.icon;
  const countOf = (value: Status) => session?.records.filter((r) => r.status === value).length ?? 0;

  // Mavi alandaki ders seçici: bugünün dersleri.
  const lessonStrip =
    todayLessons.length === 0 ? null : (
      <ScrollView horizontal contentContainerStyle={styles.lessons} showsHorizontalScrollIndicator={false}>
        {todayLessons.map((lesson) => {
          const selected = lesson.id === selectedLesson?.id;
          const open = isLessonInAttendanceWindow(lesson, now);
          const live = activeLesson?.id === lesson.id;
          return (
            <Pressable
              key={lesson.id}
              accessibilityLabel={`${lesson.className} ${lesson.subjectName}, ${formatLessonRange(lesson)}, ${open ? "yoklama açık" : "yoklama kapalı"}`}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              onPress={() => {
                setSelectedClassId(lesson.classId);
                handleLessonSelect(lesson);
              }}
              style={[styles.lesson, selected && styles.lessonSelected]}
            >
              <View style={styles.lessonTop}>
                <Text style={[styles.lessonTime, selected && styles.lessonTimeSelected]}>{lesson.startTime.slice(0, 5)}</Text>
                <View style={[styles.lessonDot, { backgroundColor: live ? "#fc3e1e" : open ? "#34d399" : selected ? colors.border : "rgba(255,255,255,0.45)" }]} />
              </View>
              <Text numberOfLines={1} style={[styles.lessonClass, selected && styles.lessonClassSelected]}>
                {lesson.className}
              </Text>
              <Text numberOfLines={1} style={[styles.lessonSubject, selected && styles.lessonSubjectSelected]}>
                {lesson.subjectName}
              </Text>
              <Text style={[styles.lessonState, selected && styles.lessonStateSelected]}>
                {live ? "Şimdi" : open ? "Açık" : "Kapalı"}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    );

  if (calendarQ.isLoading) {
    return (
      <PageSheet subtitle="Bugünkü dersleriniz" title="Yoklama">
        <LoadingBlock />
      </PageSheet>
    );
  }

  return (
    <View style={styles.root}>
      <PageSheet
        header={lessonStrip}
        refreshing={refreshing}
        subtitle={
          selectedLesson
            ? `${selectedLesson.className} · ${selectedLesson.subjectName} · ${formatLessonRange(selectedLesson)}`
            : "Bugünkü dersleriniz"
        }
        title="Yoklama"
        onRefresh={onRefresh}
      >
        {calendarQ.isError ? <ErrorState message={calendarQ.error.message} onRetry={onRefresh} /> : null}

        <OfflineStatusBanner />
        {offlinePendingCount > 0 ? <PendingAttendanceQueue /> : null}
        <SyncConflictSheet />

        {!calendarQ.isError ? (
          <>
            <View style={styles.card}>
              <View style={styles.stateRow}>
                <View style={[styles.stateIcon, { backgroundColor: tone.bg }]}>
                  <StateIcon color={tone.fg} size={22} strokeWidth={2.2} />
                </View>
                <View style={styles.stateCopy}>
                  <Text style={styles.stateTitle}>{state.title}</Text>
                  {state.detail ? <Text style={styles.stateDetail}>{state.detail}</Text> : null}
                </View>
              </View>

              {sessionMatches && totalRecords > 0 ? (
                <>
                  <View style={styles.progressTrack}>
                    <View style={[styles.progressFill, { width: `${progressPct}%` }, isFinalized && styles.progressDone]} />
                  </View>
                  <View style={styles.counts}>
                    {statuses.map((item) => (
                      <View key={item.value} style={styles.count}>
                        <Text style={[styles.countValue, { color: item.color }]}>{countOf(item.value)}</Text>
                        <Text numberOfLines={1} style={styles.countLabel}>
                          {item.label}
                        </Text>
                      </View>
                    ))}
                  </View>
                </>
              ) : null}

              {!sessionMatches && selectedLesson ? (
                <Pressable
                  accessibilityRole="button"
                  disabled={!windowOpen || loading}
                  onPress={() => handleOpenLesson(selectedLesson)}
                  style={({ pressed }) => [styles.primary, (!windowOpen || loading) && styles.disabled, pressed && styles.pressed]}
                >
                  {openMutation.isPending ? (
                    <ActivityIndicator color="#fff" size="small" />
                  ) : (
                    <>
                      <ClipboardCheck color="#fff" size={17} strokeWidth={2.2} />
                      <Text style={styles.primaryText}>{windowOpen ? "Listeyi aç" : "Yoklama şu an kapalı"}</Text>
                    </>
                  )}
                </Pressable>
              ) : null}

              {canReopen ? (
                <Pressable
                  accessibilityRole="button"
                  disabled={loading}
                  onPress={() => reopenMutation.mutate()}
                  style={({ pressed }) => [styles.secondary, loading && styles.disabled, pressed && styles.pressed]}
                >
                  {reopenMutation.isPending ? (
                    <ActivityIndicator color={colors.primary} size="small" />
                  ) : (
                    <>
                      <PencilLine color={colors.primaryText} size={16} strokeWidth={2.2} />
                      <Text style={styles.secondaryText}>Yoklamayı düzenle</Text>
                    </>
                  )}
                </Pressable>
              ) : null}

              {!windowOpen && selectedLesson && !sessionMatches ? (
                <Text style={styles.rule}>Yoklama, dersten 10 dk önce açılır ve ders bittikten 10 dk sonra kapanır.</Text>
              ) : null}
            </View>

            {message ? (
              <View style={[styles.note, { backgroundColor: colors.successSoft }]}>
                <CheckCircle2 color={colors.success} size={16} strokeWidth={2.3} />
                <Text style={[styles.noteText, { color: colors.success }]}>{message}</Text>
              </View>
            ) : null}
            {error ? (
              <View style={[styles.note, { backgroundColor: colors.dangerSoft }]}>
                <TriangleAlert color={colors.danger} size={16} strokeWidth={2.3} />
                <Text style={[styles.noteText, { color: colors.danger }]}>{error}</Text>
              </View>
            ) : null}

            {openMutation.isPending ? <LoadingBlock /> : null}

            {sessionMatches && !openMutation.isPending ? (
              <>
                <View style={styles.listHead}>
                  <Text style={styles.listTitle}>Öğrenciler</Text>
                  {canEdit ? (
                    <Pressable
                      accessibilityRole="button"
                      disabled={loading}
                      hitSlop={6}
                      onPress={markAllPresent}
                      style={({ pressed }) => [styles.allPresent, pressed && styles.pressed]}
                    >
                      <CheckCircle2 color={colors.success} size={15} strokeWidth={2.3} />
                      <Text style={styles.allPresentText}>Hepsi geldi</Text>
                    </Pressable>
                  ) : (
                    <Text style={styles.listCount}>{totalRecords} öğrenci</Text>
                  )}
                </View>

                {totalRecords > 6 ? (
                  <View style={styles.search}>
                    <Search color={colors.textMuted} size={18} strokeWidth={2.2} />
                    <TextInput
                      onChangeText={setSearch}
                      placeholder="Öğrenci ara"
                      placeholderTextColor={colors.textMuted}
                      style={styles.searchInput}
                      value={search}
                    />
                  </View>
                ) : null}

                {filteredRecords.length === 0 ? (
                  <EmptyState
                    message={search ? "Aramanızla eşleşen öğrenci yok." : "Bu derste öğrenci kaydı bulunamadı."}
                    title="Kayıt yok"
                  />
                ) : (
                  <View style={styles.students}>
                    {filteredRecords.map((record, index) => {
                      const person = accentFor(record.studentName);
                      return (
                        <View key={record.studentId} style={[styles.student, index > 0 && styles.studentDivider]}>
                          <View style={styles.studentHead}>
                            <View style={[styles.avatar, { backgroundColor: person.bg }]}>
                              <Text style={[styles.avatarText, { color: person.fg }]}>{initials(record.studentName)}</Text>
                            </View>
                            <View style={styles.studentCopy}>
                              <Text numberOfLines={1} style={styles.studentName}>
                                {record.studentName}
                              </Text>
                              <Text style={styles.studentNo}>No {record.number}</Text>
                            </View>
                            {record.status === "unknown" ? <Text style={styles.waiting}>Bekliyor</Text> : null}
                          </View>
                          <View style={styles.options}>
                            {statuses.map((item) => {
                              const selected = record.status === item.value;
                              return (
                                <Pressable
                                  key={item.value}
                                  accessibilityLabel={`${record.studentName}: ${item.label}`}
                                  accessibilityRole="radio"
                                  accessibilityState={{ selected, disabled: !canEdit }}
                                  disabled={!canEdit}
                                  onPress={() => updateStatus(record.studentId, item.value)}
                                  style={[
                                    styles.option,
                                    selected && { backgroundColor: item.color, borderColor: item.color },
                                    !canEdit && !selected && styles.optionLocked
                                  ]}
                                >
                                  <Text style={[styles.optionText, selected && styles.optionTextSelected]}>{item.label}</Text>
                                </Pressable>
                              );
                            })}
                          </View>
                        </View>
                      );
                    })}
                  </View>
                )}
              </>
            ) : null}
          </>
        ) : null}
      </PageSheet>

      {canEdit ? (
        <View style={[styles.footer, { bottom: isTablet ? insets.bottom + 20 : tabBarClearance(insets.bottom) + 6 }]}>
          <Pressable
            accessibilityRole="button"
            disabled={loading}
            onPress={() => saveMutation.mutate()}
            style={({ pressed }) => [
              styles.finish,
              platformShadow("0 10px 24px rgba(29,78,216,0.34)", {
                shadowColor: "#1d4ed8",
                shadowOffset: { width: 0, height: 8 },
                shadowOpacity: 0.3,
                shadowRadius: 14,
                elevation: 8
              }),
              loading && styles.disabled,
              pressed && styles.pressed
            ]}
          >
            {saveMutation.isPending ? (
              <ActivityIndicator color="#fff" size="small" />
            ) : (
              <>
                <CheckCircle2 color="#fff" size={18} strokeWidth={2.3} />
                <Text style={styles.finishText}>
                  {online ? "Yoklamayı tamamla" : "Tamamla (bağlantı bekleniyor)"}
                  {pendingCount > 0 ? ` · ${pendingCount} bekliyor` : ""}
                </Text>
              </>
            )}
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

type Tone = "idle" | "closed" | "ready" | "open" | "done" | "info";

const TONES: Record<Tone, { fg: string; bg: string; icon: typeof Clock3 }> = {
  idle: { fg: colors.textMuted, bg: colors.background, icon: CalendarDays },
  closed: { fg: colors.warning, bg: colors.warningSoft, icon: Clock3 },
  ready: { fg: colors.primaryText, bg: colors.primarySoft, icon: ClipboardCheck },
  open: { fg: colors.primaryText, bg: colors.primarySoft, icon: PencilLine },
  done: { fg: colors.success, bg: colors.successSoft, icon: CheckCircle2 },
  info: { fg: colors.info, bg: colors.infoSoft, icon: Clock3 }
};

function initials(name: string | undefined) {
  return (name ?? "")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toLocaleUpperCase("tr-TR") ?? "")
    .join("");
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  lessons: { gap: 8 },
  lesson: {
    width: 112,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 18,
    backgroundColor: "rgba(255,255,255,0.16)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.22)",
    gap: 1
  },
  lessonSelected: { backgroundColor: "#ffffff", borderColor: "#ffffff" },
  lessonTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  lessonTime: { fontSize: 12, fontWeight: "600", color: "rgba(255,255,255,0.88)" },
  lessonTimeSelected: { color: colors.textMuted },
  lessonDot: { width: 7, height: 7, borderRadius: 4 },
  lessonClass: { fontSize: 20, fontWeight: "700", color: "#ffffff", letterSpacing: -0.4 },
  lessonClassSelected: { color: "#003cb8" },
  lessonSubject: { fontSize: 12.5, fontWeight: "500", color: "rgba(255,255,255,0.9)" },
  lessonSubjectSelected: { color: colors.textSecondary },
  lessonState: { fontSize: 11, fontWeight: "600", color: "rgba(255,255,255,0.8)", marginTop: 3 },
  lessonStateSelected: { color: colors.textMuted },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 18,
    gap: 16
  },
  stateRow: { flexDirection: "row", alignItems: "center", gap: 14 },
  stateIcon: { width: 48, height: 48, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  stateCopy: { flex: 1, minWidth: 0, gap: 2 },
  stateTitle: { fontSize: 18, fontWeight: "700", color: colors.text, letterSpacing: -0.3 },
  stateDetail: { fontSize: 13.5, lineHeight: 19, color: colors.textMuted },
  progressTrack: { height: 6, borderRadius: 999, backgroundColor: themed("#eef1f6", "#222c40"), overflow: "hidden" },
  progressFill: { height: "100%", borderRadius: 999, backgroundColor: colors.primary },
  progressDone: { backgroundColor: colors.success },
  counts: { flexDirection: "row", gap: 6 },
  count: { flex: 1, alignItems: "center", paddingVertical: 10, borderRadius: 14, backgroundColor: colors.background, gap: 1 },
  countValue: { fontSize: 19, fontWeight: "700", letterSpacing: -0.3 },
  countLabel: { fontSize: 11.5, fontWeight: "500", color: colors.textMuted },
  primary: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    minHeight: 50,
    borderRadius: 16,
    backgroundColor: colors.primary
  },
  primaryText: { fontSize: 15, fontWeight: "600", color: "#ffffff" },
  secondary: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    minHeight: 48,
    borderRadius: 16,
    backgroundColor: colors.primarySoft
  },
  secondaryText: { fontSize: 15, fontWeight: "600", color: colors.primaryText },
  disabled: { opacity: 0.45 },
  pressed: { opacity: 0.7 },
  rule: { fontSize: 12.5, lineHeight: 18, color: colors.textMuted, textAlign: "center" },
  note: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 16 },
  noteText: { flex: 1, fontSize: 13.5, fontWeight: "500", lineHeight: 19 },
  listHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 2, marginTop: 4 },
  listTitle: { fontSize: 16, fontWeight: "600", color: colors.text, letterSpacing: -0.2 },
  listCount: { fontSize: 13, fontWeight: "500", color: colors.textMuted },
  allPresent: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: 34,
    paddingHorizontal: 12,
    borderRadius: 999,
    backgroundColor: colors.successSoft
  },
  allPresentText: { fontSize: 13, fontWeight: "600", color: colors.success },
  search: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 48,
    paddingHorizontal: 14,
    borderRadius: 16,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border
  },
  searchInput: { flex: 1, fontSize: 15, color: colors.text, paddingVertical: 10 },
  students: {
    backgroundColor: colors.surface,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14
  },
  student: { paddingVertical: 14, gap: 12 },
  studentDivider: { borderTopWidth: 1, borderTopColor: colors.border },
  studentHead: { flexDirection: "row", alignItems: "center", gap: 12 },
  avatar: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  avatarText: { fontSize: 13.5, fontWeight: "700" },
  studentCopy: { flex: 1, minWidth: 0 },
  studentName: { fontSize: 15.5, fontWeight: "600", color: colors.text },
  studentNo: { fontSize: 12.5, color: colors.textMuted },
  waiting: { fontSize: 12, fontWeight: "600", color: colors.warning },
  options: { flexDirection: "row", gap: 6 },
  option: {
    flex: 1,
    minHeight: 40,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border
  },
  optionLocked: { opacity: 0.55 },
  optionText: { fontSize: 13, fontWeight: "600", color: colors.textSecondary },
  optionTextSelected: { color: "#ffffff" },
  footer: { position: "absolute", left: 16, right: 16 },
  finish: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    minHeight: 54,
    borderRadius: 18,
    backgroundColor: colors.primary
  },
  finishText: { fontSize: 15, fontWeight: "600", color: "#ffffff" }
});
