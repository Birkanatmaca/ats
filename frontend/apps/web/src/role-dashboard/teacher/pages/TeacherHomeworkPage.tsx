import { AlertTriangle, ArrowLeft, CalendarClock, CheckCircle2, Loader2, MessageSquareText, Plus, RefreshCw, Save, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { api, type HomeworkAssignment, type HomeworkRoster, type HomeworkRosterEntry, type Lesson } from "../../../lib/api";
import { daysUntil, dueText, formatDateTime, formatHomeworkDate, formatScore, homeworkStatusLabel, localISODate } from "../../homework/homeworkUtils";
import "../../homework/HomeworkPages.css";

type ClassOption = { id: string; name: string; courses: string[] };

function addDaysISO(days: number) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return localISODate(date);
}

function buildClassOptions(lessons: Lesson[]) {
  const map = new Map<string, ClassOption>();
  for (const lesson of lessons) {
    const current = map.get(lesson.classId) ?? { id: lesson.classId, name: lesson.className, courses: [] };
    if (lesson.subjectName && !current.courses.includes(lesson.subjectName)) {
      current.courses.push(lesson.subjectName);
    }
    map.set(lesson.classId, current);
  }
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name, "tr-TR"));
}

const rosterStatusLabel: Record<string, string> = { ...homeworkStatusLabel, pending: "Bekleniyor", overdue: "Teslim etmedi" };

export function TeacherHomeworkPage({ lessons }: { lessons: Lesson[] }) {
  const classOptions = useMemo(() => buildClassOptions(lessons), [lessons]);
  const [classFilter, setClassFilter] = useState("");
  const [assignments, setAssignments] = useState<HomeworkAssignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [roster, setRoster] = useState<HomeworkRoster | null>(null);
  const [rosterLoading, setRosterLoading] = useState(false);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setAssignments(await api.homeworkAssignments());
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Ödev listesi alınamadı.");
    } finally {
      setLoading(false);
    }
  }, []);

  const loadRoster = useCallback(async (assignmentId: string) => {
    setRosterLoading(true);
    try {
      setRoster(await api.homeworkRoster(assignmentId));
    } catch (loadError) {
      setRoster(null);
      setError(loadError instanceof Error ? loadError.message : "Teslim listesi alınamadı.");
    } finally {
      setRosterLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  useEffect(() => {
    setRoster(null);
    if (selectedId) {
      void loadRoster(selectedId);
    }
  }, [selectedId, loadRoster]);

  const visible = useMemo(
    () => assignments.filter((item) => !classFilter || item.classId === classFilter),
    [assignments, classFilter]
  );
  const waitingToGrade = assignments.reduce((sum, item) => sum + Math.max(0, item.submissionCount - item.gradedCount), 0);
  const missingOverdue = assignments
    .filter((item) => daysUntil(item.dueDate) < 0)
    .reduce((sum, item) => sum + Math.max(0, item.studentCount - item.submissionCount), 0);
  const openCount = assignments.filter((item) => daysUntil(item.dueDate) >= 0).length;

  async function handleDelete(assignment: HomeworkAssignment) {
    if (!window.confirm(`“${assignment.title}” ödevi ve tüm teslimleri kalıcı olarak silinsin mi?`)) {
      return;
    }
    try {
      await api.deleteHomeworkAssignment(assignment.id);
      setSelectedId(null);
      setMessage(`“${assignment.title}” silindi.`);
      await reload();
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "Ödev silinemedi.");
    }
  }

  return (
    <section className="hw-page">
      <header className="hw-head">
        <div>
          <h1>Ödevler</h1>
          <p>Ödev ver, kimin teslim ettiğini gör, puan ve geri bildirimle değerlendir.</p>
        </div>
        <div className="hw-head__actions">
          <button className="hw-button hw-button--ghost" type="button" onClick={() => void reload()} disabled={loading}>
            <RefreshCw className={loading ? "spin" : undefined} size={16} />
            Yenile
          </button>
          <button className="hw-button hw-button--primary" type="button" onClick={() => setCreating(true)} disabled={classOptions.length === 0}>
            <Plus size={17} />
            Yeni ödev
          </button>
        </div>
      </header>

      {classOptions.length === 0 ? (
        <p className="hw-alert hw-alert--warning">
          <AlertTriangle size={16} />
          Yayınlanmış ders programında size atanmış sınıf yok. Ders ataması yapıldığında ödev verebilirsiniz.
        </p>
      ) : null}
      {error ? (
        <p className="hw-alert hw-alert--error" role="alert">
          {error}
        </p>
      ) : null}
      {message ? (
        <p className="hw-alert hw-alert--success" role="status">
          <CheckCircle2 size={16} />
          {message}
        </p>
      ) : null}

      <div className="hw-stats">
        <div className="hw-stat">
          <strong>{openCount}</strong>
          <span>Süresi devam eden ödev</span>
        </div>
        <div className="hw-stat hw-stat--primary">
          <strong>{waitingToGrade}</strong>
          <span>Değerlendirme bekleyen teslim</span>
        </div>
        <div className="hw-stat hw-stat--danger">
          <strong>{missingOverdue}</strong>
          <span>Süresi geçmiş, teslim edilmemiş</span>
        </div>
      </div>

      {classOptions.length > 1 ? (
        <div className="hw-chips" role="group" aria-label="Sınıf filtresi">
          <button type="button" className={classFilter === "" ? "is-active" : undefined} onClick={() => setClassFilter("")}>
            Tüm sınıflar
          </button>
          {classOptions.map((item) => (
            <button key={item.id} type="button" className={classFilter === item.id ? "is-active" : undefined} onClick={() => setClassFilter(item.id)}>
              {item.name}
            </button>
          ))}
        </div>
      ) : null}

      <div className={`hw-split${selectedId ? " has-detail" : ""}`}>
        <div className="hw-list">
          {visible.length === 0 ? (
            <p className="hw-empty">{loading ? "Ödevler yükleniyor…" : "Henüz ödev yok. “Yeni ödev” ile ilk ödevi verin."}</p>
          ) : (
            visible.map((assignment) => {
              const total = assignment.studentCount;
              const percent = total > 0 ? Math.round((assignment.submissionCount / total) * 100) : 0;
              const waiting = Math.max(0, assignment.submissionCount - assignment.gradedCount);
              const overdue = daysUntil(assignment.dueDate) < 0;
              return (
                <button
                  key={assignment.id}
                  type="button"
                  className={`hw-card${assignment.id === selectedId ? " is-selected" : ""}`}
                  onClick={() => setSelectedId(assignment.id)}
                >
                  <span className="hw-card__kicker">
                    {assignment.className || "Sınıf"} · {assignment.course || "Ders"}
                  </span>
                  <strong>{assignment.title}</strong>
                  <span className="hw-card__meta">
                    <CalendarClock size={14} />
                    {formatHomeworkDate(assignment.dueDate)}
                    <em className={overdue ? "is-overdue" : undefined}>{dueText(assignment.dueDate)}</em>
                  </span>
                  <span className="hw-progress" role="img" aria-label={`${total} öğrenciden ${assignment.submissionCount} teslim`}>
                    <span style={{ width: `${percent}%` }} />
                  </span>
                  <span className="hw-card__foot">
                    <span>
                      {assignment.submissionCount}/{total} teslim
                    </span>
                    {waiting > 0 ? <span className="hw-pill hw-pill--submitted">{waiting} değerlendirme bekliyor</span> : null}
                  </span>
                </button>
              );
            })
          )}
        </div>

        {selectedId ? (
          <aside className="hw-detail" aria-label="Teslim takibi">
            {rosterLoading && !roster ? (
              <p className="hw-empty">
                <Loader2 className="spin" size={16} /> Teslimler yükleniyor…
              </p>
            ) : roster ? (
              <RosterPanel
                roster={roster}
                onClose={() => setSelectedId(null)}
                onDelete={() => void handleDelete(roster.assignment)}
                onGraded={async () => {
                  await Promise.all([loadRoster(roster.assignment.id), reload()]);
                }}
              />
            ) : (
              <p className="hw-empty">Teslim listesi görüntülenemedi.</p>
            )}
          </aside>
        ) : null}
      </div>

      {creating ? (
        <CreateDialog
          classOptions={classOptions}
          initialClassId={classFilter || classOptions[0]?.id || ""}
          onClose={() => setCreating(false)}
          onCreated={async (created) => {
            setCreating(false);
            setMessage(`“${created.title}” yayınlandı; öğrenci ve velilere bildirim gönderildi.`);
            await reload();
            setSelectedId(created.id);
          }}
        />
      ) : null}
    </section>
  );
}

function RosterPanel({
  roster,
  onClose,
  onDelete,
  onGraded
}: {
  roster: HomeworkRoster;
  onClose: () => void;
  onDelete: () => void;
  onGraded: () => Promise<void>;
}) {
  const [openStudentId, setOpenStudentId] = useState<string | null>(null);
  const { assignment, summary } = roster;

  return (
    <>
      <header className="hw-detail__head">
        <button type="button" className="hw-icon-button hw-detail__back" onClick={onClose} aria-label="Ödev listesine dön">
          <ArrowLeft size={18} />
        </button>
        <div>
          <span className="hw-card__kicker">
            {assignment.className || "Sınıf"} · {assignment.course || "Ders"}
          </span>
          <h2>{assignment.title}</h2>
          <span className="hw-card__meta">
            <CalendarClock size={14} />
            Son teslim {formatHomeworkDate(assignment.dueDate)} · {dueText(assignment.dueDate)}
          </span>
        </div>
        <button type="button" className="hw-icon-button hw-icon-button--danger" onClick={onDelete} aria-label="Ödevi sil" title="Ödevi sil">
          <Trash2 size={17} />
        </button>
        <button type="button" className="hw-icon-button hw-detail__close" onClick={onClose} aria-label="Paneli kapat">
          <X size={18} />
        </button>
      </header>

      {assignment.description ? <p className="hw-detail__description">{assignment.description}</p> : null}

      <div className="hw-summary">
        <span>
          <strong>{summary.total}</strong> öğrenci
        </span>
        <span className="is-submitted">
          <strong>{summary.submitted}</strong> teslim
        </span>
        <span className="is-graded">
          <strong>{summary.graded}</strong> değerlendirildi
        </span>
        <span className="is-missing">
          <strong>{summary.missing}</strong> eksik
        </span>
      </div>

      {roster.entries.length === 0 ? (
        <p className="hw-empty">Bu sınıfta kayıtlı aktif öğrenci yok.</p>
      ) : (
        <ul className="hw-roster">
          {roster.entries.map((entry) => (
            <li key={entry.studentId} className={openStudentId === entry.studentId ? "is-open" : undefined}>
              <button
                type="button"
                className="hw-roster__row"
                disabled={!entry.submission}
                aria-expanded={openStudentId === entry.studentId}
                onClick={() => setOpenStudentId((current) => (current === entry.studentId ? null : entry.studentId))}
              >
                <span className="hw-avatar" aria-hidden>
                  {entry.studentName.slice(0, 1).toLocaleUpperCase("tr-TR")}
                </span>
                <span className="hw-roster__name">
                  <strong>{entry.studentName}</strong>
                  <small>
                    No {entry.studentNumber || "—"}
                    {entry.submission ? ` · ${formatDateTime(entry.submission.submittedAt)}` : ""}
                    {entry.submission?.late ? " · geç teslim" : ""}
                  </small>
                </span>
                {entry.status === "graded" && entry.submission?.score !== undefined ? (
                  <span className="hw-score">{formatScore(entry.submission.score)}</span>
                ) : null}
                <span className={`hw-pill hw-pill--${entry.status}`}>{rosterStatusLabel[entry.status]}</span>
              </button>
              {openStudentId === entry.studentId && entry.submission ? <GradeForm entry={entry} onSaved={onGraded} /> : null}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function GradeForm({ entry, onSaved }: { entry: HomeworkRosterEntry; onSaved: () => Promise<void> }) {
  const submission = entry.submission!;
  const [score, setScore] = useState(submission.score === undefined ? "" : String(submission.score));
  const [feedback, setFeedback] = useState(submission.feedback ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(event: FormEvent) {
    event.preventDefault();
    const trimmed = score.trim().replace(",", ".");
    const numeric = trimmed === "" ? null : Number(trimmed);
    if (numeric !== null && (!Number.isFinite(numeric) || numeric < 0 || numeric > 100)) {
      setError("Puan 0 ile 100 arasında olmalı.");
      return;
    }
    if (numeric === null && !feedback.trim()) {
      setError("Puan veya geri bildirimden en az birini girin.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api.gradeHomeworkSubmission(submission.id, { score: numeric, feedback: feedback.trim() });
      await onSaved();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Değerlendirme kaydedilemedi.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="hw-grade" onSubmit={(event) => void save(event)}>
      <div className="hw-grade__answer">
        <span>
          <MessageSquareText size={14} /> Öğrencinin teslimi
        </span>
        <p>{submission.content}</p>
      </div>
      <div className="hw-grade__fields">
        <label>
          <span>Puan (0–100)</span>
          <input inputMode="decimal" value={score} onChange={(event) => setScore(event.target.value)} placeholder="Örn. 85" />
        </label>
        <label className="hw-grade__feedback">
          <span>Geri bildirim</span>
          <textarea
            value={feedback}
            maxLength={2000}
            onChange={(event) => setFeedback(event.target.value)}
            placeholder="Öğrencinin ve velisinin göreceği kısa değerlendirme"
            rows={3}
          />
        </label>
      </div>
      {error ? (
        <p className="hw-alert hw-alert--error" role="alert">
          {error}
        </p>
      ) : null}
      <button className="hw-button hw-button--primary" type="submit" disabled={busy}>
        {busy ? <Loader2 className="spin" size={16} /> : <Save size={16} />}
        {submission.gradedAt ? "Değerlendirmeyi güncelle" : "Değerlendirmeyi kaydet"}
      </button>
    </form>
  );
}

function CreateDialog({
  classOptions,
  initialClassId,
  onClose,
  onCreated
}: {
  classOptions: ClassOption[];
  initialClassId: string;
  onClose: () => void;
  onCreated: (assignment: HomeworkAssignment) => Promise<void>;
}) {
  const [classId, setClassId] = useState(initialClassId);
  const selectedClass = classOptions.find((item) => item.id === classId) ?? classOptions[0];
  const [course, setCourse] = useState(selectedClass?.courses[0] ?? "");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [dueDate, setDueDate] = useState(addDaysISO(7));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setCourse((current) => (selectedClass?.courses.includes(current) ? current : selectedClass?.courses[0] ?? ""));
  }, [selectedClass]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!classId || !title.trim() || !dueDate) {
      setError("Sınıf, başlık ve son teslim tarihi zorunludur.");
      return;
    }
    if (dueDate < localISODate()) {
      setError("Son teslim tarihi geçmiş bir gün olamaz.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const created = await api.createHomeworkAssignment({
        classId,
        course: course.trim() || "Ders",
        title: title.trim(),
        description: description.trim(),
        dueDate
      });
      await onCreated(created);
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : "Ödev oluşturulamadı.");
      setBusy(false);
    }
  }

  return (
    <div className="hw-dialog-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <form className="hw-dialog" role="dialog" aria-modal="true" aria-labelledby="hw-create-title" onSubmit={(event) => void submit(event)}>
        <header>
          <h2 id="hw-create-title">Yeni ödev</h2>
          <button type="button" className="hw-icon-button" onClick={onClose} aria-label="Kapat">
            <X size={18} />
          </button>
        </header>
        <div className="hw-dialog__grid">
          <label>
            <span>Sınıf</span>
            <select value={classId} onChange={(event) => setClassId(event.target.value)}>
              {classOptions.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>Ders</span>
            <select value={course} onChange={(event) => setCourse(event.target.value)}>
              {(selectedClass?.courses ?? []).map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>
          <label className="is-wide">
            <span>Başlık</span>
            <input autoFocus value={title} maxLength={160} onChange={(event) => setTitle(event.target.value)} placeholder="Örn. Kesirlerde toplama alıştırmaları" />
          </label>
          <label className="is-wide">
            <span>Açıklama</span>
            <textarea
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Beklenen çalışma, sayfa aralığı, teslim şekli"
              rows={4}
            />
          </label>
          <label>
            <span>Son teslim tarihi</span>
            <input type="date" value={dueDate} min={localISODate()} onChange={(event) => setDueDate(event.target.value)} />
          </label>
        </div>
        {error ? (
          <p className="hw-alert hw-alert--error" role="alert">
            {error}
          </p>
        ) : null}
        <footer>
          <button type="button" className="hw-button hw-button--ghost" onClick={onClose} disabled={busy}>
            Vazgeç
          </button>
          <button type="submit" className="hw-button hw-button--primary" disabled={busy}>
            {busy ? <Loader2 className="spin" size={16} /> : <Plus size={16} />}
            Yayınla
          </button>
        </footer>
      </form>
    </div>
  );
}
