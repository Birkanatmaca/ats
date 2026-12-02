import { ArrowRight } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import type { Lesson } from "../../lib/api";
import { dayNames, dayShortNames, lessonPhases, lessonsForDay, nowHHMM, todayDayOfWeek } from "./studentUtils";

/** Bu kadar ya da daha uzun boşluk öğle arası sayılır; kısa teneffüsler yer kaplamasın diye gösterilmez. */
const LUNCH_MINUTES = 30;

function minutesOf(time: string) {
  const [h, m] = time.split(":");
  return Number(h) * 60 + Number(m);
}

/** Dersin rengi adından türetilir; aynı ders her gün aynı renkte görünür. */
function subjectHue(name: string) {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) hash = (hash * 31 + name.charCodeAt(i)) % 360;
  return hash;
}

/**
 * Ana sayfadaki ders programı: açılışta bugünün dersleri görünür, üstteki gün şeridiyle
 * haftanın diğer günlerine bakılır. Her ders tek satırdır; 9 derslik gün de kaydırmadan sığar.
 * Mobil uygulamadaki kartla aynı düzen.
 */
export function StudentDaySchedule({ lessons }: { lessons: Lesson[] }) {
  const now = new Date();
  const today = todayDayOfWeek(now);
  const lastDay = Math.max(5, today, ...lessons.map((lesson) => lesson.dayOfWeek));
  const days = Array.from({ length: lastDay }, (_, index) => index + 1);
  const [day, setDay] = useState(today);

  const dayLessons = lessonsForDay(lessons, day);
  const isToday = day === today;
  const time = nowHHMM(now);
  const phases = isToday ? lessonPhases(dayLessons, time) : dayLessons.map(() => "later" as const);
  const summary =
    dayLessons.length === 0
      ? "Ders yok"
      : `${dayLessons.length} ders · ${dayLessons[0].startTime} – ${dayLessons[dayLessons.length - 1].endTime}`;

  return (
    <article className="st-card st-day">
      <header className="st-card__head">
        <div>
          <h2>Ders programı</h2>
          <p className="st-day__summary">
            {isToday ? "Bugün" : dayNames[day - 1]} · {summary}
          </p>
        </div>
        <Link to="/dashboard/schedule">
          Tüm hafta <ArrowRight size={14} />
        </Link>
      </header>

      <div className="st-day__strip" role="tablist" aria-label="Gün seçimi">
        {days.map((item) => (
          <button
            key={item}
            type="button"
            role="tab"
            aria-selected={item === day}
            aria-label={`${dayNames[item - 1]}${item === today ? ", bugün" : ""}`}
            className={`${item === day ? "is-active" : ""}${item === today ? " is-today" : ""}`}
            onClick={() => setDay(item)}
          >
            {dayShortNames[item - 1]}
          </button>
        ))}
      </div>

      {dayLessons.length === 0 ? (
        <p className="st-empty">
          {lessons.length === 0
            ? "Ders programın henüz yayınlanmadı."
            : `${isToday ? "Bugün" : `${dayNames[day - 1]} günü`} dersin yok.`}
        </p>
      ) : (
        <ol className="st-day__list">
          {dayLessons.map((lesson, index) => {
            const phase = phases[index];
            const previous = dayLessons[index - 1];
            const gap = previous ? minutesOf(lesson.startTime) - minutesOf(previous.endTime) : 0;
            const badge =
              phase === "now"
                ? `${minutesOf(lesson.endTime) - minutesOf(time)} dk kaldı`
                : isToday && phase === "next"
                  ? minutesOf(lesson.startTime) - minutesOf(time) <= 60
                    ? `${minutesOf(lesson.startTime) - minutesOf(time)} dk sonra`
                    : "Sıradaki"
                  : null;
            return (
              <li key={lesson.id} className={isToday ? `is-${phase}` : undefined}>
                {gap >= LUNCH_MINUTES ? <span className="st-day__lunch">Öğle arası · {gap} dk</span> : null}
                <div className="st-day__row">
                  <span className="st-day__no">{index + 1}</span>
                  <span className="st-day__time">
                    {lesson.startTime}
                    <small>{lesson.endTime}</small>
                  </span>
                  <span className="st-day__stripe" style={{ background: `hsl(${subjectHue(lesson.subjectName)} 62% 52%)` }} aria-hidden />
                  <span className="st-day__copy">
                    <strong>{lesson.subjectName}</strong>
                    <small>
                      {lesson.teacherName}
                      {lesson.room ? ` · ${lesson.room}` : ""}
                    </small>
                  </span>
                  {badge ? <em>{badge}</em> : null}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </article>
  );
}
