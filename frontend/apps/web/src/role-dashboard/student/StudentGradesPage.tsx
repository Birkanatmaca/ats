import { TrendingDown, TrendingUp } from "lucide-react";
import type { StudentAcademicSummary, StudentHomeworkItem } from "../../lib/api";
import { formatHomeworkDate, formatScore } from "../homework/homeworkUtils";

export function StudentGradesPage({ academic, homework }: { academic: StudentAcademicSummary | null; homework: StudentHomeworkItem[] }) {
  const subjects = academic?.subjectSummaries ?? [];
  const results = academic?.recentResults ?? [];
  const graded = homework.filter((item) => item.status === "graded" && item.submission?.score !== undefined);
  const homeworkAverage =
    graded.length > 0 ? Math.round(graded.reduce((sum, item) => sum + (item.submission?.score ?? 0), 0) / graded.length) : null;
  const hasExams = (academic?.assessmentCount ?? 0) > 0;

  return (
    <section className="st-page">
      <header className="st-page-head">
        <div>
          <h1>Notlarım</h1>
          <p>Sınav sonuçların, ders bazında ortalamaların ve ödev puanların.</p>
        </div>
      </header>

      <div className="st-stats st-stats--three">
        <div className="st-stat st-stat--primary">
          <strong>{hasExams ? `%${Math.round(academic!.averagePercent)}` : "—"}</strong>
          <span>Sınav ortalaması</span>
        </div>
        <div className="st-stat st-stat--accent">
          <strong>{homeworkAverage === null ? "—" : homeworkAverage}</strong>
          <span>Ödev ortalaması</span>
        </div>
        <div className="st-stat st-stat--info">
          <strong>{academic?.assessmentCount ?? 0}</strong>
          <span>Değerlendirilen sınav</span>
        </div>
      </div>

      <div className="st-grid">
        <article className="st-card">
          <header className="st-card__head">
            <h2>Derslere göre durum</h2>
          </header>
          {subjects.length === 0 ? (
            <p className="st-empty">Henüz girilmiş sınav sonucu yok.</p>
          ) : (
            <ul className="st-subjects">
              {subjects.map((subject) => {
                const percent = Math.max(0, Math.min(100, Math.round(subject.averagePercent)));
                return (
                  <li key={subject.subjectId}>
                    <div className="st-subjects__head">
                      <strong>{subject.subjectName}</strong>
                      <span>
                        {subject.trend === "up" ? <TrendingUp size={14} /> : subject.trend === "down" ? <TrendingDown size={14} /> : null}%{percent}
                      </span>
                    </div>
                    <div className="st-bar" role="img" aria-label={`${subject.subjectName} ortalaması yüzde ${percent}`}>
                      <span style={{ width: `${percent}%` }} className={subject.needsSupport ? "is-low" : undefined} />
                    </div>
                    <small>
                      Son sınav: {formatScore(subject.latestScore)} / {formatScore(subject.latestMaxScore)} · {subject.assessmentCount} sınav
                    </small>
                  </li>
                );
              })}
            </ul>
          )}
        </article>

        <article className="st-card">
          <header className="st-card__head">
            <h2>Son sınav sonuçları</h2>
          </header>
          {results.length === 0 ? (
            <p className="st-empty">Sonuç girildiğinde burada göreceksin.</p>
          ) : (
            <ul className="st-list">
              {results.map((result) => (
                <li key={result.assessmentId} className="st-list__row">
                  <div>
                    <strong>{result.assessmentName}</strong>
                    <span>
                      {result.subjectName} · {formatHomeworkDate(result.assessmentDate)}
                      {result.note ? ` · ${result.note}` : ""}
                    </span>
                  </div>
                  <span className="st-score">
                    {formatScore(result.score)}
                    <small>/{formatScore(result.maxScore)}</small>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </article>

        <article className="st-card st-card--wide">
          <header className="st-card__head">
            <h2>Ödev puanlarım</h2>
          </header>
          {graded.length === 0 ? (
            <p className="st-empty">Puanlanmış ödevin henüz yok.</p>
          ) : (
            <ul className="st-list">
              {graded.map((item) => (
                <li key={item.assignment.id} className="st-list__row">
                  <div>
                    <strong>{item.assignment.title}</strong>
                    <span>
                      {item.assignment.course || "Ödev"}
                      {item.submission?.feedback ? ` · ${item.submission.feedback}` : ""}
                    </span>
                  </div>
                  <span className="st-score">{formatScore(item.submission?.score)}</span>
                </li>
              ))}
            </ul>
          )}
        </article>
      </div>
    </section>
  );
}
