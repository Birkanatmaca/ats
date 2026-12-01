import { CalendarClock, Loader2, MessageSquareText, RefreshCw, Send } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { api, type StudentHomeworkItem } from "../../../lib/api";
import { dueText, formatDateTime, formatHomeworkDate, formatScore, homeworkStatusLabel } from "../../homework/homeworkUtils";
import "../../homework/HomeworkPages.css";
import type { GuardianChild } from "../types";

const guardianStatusLabel: Record<string, string> = { ...homeworkStatusLabel, pending: "Bekleniyor", overdue: "Teslim edilmedi" };

/** Veli öncelikle izler; öğrencinin hesabı yoksa bekleyen ödevi çocuğu adına teslim edebilir. */
export function GuardianHomeworkPage({ child }: { child: GuardianChild }) {
  const [items, setItems] = useState<StudentHomeworkItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitFor, setSubmitFor] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);

  async function submitOnBehalf(assignmentId: string) {
    const content = draft.trim();
    if (!content) {
      setError("Teslim notu boş olamaz.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api.submitHomeworkAssignment(assignmentId, { studentId: child.id, content });
      setSubmitFor(null);
      setDraft("");
      await reload();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Ödev teslim edilemedi.");
    } finally {
      setBusy(false);
    }
  }

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setItems(await api.guardianStudentHomework(child.id));
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Ödev listesi alınamadı.");
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [child.id]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const counts = useMemo(() => {
    const result = { pending: 0, overdue: 0, submitted: 0, graded: 0 };
    for (const item of items) result[item.status]++;
    return result;
  }, [items]);

  const ordered = useMemo(() => {
    const rank = { overdue: 0, pending: 1, submitted: 2, graded: 3 } as const;
    return [...items].sort((a, b) => rank[a.status] - rank[b.status] || a.assignment.dueDate.localeCompare(b.assignment.dueDate));
  }, [items]);

  return (
    <section className="hw-page">
      <header className="hw-head">
        <div>
          <h1>{child.fullName.split(" ")[0]} için ödevler</h1>
          <p>
            {child.className} · Ödev durumu, puan ve öğretmen geri bildirimi. Öğrenci kendi hesabından teslim eder; gerekirse onun adına siz de teslim edebilirsiniz.
          </p>
        </div>
        <div className="hw-head__actions">
          <button className="hw-button hw-button--ghost" type="button" onClick={() => void reload()} disabled={loading}>
            <RefreshCw className={loading ? "spin" : undefined} size={16} />
            Yenile
          </button>
        </div>
      </header>

      {error ? (
        <p className="hw-alert hw-alert--error" role="alert">
          {error}
        </p>
      ) : null}

      <div className="hw-stats hw-stats--four">
        <div className="hw-stat">
          <strong>{counts.pending}</strong>
          <span>Bekleyen</span>
        </div>
        <div className="hw-stat hw-stat--danger">
          <strong>{counts.overdue}</strong>
          <span>Süresi geçmiş</span>
        </div>
        <div className="hw-stat hw-stat--primary">
          <strong>{counts.submitted}</strong>
          <span>Teslim edildi</span>
        </div>
        <div className="hw-stat hw-stat--success">
          <strong>{counts.graded}</strong>
          <span>Değerlendirildi</span>
        </div>
      </div>

      {ordered.length === 0 ? (
        <p className="hw-empty">
          {loading ? (
            <>
              <Loader2 className="spin" size={16} /> Ödevler yükleniyor…
            </>
          ) : (
            "Bu öğrenci için verilmiş ödev yok."
          )}
        </p>
      ) : (
        <ul className="hw-guardian-list">
          {ordered.map((item) => (
            <li key={item.assignment.id} className={`hw-guardian-card is-${item.status}`}>
              <div className="hw-guardian-card__main">
                <span className="hw-card__kicker">
                  {item.assignment.course || "Ödev"}
                  {item.assignment.createdByName ? ` · ${item.assignment.createdByName}` : ""}
                </span>
                <strong>{item.assignment.title}</strong>
                {item.assignment.description ? <p>{item.assignment.description}</p> : null}
                <span className="hw-card__meta">
                  <CalendarClock size={14} />
                  Son teslim {formatHomeworkDate(item.assignment.dueDate)}
                  {item.status === "pending" || item.status === "overdue" ? (
                    <em className={item.status === "overdue" ? "is-overdue" : undefined}>{dueText(item.assignment.dueDate)}</em>
                  ) : null}
                </span>
                {item.submission ? (
                  <span className="hw-card__meta">
                    Teslim: {formatDateTime(item.submission.submittedAt)}
                    {item.submission.late ? <em className="is-overdue">geç teslim</em> : null}
                  </span>
                ) : null}
                {item.status === "graded" && item.submission?.feedback ? (
                  <p className="hw-guardian-card__feedback">
                    <MessageSquareText size={14} />
                    {item.submission.feedback}
                  </p>
                ) : null}
                {!item.submission && submitFor !== item.assignment.id ? (
                  <button
                    type="button"
                    className="hw-link-button"
                    onClick={() => {
                      setSubmitFor(item.assignment.id);
                      setDraft("");
                    }}
                  >
                    Çocuğum adına teslim et
                  </button>
                ) : null}
                {submitFor === item.assignment.id ? (
                  <div className="hw-guardian-card__submit">
                    <textarea
                      value={draft}
                      maxLength={10000}
                      onChange={(event) => setDraft(event.target.value)}
                      placeholder="Çalışmanın özeti veya teslim notu"
                      rows={3}
                      aria-label="Teslim notu"
                    />
                    <div>
                      <button type="button" className="hw-button hw-button--ghost" onClick={() => setSubmitFor(null)} disabled={busy}>
                        Vazgeç
                      </button>
                      <button type="button" className="hw-button hw-button--primary" onClick={() => void submitOnBehalf(item.assignment.id)} disabled={busy}>
                        {busy ? <Loader2 className="spin" size={16} /> : <Send size={16} />}
                        Teslim et
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>
              <div className="hw-guardian-card__side">
                {item.status === "graded" && item.submission?.score !== undefined ? (
                  <span className="hw-score hw-score--large">{formatScore(item.submission.score)}</span>
                ) : null}
                <span className={`hw-pill hw-pill--${item.status}`}>{guardianStatusLabel[item.status]}</span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
