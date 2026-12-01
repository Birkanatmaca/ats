import type { HomeworkStatus, Lesson, StudentHomeworkItem } from "@/shared/api/types";
import { colors } from "@/shared/theme/colors";

export const HOMEWORK_CONTENT_LIMIT = 10000;

export type HomeworkSegment = "todo" | "submitted" | "graded";

export const homeworkSegments: Array<{ key: HomeworkSegment; label: string }> = [
  { key: "todo", label: "Yapılacak" },
  { key: "submitted", label: "Teslim edildi" },
  { key: "graded", label: "Değerlendirildi" }
];

export type HomeworkTone = { fg: string; bg: string };

/** Durum renkleri: bekliyor → info, gecikti → danger, teslim edildi → warning, değerlendirildi → success */
export function homeworkStatusTone(status: HomeworkStatus): HomeworkTone {
  switch (status) {
    case "overdue":
      return { fg: colors.danger, bg: colors.dangerSoft };
    case "submitted":
      return { fg: colors.warning, bg: colors.warningSoft };
    case "graded":
      return { fg: colors.success, bg: colors.successSoft };
    case "pending":
    default:
      return { fg: colors.info, bg: colors.infoSoft };
  }
}

/** Öğrenci/veli gözünden durum etiketi */
export function homeworkStatusLabel(status: HomeworkStatus): string {
  switch (status) {
    case "overdue":
      return "Gecikti";
    case "submitted":
      return "Teslim edildi";
    case "graded":
      return "Değerlendirildi";
    case "pending":
    default:
      return "Bekliyor";
  }
}

/** Öğretmenin sınıf listesindeki durum etiketi */
export function rosterStatusLabel(status: HomeworkStatus): string {
  switch (status) {
    case "submitted":
      return "Teslim etti";
    case "graded":
      return "Değerlendirildi";
    case "overdue":
    case "pending":
    default:
      return "Teslim etmedi";
  }
}

export function segmentOf(status: HomeworkStatus): HomeworkSegment {
  if (status === "submitted") return "submitted";
  if (status === "graded") return "graded";
  return "todo";
}

export function countBySegment(items: StudentHomeworkItem[]): Record<HomeworkSegment, number> {
  const counts: Record<HomeworkSegment, number> = { todo: 0, submitted: 0, graded: 0 };
  for (const item of items) counts[segmentOf(item.status)] += 1;
  return counts;
}

/** Yapılacaklar en yakın teslim tarihine göre, diğerleri en yeni teslime göre sıralanır. */
export function itemsForSegment(items: StudentHomeworkItem[], segment: HomeworkSegment): StudentHomeworkItem[] {
  const filtered = items.filter((item) => segmentOf(item.status) === segment);
  if (segment === "todo") {
    return filtered.sort((a, b) => a.assignment.dueDate.localeCompare(b.assignment.dueDate));
  }
  return filtered.sort((a, b) =>
    (b.submission?.submittedAt ?? b.assignment.dueDate).localeCompare(a.submission?.submittedAt ?? a.assignment.dueDate)
  );
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

export function toIsoDate(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function addDays(date: Date, days: number): Date {
  const next = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  next.setDate(next.getDate() + days);
  return next;
}

/** "YYYY-MM-DD" (veya ISO zaman damgası) → yerel gün başlangıcı. Geçersizse null. */
export function parseIsoDate(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
  return date;
}

/** Teslim tarihine kalan gün sayısı; negatifse gecikmiş. */
export function daysUntil(dueDate: string, now = new Date()): number | null {
  const due = parseIsoDate(dueDate);
  if (!due) return null;
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((due.getTime() - today.getTime()) / 86_400_000);
}

const MONTHS = ["Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara"];

export function formatDueDate(dueDate: string): string {
  const due = parseIsoDate(dueDate);
  if (!due) return dueDate;
  return `${due.getDate()} ${MONTHS[due.getMonth()]}`;
}

/** "Bugün", "Yarın", "3 gün kaldı", "2 gün gecikti" */
export function dueRelativeLabel(dueDate: string, now = new Date()): string {
  const days = daysUntil(dueDate, now);
  if (days === null) return "";
  if (days === 0) return "Bugün";
  if (days === 1) return "Yarın";
  if (days > 1) return `${days} gün kaldı`;
  return `${Math.abs(days)} gün gecikti`;
}

export function formatDateTime(value?: string): string {
  if (!value) return "";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return value;
  return `${date.getDate()} ${MONTHS[date.getMonth()]} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** "GG.AA.YYYY" (ayraç . / - olabilir) → "YYYY-MM-DD". Geçersizse null. */
export function parseTurkishDateInput(input: string): string | null {
  const match = /^\s*(\d{1,2})[./-](\d{1,2})[./-](\d{4})\s*$/.exec(input);
  if (!match) return null;
  const iso = `${match[3]}-${pad(Number(match[2]))}-${pad(Number(match[1]))}`;
  return parseIsoDate(iso) ? iso : null;
}

export function isoToTurkishDateInput(iso: string): string {
  const date = parseIsoDate(iso);
  if (!date) return "";
  return `${pad(date.getDate())}.${pad(date.getMonth() + 1)}.${date.getFullYear()}`;
}

export type ScoreParse = { ok: true; value: number | null } | { ok: false; message: string };

/** Boş → puan yok (null). 0–100 arası sayı kabul edilir; virgül ondalık ayırıcı olabilir. */
export function parseScoreInput(input: string): ScoreParse {
  const trimmed = input.trim().replace(",", ".");
  if (!trimmed) return { ok: true, value: null };
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(trimmed)) return { ok: false, message: "Puan 0 ile 100 arasında bir sayı olmalı." };
  const value = Number(trimmed);
  if (value < 0 || value > 100) return { ok: false, message: "Puan 0 ile 100 arasında olmalı." };
  return { ok: true, value };
}

export function formatScore(score?: number | null): string {
  if (score === undefined || score === null) return "—";
  return Number.isInteger(score) ? String(score) : score.toFixed(1);
}

export type TeacherClassOption = { classId: string; className: string; courses: string[] };

/** Öğretmenin ders programından okuttuğu sınıfları ve o sınıftaki derslerini türetir. */
export function teacherClassOptions(lessons: Lesson[]): TeacherClassOption[] {
  const map = new Map<string, TeacherClassOption>();
  for (const lesson of lessons) {
    if (!lesson.classId) continue;
    const entry = map.get(lesson.classId) ?? { classId: lesson.classId, className: lesson.className || lesson.classId, courses: [] };
    if (lesson.subjectName && !entry.courses.includes(lesson.subjectName)) entry.courses.push(lesson.subjectName);
    map.set(lesson.classId, entry);
  }
  return [...map.values()].sort((a, b) => a.className.localeCompare(b.className, "tr"));
}

export type LessonMoment = "past" | "current" | "upcoming";

function minutesOf(time: string): number {
  const [h, m] = time.split(":");
  return Number(h) * 60 + Number(m);
}

export function lessonMoment(lesson: Pick<Lesson, "startTime" | "endTime">, now = new Date()): LessonMoment {
  const current = now.getHours() * 60 + now.getMinutes();
  if (current >= minutesOf(lesson.endTime)) return "past";
  if (current >= minutesOf(lesson.startTime)) return "current";
  return "upcoming";
}

/** Bugünün (saat sırasına dizilmiş) derslerinden vurgulanacak olan: süren ders, yoksa sıradaki. */
export function focusLessonId(todayLessons: Lesson[], now = new Date()): string | null {
  const current = todayLessons.find((lesson) => lessonMoment(lesson, now) === "current");
  if (current) return current.id;
  return todayLessons.find((lesson) => lessonMoment(lesson, now) === "upcoming")?.id ?? null;
}
