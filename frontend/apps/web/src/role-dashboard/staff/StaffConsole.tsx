import { CalendarClock, CheckCircle2, Circle, Loader2, LogOut, Repeat, ShieldCheck } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { AuthSession, StaffMember, StaffTask } from "../../lib/api";
import { api } from "../../lib/api";
import { ProfileSecurityCard } from "../pages/ProfileSecurityCard";
import "../guidance/GuidanceDataPage.css";
import "../pages/ProfilePage.css";
import "../../styles/super-admin-app.css";
import "../student/StudentConsole.css";
import "./StaffConsole.css";

const TAG_LABELS: Record<string, string> = {
  cleaning: "Temizlik",
  cafeteria: "Yemekhane",
  transport: "Servis",
  security: "Güvenlik",
  office: "Büro",
  maintenance: "Teknik / bakım",
  health: "Sağlık",
  other: "Personel"
};

const REPEAT_LABELS: Record<string, string> = { daily: "Her gün", weekly: "Her hafta" };

function dueLabel(task: StaffTask) {
  if (!task.dueDate) return { text: "", overdue: false };
  const due = new Date(`${task.dueDate}T00:00:00`);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const days = Math.round((due.getTime() - today.getTime()) / 86_400_000);
  if (days === 0) return { text: "Bugün", overdue: false };
  if (days === 1) return { text: "Yarın", overdue: false };
  if (days < 0 && task.status !== "done") return { text: `${-days} gün gecikti`, overdue: true };
  return { text: new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long" }).format(due), overdue: false };
}

/**
 * Personelin web ekranı: müdürün verdiği görevler. Yönetim sayfaları ve bildirimler mobil
 * uygulamadadır; burada yalnızca görev listesi ve tamamlama vardır.
 */
export function StaffConsole({
  session,
  onLogout,
  onSessionUpdate
}: {
  session: AuthSession;
  onLogout: () => void;
  onSessionUpdate: (session: AuthSession) => void;
}) {
  const [securityOpen, setSecurityOpen] = useState(false);
  const [me, setMe] = useState<StaffMember | null>(null);
  const [tasks, setTasks] = useState<StaffTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    const [profile, list] = await Promise.allSettled([api.staffMe(), api.myStaffTasks()]);
    if (profile.status === "fulfilled") setMe(profile.value);
    if (list.status === "fulfilled") setTasks(list.value);
    else setError(list.reason instanceof Error ? list.reason.message : "Görevler alınamadı.");
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load, session.principal.userId]);

  const { todo, done } = useMemo(() => {
    const sorted = [...tasks].sort((a, b) => (a.dueDate || "9999").localeCompare(b.dueDate || "9999"));
    return { todo: sorted.filter((task) => task.status === "todo"), done: sorted.filter((task) => task.status === "done") };
  }, [tasks]);

  async function toggle(task: StaffTask) {
    setBusyId(task.id);
    setError(null);
    try {
      const updated = await api.setMyStaffTaskStatus(task.id, task.status === "done" ? "todo" : "done");
      setTasks((current) => current.map((item) => (item.id === updated.id ? updated : item)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Görev güncellenemedi.");
    } finally {
      setBusyId(null);
    }
  }

  const role = me ? [me.title, TAG_LABELS[me.tag] ?? "Personel"].filter(Boolean).join(" · ") : "Personel";

  function renderTask(task: StaffTask) {
    const due = dueLabel(task);
    const isDone = task.status === "done";
    return (
      <li key={task.id} className={`staff-task${isDone ? " is-done" : ""}`}>
        <button
          type="button"
          className="staff-task__check"
          aria-label={isDone ? `${task.title}: tamamlandı, geri al` : `${task.title}: tamamlandı işaretle`}
          aria-pressed={isDone}
          disabled={busyId === task.id}
          onClick={() => void toggle(task)}
        >
          {busyId === task.id ? <Loader2 className="spin" size={20} /> : isDone ? <CheckCircle2 size={22} /> : <Circle size={22} />}
        </button>
        <div className="staff-task__copy">
          <strong>{task.title}</strong>
          {task.description ? <p>{task.description}</p> : null}
          {due.text || task.repeat ? (
            <span className="staff-task__meta">
              {due.text ? (
                <span className={due.overdue ? "is-overdue" : undefined}>
                  <CalendarClock size={14} /> {due.text}
                </span>
              ) : null}
              {task.repeat ? (
                <span>
                  <Repeat size={14} /> {REPEAT_LABELS[task.repeat] ?? ""}
                </span>
              ) : null}
            </span>
          ) : null}
        </div>
      </li>
    );
  }

  return (
    <div className="student-console staff-console">
      <main className="st-main">
        <section className="st-page">
          <header className="st-page-head staff-head">
            <div>
              <h1>Merhaba, {session.principal.name.split(" ")[0]}</h1>
              <p>{role}</p>
            </div>
            <div className="staff-head__actions">
              <button
                type="button"
                className="staff-logout"
                aria-expanded={securityOpen}
                aria-controls="staff-security"
                onClick={() => setSecurityOpen((open) => !open)}
              >
                <ShieldCheck size={17} /> Hesap güvenliği
              </button>
              <button type="button" className="staff-logout" onClick={onLogout}>
                <LogOut size={17} /> Çıkış
              </button>
            </div>
          </header>

          {securityOpen ? (
            <div className="profile-page staff-security" id="staff-security">
              <ProfileSecurityCard session={session} onSessionUpdate={onSessionUpdate} />
            </div>
          ) : null}

          {error ? (
            <div className="st-alert st-alert--error" role="alert">
              {error}
            </div>
          ) : null}

          {loading ? (
            <div className="st-loading">
              <Loader2 className="spin" size={18} /> Görevleriniz hazırlanıyor
            </div>
          ) : (
            <>
              <article className="st-card">
                <header className="st-card__head">
                  <h2>Yapılacak görevler</h2>
                  <span className="staff-count">{todo.length}</span>
                </header>
                {todo.length === 0 ? (
                  <p className="st-empty">Bekleyen göreviniz yok. Okul müdürünüz yeni görev verdiğinde burada görünür.</p>
                ) : (
                  <ul className="staff-list">{todo.map(renderTask)}</ul>
                )}
              </article>

              {done.length > 0 ? (
                <article className="st-card">
                  <header className="st-card__head">
                    <h2>Tamamlananlar</h2>
                    <span className="staff-count">{done.length}</span>
                  </header>
                  <ul className="staff-list">{done.map(renderTask)}</ul>
                </article>
              ) : null}

              <p className="staff-note">Duyurular, bildirimler ve size açılan yönetim sayfaları OGTA mobil uygulamasındadır.</p>
            </>
          )}
        </section>
      </main>
    </div>
  );
}
