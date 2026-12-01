import { Award, Bell, BookOpenCheck, CalendarDays, ClipboardCheck, Loader2, Megaphone, Sun, UserCircle } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Navigate, NavLink, Route, Routes } from "react-router-dom";
import { AppSidebar } from "../../components/ShellChrome";
import type {
  Announcement,
  AuthSession,
  GuardianAttendanceRecord,
  Lesson,
  StudentAcademicSummary,
  StudentHomeworkItem,
  StudentProfile
} from "../../lib/api";
import { api } from "../../lib/api";
import { ProfilePage } from "../pages/ProfilePage";
import { RoleAnnouncementsPage } from "../pages/RoleAnnouncementsPage";
import { RoleNotificationsPage } from "../pages/RoleNotificationsPage";
import { StudentAttendancePage } from "./StudentAttendancePage";
import { StudentGradesPage } from "./StudentGradesPage";
import { StudentHomeworkPage } from "./StudentHomeworkPage";
import { StudentSchedulePage } from "./StudentSchedulePage";
import { StudentTodayPage } from "./StudentTodayPage";
import "../../styles/super-admin-app.css";
import "./StudentConsole.css";

export type StudentData = {
  profile: StudentProfile | null;
  tenantName: string;
  lessons: Lesson[];
  attendance: GuardianAttendanceRecord[];
  homework: StudentHomeworkItem[];
  academic: StudentAcademicSummary | null;
  announcements: Announcement[];
};

const emptyData: StudentData = {
  profile: null,
  tenantName: "",
  lessons: [],
  attendance: [],
  homework: [],
  academic: null,
  announcements: []
};

const tabs = [
  { id: "today", label: "Bugün", icon: <Sun size={18} />, group: "Okulum", primary: true },
  { id: "homework", label: "Ödevler", icon: <BookOpenCheck size={18} />, group: "Okulum", primary: true },
  { id: "schedule", label: "Program", icon: <CalendarDays size={18} />, group: "Okulum", primary: true },
  { id: "grades", label: "Notlarım", icon: <Award size={18} />, group: "Gelişimim", primary: true },
  { id: "attendance", label: "Devamsızlık", icon: <ClipboardCheck size={18} />, group: "Gelişimim", primary: false },
  { id: "announcements", label: "Duyurular", icon: <Megaphone size={18} />, group: "İletişim", primary: false },
  { id: "notifications", label: "Bildirimler", icon: <Bell size={18} />, group: "İletişim", primary: false },
  { id: "profile", label: "Profil", icon: <UserCircle size={18} />, group: "İletişim", primary: true }
] as const;

export function StudentConsole({
  session,
  onLogout,
  onSessionUpdate
}: {
  session: AuthSession;
  onLogout: () => void;
  onSessionUpdate: (session: AuthSession) => void;
}) {
  const [data, setData] = useState<StudentData>(emptyData);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [unread, setUnread] = useState(0);

  const load = useCallback(async () => {
    setError(null);
    let profile: StudentProfile;
    try {
      profile = await api.studentMe();
    } catch (loadError) {
      setData(emptyData);
      setError(loadError instanceof Error ? loadError.message : "Öğrenci bilgileri alınamadı.");
      setLoading(false);
      return;
    }
    const [tenant, schedule, attendance, homework, academic, announcements] = await Promise.allSettled([
      api.tenant(),
      api.studentSchedule(),
      api.studentAttendance(),
      api.studentHomework(),
      api.studentAcademic(),
      api.announcements()
    ]);
    setData({
      profile,
      tenantName: tenant.status === "fulfilled" ? tenant.value.name : "",
      lessons: schedule.status === "fulfilled" ? (schedule.value.lessons ?? []) : [],
      attendance: attendance.status === "fulfilled" ? (attendance.value.records ?? []) : [],
      homework: homework.status === "fulfilled" ? homework.value : [],
      academic: academic.status === "fulfilled" ? academic.value : null,
      announcements: announcements.status === "fulfilled" ? announcements.value : []
    });
    if ([schedule, attendance, homework, academic, announcements].some((result) => result.status === "rejected")) {
      setError("Bazı bilgiler şu anda alınamadı; erişilebilenler gösteriliyor.");
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load, session.principal.userId]);

  const reloadHomework = useCallback(async () => {
    const homework = await api.studentHomework();
    setData((current) => ({ ...current, homework }));
  }, []);

  const todoCount = useMemo(
    () => data.homework.filter((item) => item.status === "pending" || item.status === "overdue").length,
    [data.homework]
  );

  const badge = (id: string) => {
    const count = id === "homework" ? todoCount : id === "notifications" ? unread : 0;
    return count > 0 ? <span className="nav-unread-badge">{count > 9 ? "9+" : count}</span> : null;
  };

  return (
    <div className="admin-shell student-console">
      <AppSidebar
        ariaLabel="Öğrenci menüsü"
        basePath="/dashboard"
        items={tabs.map((tab) => ({ ...tab, badge: badge(tab.id) }))}
        onLogout={onLogout}
        onUnreadNotificationsChange={setUnread}
        tenantName={data.tenantName || "Okulum"}
        tenantSubtitle={data.profile ? `${data.profile.className} · No ${data.profile.schoolNumber}` : undefined}
        userMeta="Öğrenci"
        userName={session.principal.name}
      />

      <main className="admin-workspace student-workspace">
        <div className="st-main">
          {error ? (
            <div className="st-alert st-alert--error" role="alert">
              {error}
            </div>
          ) : null}
          {loading ? (
            <div className="st-loading">
              <Loader2 className="spin" size={18} />
              Bilgilerin hazırlanıyor
            </div>
          ) : data.profile ? (
            <Routes>
              <Route index element={<Navigate to="today" replace />} />
              <Route path="today" element={<StudentTodayPage data={data} firstName={session.principal.name.split(" ")[0]} />} />
              <Route path="homework" element={<StudentHomeworkPage items={data.homework} onChanged={reloadHomework} />} />
              <Route path="schedule" element={<StudentSchedulePage lessons={data.lessons} />} />
              <Route path="grades" element={<StudentGradesPage academic={data.academic} homework={data.homework} />} />
              <Route path="attendance" element={<StudentAttendancePage records={data.attendance} />} />
              <Route path="announcements" element={<RoleAnnouncementsPage announcements={data.announcements} />} />
              <Route path="notifications" element={<RoleNotificationsPage mode="user" onUnreadChange={setUnread} />} />
              <Route path="profile" element={<ProfilePage session={session} onSessionUpdate={onSessionUpdate} />} />
              <Route path="*" element={<Navigate to="today" replace />} />
            </Routes>
          ) : null}
        </div>
      </main>

      {/* Telefon ve küçük tabletlerde başparmak erişimli alt gezinme */}
      <nav className="st-bottom-nav" aria-label="Öğrenci hızlı menüsü">
        {tabs
          .filter((tab) => tab.primary)
          .map((tab) => (
            <NavLink key={tab.id} to={`/dashboard/${tab.id}`} className={({ isActive }) => (isActive ? "is-active" : undefined)}>
              <span className="st-bottom-nav__icon">
                {tab.icon}
                {tab.id === "homework" && todoCount > 0 ? <i aria-hidden /> : null}
              </span>
              {tab.label}
            </NavLink>
          ))}
      </nav>
    </div>
  );
}
