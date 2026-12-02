import { useState } from "react";
import type { Lesson } from "../../lib/api";
import { dayNames, dayShortNames, lessonsForDay, todayDayOfWeek } from "./studentUtils";

export function StudentSchedulePage({ lessons }: { lessons: Lesson[] }) {
  const today = todayDayOfWeek();
  const lastDay = Math.max(5, ...lessons.map((lesson) => lesson.dayOfWeek));
  const days = Array.from({ length: lastDay }, (_, index) => index + 1);
  const [activeDay, setActiveDay] = useState(days.includes(today) ? today : 1);

  return (
    <section className="st-page">
      <header className="st-page-head">
        <div>
          <h1>Ders programım</h1>
          <p>Haftalık dersler, saatler ve öğretmenler.</p>
        </div>
      </header>

      {lessons.length === 0 ? (
        <p className="st-empty st-empty--card">Sınıfın için yayınlanmış bir ders programı henüz yok.</p>
      ) : (
        <>
          <div className="st-day-tabs" role="tablist" aria-label="Gün seçimi">
            {days.map((day) => (
              <button
                key={day}
                type="button"
                role="tab"
                aria-selected={activeDay === day}
                className={`${activeDay === day ? "is-active" : ""}${day === today ? " is-today" : ""}`}
                onClick={() => setActiveDay(day)}
              >
                {dayShortNames[day - 1]}
              </button>
            ))}
          </div>

          <div className="st-week">
            {days.map((day) => {
              const dayLessons = lessonsForDay(lessons, day);
              return (
                <article
                  key={day}
                  className={`st-week__day${day === today ? " is-today" : ""}${day === activeDay ? " is-active" : ""}`}
                >
                  <header>
                    <strong>{dayNames[day - 1]}</strong>
                    {day === today ? <span>Bugün</span> : <small>{dayLessons.length} ders</small>}
                  </header>
                  {dayLessons.length === 0 ? (
                    <p className="st-empty">Ders yok</p>
                  ) : (
                    <ul>
                      {dayLessons.map((lesson) => (
                        <li key={lesson.id}>
                          <span className="st-week__time">
                            {lesson.startTime}–{lesson.endTime}
                          </span>
                          <strong>{lesson.subjectName}</strong>
                          <span>
                            {lesson.teacherName}
                            {lesson.room ? ` · ${lesson.room}` : ""}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </article>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}
