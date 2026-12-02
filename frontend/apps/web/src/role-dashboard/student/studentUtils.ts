import type { GuardianAttendanceRecord, Lesson } from "../../lib/api";

export const dayNames = ["Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi", "Pazar"];
/** Gün şeritleri için kısaltmalar; "Paz" Pazartesi ile karışmasın diye ilk üç harf kullanılmaz. */
export const dayShortNames = ["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"];

/** Program verisindeki gün numarası: 1 = Pazartesi … 7 = Pazar. */
export function todayDayOfWeek(now = new Date()) {
  return ((now.getDay() + 6) % 7) + 1;
}

export function nowHHMM(now = new Date()) {
  return `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
}

export function lessonsForDay(lessons: Lesson[], day: number) {
  return lessons.filter((lesson) => lesson.dayOfWeek === day).sort((a, b) => a.startTime.localeCompare(b.startTime));
}

export type LessonPhase = "done" | "now" | "next" | "later";

export function lessonPhases(lessons: Lesson[], time: string): LessonPhase[] {
  let nextAssigned = false;
  return lessons.map((lesson) => {
    if (lesson.endTime <= time) return "done";
    if (lesson.startTime <= time) return "now";
    if (!nextAssigned) {
      nextAssigned = true;
      return "next";
    }
    return "later";
  });
}

export function attendanceSummary(records: GuardianAttendanceRecord[]) {
  const summary = { total: records.length, present: 0, absent: 0, late: 0, excused: 0 };
  for (const record of records) {
    if (record.status === "present") summary.present++;
    else if (record.status === "absent") summary.absent++;
    else if (record.status === "late") summary.late++;
    else summary.excused++;
  }
  const attended = summary.present + summary.late;
  return { ...summary, rate: summary.total > 0 ? Math.round((attended / summary.total) * 100) : null };
}

export const attendanceStatusLabel: Record<string, string> = {
  present: "Geldi",
  absent: "Gelmedi",
  late: "Geç kaldı",
  excused: "İzinli"
};
