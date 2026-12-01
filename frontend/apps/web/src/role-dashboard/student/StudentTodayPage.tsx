import { ArrowRight, BookOpenCheck, CalendarDays, CheckCircle2, ClipboardCheck, Clock, Megaphone, Sparkles } from "lucide-react";
import { Link } from "react-router-dom";
import { dueText, formatHomeworkDate, formatScore, homeworkStatusLabel } from "../homework/homeworkUtils";
import type { StudentData } from "./StudentConsole";
import { attendanceSummary, lessonPhases, lessonsForDay, nowHHMM, todayDayOfWeek } from "./studentUtils";

function greeting(hour: number) {
  if (hour < 12) return "Günaydın";
  if (hour < 18) return "İyi günler";
  return "İyi akşamlar";
}

export function StudentTodayPage({ data, firstName }: { data: StudentData; firstName: string }) {
  const now = new Date();
  const todayLessons = lessonsForDay(data.lessons, todayDayOfWeek(now));
  const phases = lessonPhases(todayLessons, nowHHMM(now));
  const focusIndex = phases.findIndex((phase) => phase === "now" || phase === "next");
  const focusLesson = focusIndex >= 0 ? todayLessons[focusIndex] : null;

  const todo = data.homework
    .filter((item) => item.status === "pending" || item.status === "overdue")
    .sort((a, b) => a.assignment.dueDate.localeCompare(b.assignment.dueDate));
  const overdueCount = todo.filter((item) => item.status === "overdue").length;
  const recentlyGraded = data.homework
    .filter((item) => item.status === "graded")
    .sort((a, b) => (b.submission?.gradedAt ?? "").localeCompare(a.submission?.gradedAt ?? ""))
    .slice(0, 2);
  const attendance = attendanceSummary(data.attendance);
  const average = data.academic && data.academic.assessmentCount > 0 ? Math.round(data.academic.averagePercent) : null;

  const headline =
    todo.length === 0
      ? "Bekleyen ödevin yok, harika gidiyorsun."
      : overdueCount > 0
        ? `${overdueCount} ödevin gecikti — önce onları tamamla.`
        : `Teslim etmen gereken ${todo.length} ödev var.`;

  return (
    <section className="st-page">
      <header className="st-hero">
        <div className="st-hero__text">
          <p className="st-hero__date">
            {new Intl.DateTimeFormat("tr-TR", { weekday: "long", day: "numeric", month: "long" }).format(now)}
            {data.profile ? ` · ${data.profile.className}` : ""}
          </p>
          <h1>
            {greeting(now.getHours())}, {firstName}
          </h1>
          <p className="st-hero__lead">{headline}</p>
          <div className="st-hero__actions">
            <Link className="st-button st-button--light" to="/dashboard/homework">
              <BookOpenCheck size={17} />
              Ödevlerime git
            </Link>
            <Link className="st-button st-button--ghost-light" to="/dashboard/schedule">
              Haftalık program
            </Link>
          </div>
        </div>
        <div className="st-hero__focus">
          {focusLesson ? (
            <>
              <span className="st-hero__focus-label">{phases[focusIndex] === "now" ? "Şu an derste" : "Sıradaki ders"}</span>
              <strong>{focusLesson.subjectName}</strong>
              <span>
                <Clock size={14} /> {focusLesson.startTime}–{focusLesson.endTime}
              </span>
              <span>{focusLesson.teacherName}</span>
            </>
          ) : (
            <>
              <span className="st-hero__focus-label">Bugün</span>
              <strong>{todayLessons.length > 0 ? "Dersler bitti" : "Ders yok"}</strong>
              <span>{todayLessons.length > 0 ? "Ödevlerine göz atabilirsin." : "Dinlenmek için güzel bir gün."}</span>
            </>
          )}
        </div>
      </header>

      <div className="st-stats">
        <Link className="st-stat st-stat--accent" to="/dashboard/homework">
          <BookOpenCheck size={18} />
          <strong>{todo.length}</strong>
          <span>Yapılacak ödev</span>
        </Link>
        <Link className="st-stat st-stat--primary" to="/dashboard/schedule">
          <CalendarDays size={18} />
          <strong>{todayLessons.length}</strong>
          <span>Bugünkü ders</span>
        </Link>
        <Link className="st-stat st-stat--success" to="/dashboard/attendance">
          <ClipboardCheck size={18} />
          <strong>{attendance.rate === null ? "—" : `%${attendance.rate}`}</strong>
          <span>Derse katılım</span>
        </Link>
        <Link className="st-stat st-stat--info" to="/dashboard/grades">
          <Sparkles size={18} />
          <strong>{average === null ? "—" : `%${average}`}</strong>
          <span>Not ortalaması</span>
        </Link>
      </div>

      <div className="st-grid">
        <article className="st-card">
          <header className="st-card__head">
            <h2>Bugünkü derslerim</h2>
            <Link to="/dashboard/schedule">
              Tüm hafta <ArrowRight size={14} />
            </Link>
          </header>
          {todayLessons.length === 0 ? (
            <p className="st-empty">Bugün için programda ders görünmüyor.</p>
          ) : (
            <ol className="st-timeline">
              {todayLessons.map((lesson, index) => (
                <li key={lesson.id} className={`st-timeline__item is-${phases[index]}`}>
                  <span className="st-timeline__time">
                    {lesson.startTime}
                    <small>{lesson.endTime}</small>
                  </span>
                  <span className="st-timeline__dot" aria-hidden />
                  <div>
                    <strong>{lesson.subjectName}</strong>
                    <span>
                      {lesson.teacherName}
                      {lesson.room ? ` · ${lesson.room}` : ""}
                    </span>
                  </div>
                  {phases[index] === "now" ? <em>Şimdi</em> : phases[index] === "done" ? <CheckCircle2 size={16} /> : null}
                </li>
              ))}
            </ol>
          )}
        </article>

        <article className="st-card">
          <header className="st-card__head">
            <h2>Yapılacak ödevler</h2>
            <Link to="/dashboard/homework">
              Tümü <ArrowRight size={14} />
            </Link>
          </header>
          {todo.length === 0 ? (
            <p className="st-empty">Teslim bekleyen ödevin yok.</p>
          ) : (
            <ul className="st-list">
              {todo.slice(0, 4).map((item) => (
                <li key={item.assignment.id}>
                  <Link to={`/dashboard/homework?odev=${item.assignment.id}`} className="st-list__row">
                    <div>
                      <strong>{item.assignment.title}</strong>
                      <span>
                        {item.assignment.course || "Ödev"} · {formatHomeworkDate(item.assignment.dueDate)}
                      </span>
                    </div>
                    <span className={`st-pill st-pill--${item.status}`}>{dueText(item.assignment.dueDate)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {recentlyGraded.length > 0 ? (
            <>
              <h3 className="st-card__sub">Yeni değerlendirilenler</h3>
              <ul className="st-list">
                {recentlyGraded.map((item) => (
                  <li key={item.assignment.id}>
                    <Link to={`/dashboard/homework?odev=${item.assignment.id}`} className="st-list__row">
                      <div>
                        <strong>{item.assignment.title}</strong>
                        <span>{item.submission?.feedback || homeworkStatusLabel.graded}</span>
                      </div>
                      <span className="st-score">{formatScore(item.submission?.score)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </article>

        <article className="st-card st-card--wide">
          <header className="st-card__head">
            <h2>Okuldan duyurular</h2>
            <Link to="/dashboard/announcements">
              Tümü <ArrowRight size={14} />
            </Link>
          </header>
          {data.announcements.length === 0 ? (
            <p className="st-empty">Yeni duyuru yok.</p>
          ) : (
            <ul className="st-announcements">
              {data.announcements.slice(0, 3).map((item) => (
                <li key={item.id}>
                  <span className="st-announcements__icon" aria-hidden>
                    <Megaphone size={16} />
                  </span>
                  <div>
                    <strong>{item.title}</strong>
                    <p>{item.body}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </article>
      </div>
    </section>
  );
}
