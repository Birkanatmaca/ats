import { AlertTriangle, CalendarClock, CheckCircle2, ChevronRight, Loader2, MessageSquareText, Send, X } from "lucide-react";
import type { FormEvent } from "react";
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import type { StudentHomeworkItem } from "../../lib/api";
import { api } from "../../lib/api";
import { dueText, formatDateTime, formatHomeworkDate, formatScore, homeworkStatusLabel } from "../homework/homeworkUtils";

type Filter = "todo" | "submitted" | "graded";

const filters: { id: Filter; label: string }[] = [
  { id: "todo", label: "Yapılacak" },
  { id: "submitted", label: "Teslim edildi" },
  { id: "graded", label: "Değerlendirildi" }
];

function filterOf(item: StudentHomeworkItem): Filter {
  if (item.status === "graded") return "graded";
  if (item.status === "submitted") return "submitted";
  return "todo";
}

const MAX_LENGTH = 10000;

export function StudentHomeworkPage({ items, onChanged }: { items: StudentHomeworkItem[]; onChanged: () => Promise<void> }) {
  const [params, setParams] = useSearchParams();
  const selectedId = params.get("odev");
  const selected = items.find((item) => item.assignment.id === selectedId) ?? null;
  const [filter, setFilter] = useState<Filter>(() => (selected ? filterOf(selected) : "todo"));
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const counts = useMemo(() => {
    const result: Record<Filter, number> = { todo: 0, submitted: 0, graded: 0 };
    for (const item of items) result[filterOf(item)]++;
    return result;
  }, [items]);

  const visible = useMemo(
    () =>
      items
        .filter((item) => filterOf(item) === filter)
        .sort((a, b) =>
          filter === "todo" ? a.assignment.dueDate.localeCompare(b.assignment.dueDate) : b.assignment.dueDate.localeCompare(a.assignment.dueDate)
        ),
    [items, filter]
  );

  useEffect(() => {
    setDraft("");
    setEditing(false);
    setError(null);
  }, [selectedId]);

  function open(id: string | null) {
    setMessage(null);
    setParams(id ? { odev: id } : {}, { replace: true });
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!selected) return;
    const content = draft.trim();
    if (!content) {
      setError("Teslim etmek için çalışmanı veya notunu yaz.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api.submitStudentHomework(selected.assignment.id, content);
      await onChanged();
      setMessage(`“${selected.assignment.title}” teslim edildi. Öğretmenin değerlendirdiğinde bildirim alacaksın.`);
      setFilter("submitted");
      setEditing(false);
      setDraft("");
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Ödev teslim edilemedi. Tekrar dene.");
    } finally {
      setBusy(false);
    }
  }

  const showForm = selected && (!selected.submission || editing);

  return (
    <section className="st-page">
      <header className="st-page-head">
        <div>
          <h1>Ödevlerim</h1>
          <p>Öğretmenlerinin verdiği ödevler, teslimlerin ve geri bildirimler.</p>
        </div>
      </header>

      {message ? (
        <div className="st-alert st-alert--success" role="status">
          <CheckCircle2 size={18} />
          {message}
        </div>
      ) : null}

      <div className="st-segments" role="tablist" aria-label="Ödev durumu">
        {filters.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={filter === item.id}
            className={filter === item.id ? "is-active" : undefined}
            onClick={() => setFilter(item.id)}
          >
            {item.label}
            <span>{counts[item.id]}</span>
          </button>
        ))}
      </div>

      <div className={`st-split${selected ? " has-detail" : ""}`}>
        <div className="st-hw-list">
          {visible.length === 0 ? (
            <p className="st-empty st-empty--card">
              {filter === "todo"
                ? "Yapılacak ödevin yok. Yeni ödev verildiğinde burada görünecek."
                : filter === "submitted"
                  ? "Değerlendirme bekleyen teslimin yok."
                  : "Henüz değerlendirilmiş ödevin yok."}
            </p>
          ) : (
            visible.map((item) => (
              <button
                key={item.assignment.id}
                type="button"
                className={`st-hw-card is-${item.status}${item.assignment.id === selectedId ? " is-selected" : ""}`}
                onClick={() => open(item.assignment.id)}
              >
                <span className="st-hw-card__course">{item.assignment.course || "Ödev"}</span>
                <strong>{item.assignment.title}</strong>
                <span className="st-hw-card__meta">
                  <CalendarClock size={14} />
                  Son teslim: {formatHomeworkDate(item.assignment.dueDate)}
                </span>
                <span className="st-hw-card__foot">
                  {item.status === "graded" ? (
                    <span className="st-score">{formatScore(item.submission?.score)}</span>
                  ) : (
                    <span className={`st-pill st-pill--${item.status}`}>
                      {item.status === "submitted" ? homeworkStatusLabel.submitted : dueText(item.assignment.dueDate)}
                    </span>
                  )}
                  <ChevronRight size={16} aria-hidden />
                </span>
              </button>
            ))
          )}
        </div>

        {selected ? (
          <aside className="st-detail" aria-label="Ödev ayrıntısı">
            <header className="st-detail__head">
              <div>
                <span className="st-hw-card__course">
                  {selected.assignment.course || "Ödev"}
                  {selected.assignment.createdByName ? ` · ${selected.assignment.createdByName}` : ""}
                </span>
                <h2>{selected.assignment.title}</h2>
              </div>
              <button type="button" className="st-icon-button" onClick={() => open(null)} aria-label="Ayrıntıyı kapat">
                <X size={18} />
              </button>
            </header>

            <div className="st-detail__meta">
              <span className={`st-pill st-pill--${selected.status}`}>{homeworkStatusLabel[selected.status]}</span>
              <span>
                <CalendarClock size={14} /> {formatHomeworkDate(selected.assignment.dueDate)} · {dueText(selected.assignment.dueDate)}
              </span>
            </div>

            {selected.assignment.description ? (
              <p className="st-detail__description">{selected.assignment.description}</p>
            ) : (
              <p className="st-detail__description st-muted">Öğretmen ek açıklama yazmamış.</p>
            )}

            {selected.status === "graded" && selected.submission ? (
              <div className="st-result">
                <div className="st-result__score">
                  <strong>{formatScore(selected.submission.score)}</strong>
                  <span>{selected.submission.score === undefined ? "Puansız değerlendirme" : "100 üzerinden"}</span>
                </div>
                <div className="st-result__feedback">
                  <span>
                    <MessageSquareText size={14} /> Öğretmenin geri bildirimi
                  </span>
                  <p>{selected.submission.feedback || "Geri bildirim yazılmamış."}</p>
                </div>
              </div>
            ) : null}

            {selected.submission && !editing ? (
              <div className="st-submission">
                <span className="st-submission__label">
                  Teslimin · {formatDateTime(selected.submission.submittedAt)}
                  {selected.submission.late ? <em>Geç teslim</em> : null}
                </span>
                <p>{selected.submission.content}</p>
                <button
                  type="button"
                  className="st-button st-button--ghost"
                  onClick={() => {
                    setDraft(selected.submission?.content ?? "");
                    setEditing(true);
                  }}
                >
                  Teslimi güncelle
                </button>
              </div>
            ) : null}

            {showForm ? (
              <form className="st-form" onSubmit={(event) => void submit(event)}>
                {editing && selected.status === "graded" ? (
                  <p className="st-alert st-alert--warning">
                    <AlertTriangle size={16} />
                    Yeniden teslim edersen mevcut puan ve geri bildirim silinir; öğretmenin tekrar değerlendirmesi gerekir.
                  </p>
                ) : null}
                <label htmlFor="st-homework-answer">{editing ? "Güncel teslimin" : "Çalışman"}</label>
                <textarea
                  id="st-homework-answer"
                  value={draft}
                  maxLength={MAX_LENGTH}
                  onChange={(event) => setDraft(event.target.value)}
                  placeholder="Cevabını, çözüm adımlarını veya çalışmanın bağlantısını buraya yaz."
                  rows={7}
                />
                <div className="st-form__foot">
                  <span className="st-muted">
                    {draft.length.toLocaleString("tr-TR")} / {MAX_LENGTH.toLocaleString("tr-TR")}
                  </span>
                  {editing ? (
                    <button type="button" className="st-button st-button--ghost" onClick={() => setEditing(false)} disabled={busy}>
                      Vazgeç
                    </button>
                  ) : null}
                  <button type="submit" className="st-button st-button--primary" disabled={busy}>
                    {busy ? <Loader2 className="spin" size={16} /> : <Send size={16} />}
                    {editing ? "Yeniden teslim et" : "Teslim et"}
                  </button>
                </div>
                {error ? (
                  <p className="st-alert st-alert--error" role="alert">
                    {error}
                  </p>
                ) : null}
              </form>
            ) : null}
          </aside>
        ) : null}
      </div>
    </section>
  );
}
