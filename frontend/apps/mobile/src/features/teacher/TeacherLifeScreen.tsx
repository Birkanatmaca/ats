import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BookOpenCheck, Check, ChevronDown, ChevronUp, Clock, Search, UsersRound, X } from "lucide-react-native";
import { useMemo, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { api } from "@/shared/api/client";
import { queryKeys } from "@/shared/api/queryKeys";
import type { Club, ClubMembershipStatus, StudyAttendanceStatus, StudySession } from "@/shared/api/types";
import { accentFor, accents, colors } from "@/shared/theme/colors";
import { ErrorState } from "@/shared/ui/ErrorState";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import { PageSheet } from "@/shared/ui/PageSheet";
import { TabletColumns } from "@/shared/ui/TabletColumns";

type Section = "study" | "clubs";
type Phase = "now" | "today" | "upcoming" | "past";

const STATUS_OPTIONS: { key: StudyAttendanceStatus; label: string; fg: string; bg: string }[] = [
  { key: "attended", label: "Katıldı", fg: accents.green.fg, bg: accents.green.bg },
  { key: "excused", label: "Mazeretli", fg: accents.amber.fg, bg: accents.amber.bg },
  { key: "absent", label: "Gelmedi", fg: colors.danger, bg: colors.dangerSoft }
];

const PHASE_META: Record<Phase, { label: string; fg: string; bg: string }> = {
  now: { label: "Şimdi", fg: accents.orange.fg, bg: accents.orange.bg },
  today: { label: "Bugün", fg: accents.blue.fg, bg: accents.blue.bg },
  upcoming: { label: "Yaklaşan", fg: accents.violet.fg, bg: accents.violet.bg },
  past: { label: "Tamamlandı", fg: colors.textMuted, bg: colors.background }
};

const MEMBERSHIP_META: Record<ClubMembershipStatus, { label: string; fg: string; bg: string }> = {
  active: { label: "Aktif", fg: accents.green.fg, bg: accents.green.bg },
  waitlisted: { label: "Bekleme", fg: accents.amber.fg, bg: accents.amber.bg },
  left: { label: "Ayrıldı", fg: colors.textMuted, bg: colors.background }
};

function phaseOf(session: StudySession, now: number): Phase {
  const start = new Date(session.startsAt).getTime();
  const end = new Date(session.endsAt).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end)) return "upcoming";
  if (now >= start && now <= end) return "now";
  if (end < now) return "past";
  return new Date(start).toDateString() === new Date(now).toDateString() ? "today" : "upcoming";
}

function timeLabel(session: StudySession) {
  const start = new Date(session.startsAt);
  const end = new Date(session.endsAt);
  if (Number.isNaN(start.getTime())) return "";
  const clock = (date: Date) => date.toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" });
  const today = new Date();
  const tomorrow = new Date(today.getTime() + 86_400_000);
  const day =
    start.toDateString() === today.toDateString()
      ? "Bugün"
      : start.toDateString() === tomorrow.toDateString()
        ? "Yarın"
        : start.toLocaleDateString("tr-TR", { day: "numeric", month: "long", weekday: "short" });
  return `${day} · ${clock(start)}${Number.isNaN(end.getTime()) ? "" : ` – ${clock(end)}`}`;
}

function matches(text: string | undefined, q: string) {
  return (text ?? "").toLocaleLowerCase("tr-TR").includes(q);
}

type RosterRow = { studentId: string; name: string; schoolNumber?: string; saved?: StudyAttendanceStatus };

/**
 * Öğretmenin ders dışı işleri: kendi etütleri ve danışmanı olduğu kulüpler.
 * Etütte sınıf listesinin tamamı için katılım alınır; kulüpte üyeler ve bekleme listesi görülür.
 */
export function TeacherLifeScreen() {
  const queryClient = useQueryClient();
  const sessionsQ = useQuery({ queryKey: queryKeys.studySessions, queryFn: () => api.studySessions() });
  const clubsQ = useQuery({ queryKey: queryKeys.clubs, queryFn: () => api.clubs() });
  const studentsQ = useQuery({ queryKey: queryKeys.teacherStudents, queryFn: () => api.teacherStudents() });
  const [section, setSection] = useState<Section>("study");
  const [search, setSearch] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  // Kaydedilmemiş katılım işaretleri: etüt -> öğrenci -> durum.
  const [drafts, setDrafts] = useState<Record<string, Record<string, StudyAttendanceStatus>>>({});
  const [savedId, setSavedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const saveMut = useMutation({
    mutationFn: ({ sessionId, records }: { sessionId: string; records: { studentId: string; status: StudyAttendanceStatus }[] }) =>
      api.recordStudyAttendance(sessionId, records),
    onSuccess: async (_data, { sessionId }) => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.studySessions });
      setDrafts((all) => {
        const next = { ...all };
        delete next[sessionId];
        return next;
      });
      setSavedId(sessionId);
      setError(null);
    },
    onError: (err) => setError(err instanceof Error ? err.message : "Katılım kaydedilemedi.")
  });

  const now = Date.now();
  const q = search.trim().toLocaleLowerCase("tr-TR");
  const students = studentsQ.data ?? [];

  const sessions = useMemo(() => {
    const order: Record<Phase, number> = { now: 0, today: 1, upcoming: 2, past: 3 };
    return [...(sessionsQ.data ?? [])].sort((a, b) => {
      const pa = phaseOf(a, now);
      const pb = phaseOf(b, now);
      if (pa !== pb) return order[pa] - order[pb];
      const diff = new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime();
      return pa === "past" ? -diff : diff;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionsQ.data]);
  const clubs = clubsQ.data ?? [];

  const visibleSessions = q
    ? sessions.filter(
        (item) => matches(item.title, q) || matches(item.className, q) || matches(item.subjectName, q) || item.attendance.some((a) => matches(a.studentName, q))
      )
    : sessions;
  const visibleClubs = q
    ? clubs.filter((item) => matches(item.name, q) || matches(item.description, q) || item.memberships.some((m) => matches(m.studentName, q)))
    : clubs;

  const marked = sessions.reduce((sum, item) => sum + item.attendance.length, 0);
  const attended = sessions.reduce((sum, item) => sum + item.attendance.filter((a) => a.status === "attended").length, 0);
  const rate = marked ? Math.round((attended / marked) * 100) : null;
  const members = clubs.reduce((sum, item) => sum + item.memberships.filter((m) => m.status === "active").length, 0);
  const pendingToday = sessions.filter((item) => {
    const phase = phaseOf(item, now);
    return (phase === "now" || phase === "today") && item.attendance.length === 0;
  }).length;

  function rosterFor(session: StudySession): RosterRow[] {
    const saved = new Map(session.attendance.map((item) => [item.studentId, item]));
    const rows: RosterRow[] = students
      .filter((student) => !session.classId || student.classId === session.classId)
      .map((student) => ({
        studentId: student.id,
        name: `${student.firstName} ${student.lastName}`.trim(),
        schoolNumber: student.schoolNumber,
        saved: saved.get(student.id)?.status
      }));
    const known = new Set(rows.map((row) => row.studentId));
    // Sınıf listesinde olmayan ama kaydı bulunan öğrenciler de görünür.
    for (const item of session.attendance) {
      if (!known.has(item.studentId)) {
        rows.push({ studentId: item.studentId, name: item.studentName || "Öğrenci", schoolNumber: item.schoolNumber, saved: item.status });
      }
    }
    return rows.sort((a, b) => a.name.localeCompare(b.name, "tr"));
  }

  function mark(sessionId: string, studentId: string, status: StudyAttendanceStatus) {
    setSavedId(null);
    setDrafts((all) => ({ ...all, [sessionId]: { ...all[sessionId], [studentId]: status } }));
  }

  function save(session: StudySession, roster: RosterRow[]) {
    const draft = drafts[session.id] ?? {};
    // Yalnızca değişenler gönderilir: "gelmedi" kaydı veliye bildirim gönderir, yinelenmemeli.
    const records = roster
      .filter((row) => draft[row.studentId] && draft[row.studentId] !== row.saved)
      .map((row) => ({ studentId: row.studentId, status: draft[row.studentId] }));
    if (!records.length) return;
    saveMut.mutate({ sessionId: session.id, records });
  }

  const loading = sessionsQ.isLoading || clubsQ.isLoading;
  const loadError = sessionsQ.error ?? clubsQ.error;

  return (
    <PageSheet
      header={
        <View style={styles.header}>
          <View style={styles.statRow}>
            <HeaderStat label={pendingToday ? "bugün katılım bekliyor" : "etüt"} value={String(pendingToday || sessions.length)} />
            <HeaderStat label="katılım oranı" value={rate === null ? "–" : `%${rate}`} />
            <HeaderStat label="kulüp üyesi" value={String(members)} />
          </View>
          <View style={styles.segment}>
            {(
              [
                { key: "study", label: "Etütlerim", count: sessions.length },
                { key: "clubs", label: "Kulüplerim", count: clubs.length }
              ] as const
            ).map((item) => {
              const active = section === item.key;
              return (
                <Pressable
                  key={item.key}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => setSection(item.key)}
                  style={[styles.segmentItem, active && styles.segmentItemActive]}
                >
                  <Text style={[styles.segmentText, active && styles.segmentTextActive]}>{item.label}</Text>
                  <View style={[styles.segmentCount, active && styles.segmentCountActive]}>
                    <Text style={[styles.segmentCountText, active && styles.segmentCountTextActive]}>{item.count}</Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
        </View>
      }
      refreshing={sessionsQ.isRefetching || clubsQ.isRefetching}
      subtitle="Etüt katılımı ve danışman kulüplerim"
      title="Etüt & kulüp"
      tone="orange"
      onRefresh={() => {
        void sessionsQ.refetch();
        void clubsQ.refetch();
        void studentsQ.refetch();
      }}
    >
      <View style={styles.searchWrap}>
        <Search color={colors.textMuted} size={17} strokeWidth={2.2} />
        <TextInput
          onChangeText={setSearch}
          placeholder={section === "study" ? "Etüt, sınıf ya da öğrenci ara" : "Kulüp ya da üye ara"}
          placeholderTextColor={colors.textMuted}
          style={styles.searchInput}
          value={search}
        />
        {search ? (
          <Pressable accessibilityLabel="Aramayı temizle" hitSlop={10} onPress={() => setSearch("")}>
            <X color={colors.textMuted} size={17} strokeWidth={2.2} />
          </Pressable>
        ) : null}
      </View>

      {error ? <ErrorState message={error} onRetry={() => setError(null)} /> : null}
      {loading ? <LoadingBlock /> : null}
      {!loading && loadError ? (
        <ErrorState
          message={loadError.message}
          onRetry={() => {
            void sessionsQ.refetch();
            void clubsQ.refetch();
          }}
        />
      ) : null}

      {!loading && !loadError && section === "study" ? (
        visibleSessions.length === 0 ? (
          <Empty
            icon={<BookOpenCheck color={accents.orange.fg} size={22} strokeWidth={2.2} />}
            text={q ? "Aramaya uyan etüt bulunamadı." : "Size atanmış bir etüt yok. Etütleri okul yönetimi oluşturur; atandığında burada görünür."}
            title={q ? "Sonuç yok" : "Etüt yok"}
          />
        ) : (
          <TabletColumns>
            {visibleSessions.map((session) => {
              const roster = rosterFor(session);
              return (
                <SessionCard
                  key={session.id}
                  draft={drafts[session.id] ?? {}}
                  justSaved={savedId === session.id}
                  open={openId === session.id}
                  phase={phaseOf(session, now)}
                  roster={roster}
                  saving={saveMut.isPending && saveMut.variables?.sessionId === session.id}
                  session={session}
                  onMark={(studentId, status) => mark(session.id, studentId, status)}
                  onMarkAll={() => {
                    setSavedId(null);
                    setDrafts((all) => ({
                      ...all,
                      [session.id]: Object.fromEntries(roster.map((row) => [row.studentId, "attended" as const]))
                    }));
                  }}
                  onSave={() => save(session, roster)}
                  onToggle={() => setOpenId(openId === session.id ? null : session.id)}
                />
              );
            })}
          </TabletColumns>
        )
      ) : null}

      {!loading && !loadError && section === "clubs" ? (
        visibleClubs.length === 0 ? (
          <Empty
            icon={<UsersRound color={accents.orange.fg} size={22} strokeWidth={2.2} />}
            text={q ? "Aramaya uyan kulüp ya da üye bulunamadı." : "Danışmanı olduğunuz bir kulüp yok. Kulüpleri okul yönetimi tanımlar."}
            title={q ? "Sonuç yok" : "Kulüp yok"}
          />
        ) : (
          <TabletColumns>
            {visibleClubs.map((club) => (
              <ClubCard key={club.id} club={club} open={openId === club.id} query={q} onToggle={() => setOpenId(openId === club.id ? null : club.id)} />
            ))}
          </TabletColumns>
        )
      ) : null}
    </PageSheet>
  );
}

function HeaderStat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text numberOfLines={1} style={styles.statLabel}>
        {label}
      </Text>
    </View>
  );
}

function Empty({ icon, title, text }: { icon: React.ReactNode; title: string; text: string }) {
  return (
    <View style={styles.empty}>
      <View style={styles.emptyIcon}>{icon}</View>
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyText}>{text}</Text>
    </View>
  );
}

function CapacityBar({ used, capacity, color }: { used: number; capacity: number; color: string }) {
  const ratio = capacity > 0 ? Math.min(1, used / capacity) : 0;
  return (
    <View style={styles.barTrack}>
      <View style={[styles.barFill, { width: `${Math.round(ratio * 100)}%`, backgroundColor: ratio >= 1 ? colors.danger : color }]} />
    </View>
  );
}

function SessionCard({
  session,
  phase,
  roster,
  draft,
  open,
  saving,
  justSaved,
  onToggle,
  onMark,
  onMarkAll,
  onSave
}: {
  session: StudySession;
  phase: Phase;
  roster: RosterRow[];
  draft: Record<string, StudyAttendanceStatus>;
  open: boolean;
  saving: boolean;
  justSaved: boolean;
  onToggle: () => void;
  onMark: (studentId: string, status: StudyAttendanceStatus) => void;
  onMarkAll: () => void;
  onSave: () => void;
}) {
  const meta = PHASE_META[phase];
  const accent = accentFor(session.className || session.title);
  const statusOf = (row: RosterRow) => draft[row.studentId] ?? row.saved;
  const counts = { attended: 0, excused: 0, absent: 0 } as Record<StudyAttendanceStatus, number>;
  for (const row of roster) {
    const status = statusOf(row);
    if (status) counts[status] += 1;
  }
  const markedCount = counts.attended + counts.excused + counts.absent;
  const changed = roster.filter((row) => draft[row.studentId] && draft[row.studentId] !== row.saved).length;

  return (
    <View style={[styles.card, phase === "now" && styles.cardLive]}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={onToggle} style={styles.cardHead}>
        <View style={[styles.cardIcon, { backgroundColor: accent.bg }]}>
          <BookOpenCheck color={accent.fg} size={19} strokeWidth={2.2} />
        </View>
        <View style={styles.cardCopy}>
          <Text numberOfLines={2} style={styles.cardTitle}>
            {session.title}
          </Text>
          <Text numberOfLines={1} style={styles.cardMeta}>
            {[session.className || "Tüm sınıflar", session.subjectName].filter(Boolean).join(" · ")}
          </Text>
        </View>
        <View style={[styles.pill, { backgroundColor: meta.bg }]}>
          <Text style={[styles.pillText, { color: meta.fg }]}>{meta.label}</Text>
        </View>
      </Pressable>

      <View style={styles.timeRow}>
        <Clock color={colors.textMuted} size={14} strokeWidth={2.2} />
        <Text style={styles.timeText}>{timeLabel(session)}</Text>
      </View>

      <View style={styles.capacityRow}>
        <CapacityBar capacity={session.capacity} color={accent.fg} used={counts.attended} />
        <Text style={styles.capacityText}>
          {counts.attended}/{session.capacity} katıldı
        </Text>
      </View>
      {session.capacityWarning ? <Text style={styles.warning}>{session.capacityWarning}</Text> : null}

      <Pressable accessibilityRole="button" onPress={onToggle} style={({ pressed }) => [styles.toggle, pressed && styles.pressed]}>
        <Text style={styles.toggleText}>
          {markedCount === 0
            ? "Katılım al"
            : `${markedCount}/${roster.length} işaretlendi${counts.absent ? ` · ${counts.absent} gelmedi` : ""}${counts.excused ? ` · ${counts.excused} mazeretli` : ""}`}
        </Text>
        {open ? <ChevronUp color={colors.primary} size={17} strokeWidth={2.4} /> : <ChevronDown color={colors.primary} size={17} strokeWidth={2.4} />}
      </Pressable>

      {open ? (
        <View style={styles.roster}>
          {roster.length === 0 ? (
            <Text style={styles.rosterEmpty}>Bu etüdün sınıfında size bağlı öğrenci bulunamadı.</Text>
          ) : (
            <>
              <Pressable accessibilityRole="button" onPress={onMarkAll} style={({ pressed }) => [styles.markAll, pressed && styles.pressed]}>
                <Check color={accents.green.fg} size={15} strokeWidth={2.6} />
                <Text style={styles.markAllText}>Tümünü katıldı işaretle</Text>
              </Pressable>
              {roster.map((row) => {
                const current = statusOf(row);
                return (
                  <View key={row.studentId} style={styles.rosterRow}>
                    <View style={styles.rosterCopy}>
                      <Text numberOfLines={1} style={styles.rosterName}>
                        {row.name}
                      </Text>
                      {row.schoolNumber ? <Text style={styles.rosterNo}>No {row.schoolNumber}</Text> : null}
                    </View>
                    <View style={styles.options}>
                      {STATUS_OPTIONS.map((option) => {
                        const active = current === option.key;
                        return (
                          <Pressable
                            key={option.key}
                            accessibilityLabel={`${row.name}: ${option.label}`}
                            accessibilityRole="button"
                            accessibilityState={{ selected: active }}
                            onPress={() => onMark(row.studentId, option.key)}
                            style={[styles.option, active && { backgroundColor: option.bg, borderColor: option.fg }]}
                          >
                            <Text style={[styles.optionText, active && { color: option.fg }]}>{option.label}</Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>
                );
              })}
              {counts.absent > 0 && changed > 0 ? (
                <Text style={styles.note}>"Gelmedi" olarak kaydedilen öğrencilerin velisine bildirim gider.</Text>
              ) : null}
              <Pressable
                accessibilityRole="button"
                disabled={saving || changed === 0}
                onPress={onSave}
                style={({ pressed }) => [styles.saveBtn, (saving || changed === 0) && styles.saveBtnDisabled, pressed && styles.pressed]}
              >
                {saving ? <ActivityIndicator color="#fff" /> : null}
                {!saving ? (
                  <Text style={styles.saveBtnText}>
                    {changed > 0 ? `Katılımı kaydet (${changed})` : justSaved ? "Kaydedildi" : "Değişiklik yok"}
                  </Text>
                ) : null}
              </Pressable>
            </>
          )}
        </View>
      ) : null}
    </View>
  );
}

function ClubCard({ club, open, query, onToggle }: { club: Club; open: boolean; query: string; onToggle: () => void }) {
  const accent = accentFor(club.name);
  const active = club.memberships.filter((item) => item.status === "active");
  const waiting = club.memberships.filter((item) => item.status === "waitlisted");
  const listed = club.memberships
    .filter((item) => item.status !== "left")
    .filter((item) => !query || matches(item.studentName, query) || matches(club.name, query))
    .sort((a, b) => (a.status === b.status ? (a.studentName ?? "").localeCompare(b.studentName ?? "", "tr") : a.status === "active" ? -1 : 1));
  const free = Math.max(0, club.capacity - active.length);
  // Arama bir üyeye denk geldiyse liste kendiliğinden açılır.
  const expanded = open || (query.length > 0 && listed.length > 0 && !matches(club.name, query));

  return (
    <View style={styles.card}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded }} onPress={onToggle} style={styles.cardHead}>
        <View style={[styles.cardIcon, { backgroundColor: accent.bg }]}>
          <UsersRound color={accent.fg} size={19} strokeWidth={2.2} />
        </View>
        <View style={styles.cardCopy}>
          <Text numberOfLines={2} style={styles.cardTitle}>
            {club.name}
          </Text>
          {club.description ? (
            <Text numberOfLines={2} style={styles.cardMeta}>
              {club.description}
            </Text>
          ) : null}
        </View>
        {expanded ? <ChevronUp color={colors.textMuted} size={18} strokeWidth={2.2} /> : <ChevronDown color={colors.textMuted} size={18} strokeWidth={2.2} />}
      </Pressable>

      <View style={styles.capacityRow}>
        <CapacityBar capacity={club.capacity} color={accent.fg} used={active.length} />
        <Text style={styles.capacityText}>
          {active.length}/{club.capacity} üye
        </Text>
      </View>

      <View style={styles.chips}>
        <View style={[styles.pill, { backgroundColor: free ? accents.green.bg : colors.dangerSoft }]}>
          <Text style={[styles.pillText, { color: free ? accents.green.fg : colors.danger }]}>{free ? `${free} boş yer` : "Kontenjan dolu"}</Text>
        </View>
        {waiting.length ? (
          <View style={[styles.pill, { backgroundColor: accents.amber.bg }]}>
            <Text style={[styles.pillText, { color: accents.amber.fg }]}>{waiting.length} beklemede</Text>
          </View>
        ) : null}
      </View>

      {expanded ? (
        <View style={styles.roster}>
          {listed.length === 0 ? (
            <Text style={styles.rosterEmpty}>Bu kulüpte henüz üye yok.</Text>
          ) : (
            listed.map((item) => {
              const meta = MEMBERSHIP_META[item.status];
              return (
                <View key={item.id} style={styles.memberRow}>
                  <View style={styles.rosterCopy}>
                    <Text numberOfLines={1} style={styles.rosterName}>
                      {item.studentName || "Öğrenci"}
                    </Text>
                    <Text style={styles.rosterNo}>{[item.className, item.schoolNumber ? `No ${item.schoolNumber}` : ""].filter(Boolean).join(" · ")}</Text>
                  </View>
                  <View style={[styles.pill, { backgroundColor: meta.bg }]}>
                    <Text style={[styles.pillText, { color: meta.fg }]}>{meta.label}</Text>
                  </View>
                </View>
              );
            })
          )}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { gap: 12 },
  statRow: { flexDirection: "row", gap: 8 },
  stat: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 16,
    backgroundColor: "rgba(255,255,255,0.16)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.26)",
    gap: 1
  },
  statValue: { fontSize: 20, fontWeight: "700", color: "#fff", letterSpacing: -0.3 },
  statLabel: { fontSize: 11.5, fontWeight: "500", color: "rgba(255,255,255,0.88)" },
  segment: { flexDirection: "row", padding: 4, borderRadius: 16, backgroundColor: "rgba(255,255,255,0.18)", gap: 4 },
  segmentItem: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, paddingVertical: 9, borderRadius: 12 },
  segmentItemActive: { backgroundColor: "#fff" },
  segmentText: { fontSize: 13.5, fontWeight: "600", color: "#fff" },
  segmentTextActive: { color: accents.orange.fg },
  segmentCount: { minWidth: 22, paddingHorizontal: 6, paddingVertical: 1, borderRadius: 999, backgroundColor: "rgba(255,255,255,0.22)", alignItems: "center" },
  segmentCountActive: { backgroundColor: accents.orange.bg },
  segmentCountText: { fontSize: 11.5, fontWeight: "700", color: "#fff" },
  segmentCountTextActive: { color: accents.orange.fg },

  searchWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    paddingHorizontal: 14,
    minHeight: 46,
    borderRadius: 14,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border
  },
  searchInput: { flex: 1, fontSize: 14.5, color: colors.text, paddingVertical: 10 },

  card: { backgroundColor: colors.surface, borderRadius: 20, borderWidth: 1, borderColor: colors.border, padding: 14, gap: 11 },
  cardLive: { borderColor: accents.orange.fg },
  cardHead: { flexDirection: "row", alignItems: "center", gap: 11 },
  cardIcon: { width: 42, height: 42, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  cardCopy: { flex: 1, gap: 2 },
  cardTitle: { fontSize: 15.5, fontWeight: "700", color: colors.text, letterSpacing: -0.2 },
  cardMeta: { fontSize: 12.5, fontWeight: "500", color: colors.textMuted },
  pill: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999 },
  pillText: { fontSize: 11.5, fontWeight: "700" },
  timeRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  timeText: { fontSize: 13, fontWeight: "600", color: colors.text },
  capacityRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  barTrack: { flex: 1, height: 7, borderRadius: 999, backgroundColor: colors.background, overflow: "hidden" },
  barFill: { height: 7, borderRadius: 999 },
  capacityText: { fontSize: 12, fontWeight: "600", color: colors.textMuted },
  warning: { fontSize: 12, fontWeight: "600", color: colors.warning },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
  toggle: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingHorizontal: 13,
    paddingVertical: 11,
    borderRadius: 13,
    backgroundColor: colors.primarySoft
  },
  toggleText: { flex: 1, fontSize: 13, fontWeight: "700", color: colors.primary },
  pressed: { opacity: 0.85 },

  roster: { gap: 9, paddingTop: 2 },
  rosterEmpty: { fontSize: 13, color: colors.textMuted, lineHeight: 19 },
  markAll: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", paddingHorizontal: 11, paddingVertical: 7, borderRadius: 999, backgroundColor: accents.green.bg },
  markAllText: { fontSize: 12.5, fontWeight: "700", color: accents.green.fg },
  rosterRow: { gap: 7, paddingTop: 9, borderTopWidth: 1, borderTopColor: colors.border },
  memberRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingTop: 9, borderTopWidth: 1, borderTopColor: colors.border },
  rosterCopy: { flex: 1, flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 8 },
  rosterName: { flexShrink: 1, fontSize: 14, fontWeight: "600", color: colors.text },
  rosterNo: { fontSize: 11.5, fontWeight: "500", color: colors.textMuted },
  options: { flexDirection: "row", gap: 6 },
  option: { flex: 1, alignItems: "center", paddingVertical: 8, borderRadius: 11, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  optionText: { fontSize: 12.5, fontWeight: "700", color: colors.textMuted },
  note: { fontSize: 12, color: colors.textMuted, lineHeight: 17 },
  saveBtn: { minHeight: 46, borderRadius: 14, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center", marginTop: 2 },
  saveBtnDisabled: { opacity: 0.5 },
  saveBtnText: { color: "#fff", fontSize: 14, fontWeight: "700" },

  empty: { alignItems: "center", gap: 6, paddingVertical: 34, paddingHorizontal: 22, borderRadius: 20, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  emptyIcon: { width: 48, height: 48, borderRadius: 16, backgroundColor: accents.orange.bg, alignItems: "center", justifyContent: "center", marginBottom: 4 },
  emptyTitle: { fontSize: 15.5, fontWeight: "700", color: colors.text },
  emptyText: { fontSize: 13, color: colors.textMuted, textAlign: "center", lineHeight: 19 }
});
