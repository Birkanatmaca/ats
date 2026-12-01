import type { GuardianAttendanceRecord } from "../../lib/api";
import { formatHomeworkDate } from "../homework/homeworkUtils";
import { attendanceStatusLabel, attendanceSummary } from "./studentUtils";

export function StudentAttendancePage({ records }: { records: GuardianAttendanceRecord[] }) {
  const summary = attendanceSummary(records);

  return (
    <section className="st-page">
      <header className="st-page-head">
        <div>
          <h1>Devamsızlık</h1>
          <p>Öğretmenlerinin aldığı yoklamalara göre derse katılım durumun.</p>
        </div>
      </header>

      <div className="st-stats">
        <div className="st-stat st-stat--success">
          <strong>{summary.rate === null ? "—" : `%${summary.rate}`}</strong>
          <span>Derse katılım</span>
        </div>
        <div className="st-stat st-stat--danger">
          <strong>{summary.absent}</strong>
          <span>Gelmedi</span>
        </div>
        <div className="st-stat st-stat--accent">
          <strong>{summary.late}</strong>
          <span>Geç kaldı</span>
        </div>
        <div className="st-stat st-stat--info">
          <strong>{summary.excused}</strong>
          <span>İzinli</span>
        </div>
      </div>

      <article className="st-card">
        <header className="st-card__head">
          <h2>Yoklama kayıtları</h2>
          <span className="st-muted">{summary.total} kayıt</span>
        </header>
        {records.length === 0 ? (
          <p className="st-empty">Henüz tamamlanmış bir yoklama kaydın yok.</p>
        ) : (
          <ul className="st-list">
            {records.map((record) => (
              <li key={record.id} className="st-list__row">
                <div>
                  <strong>{record.lesson}</strong>
                  <span>
                    {formatHomeworkDate(record.date)}
                    {record.startTime ? ` · ${record.startTime}–${record.endTime ?? ""}` : ""}
                    {record.note ? ` · ${record.note}` : ""}
                  </span>
                </div>
                <span className={`st-pill st-pill--att-${record.status}`}>{attendanceStatusLabel[record.status] ?? record.status}</span>
              </li>
            ))}
          </ul>
        )}
      </article>
    </section>
  );
}
