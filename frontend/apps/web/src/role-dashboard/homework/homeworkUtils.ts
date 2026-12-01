import type { HomeworkStatus } from "../../lib/api";

export const homeworkStatusLabel: Record<HomeworkStatus, string> = {
  pending: "Yapılacak",
  overdue: "Gecikti",
  submitted: "Teslim edildi",
  graded: "Değerlendirildi"
};

/** Yerel takvim gününü YYYY-MM-DD olarak döndürür (UTC kayması olmadan). */
export function localISODate(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function formatHomeworkDate(value: string) {
  return new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long", weekday: "short" }).format(new Date(`${value.slice(0, 10)}T00:00:00`));
}

export function formatDateTime(value: string) {
  return new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(value));
}

export function daysUntil(dueDate: string) {
  const today = new Date(`${localISODate()}T00:00:00`).getTime();
  const due = new Date(`${dueDate.slice(0, 10)}T00:00:00`).getTime();
  return Math.round((due - today) / 86_400_000);
}

/** "Bugün", "Yarın", "3 gün kaldı", "2 gün gecikti" gibi kısa süre metni. */
export function dueText(dueDate: string) {
  const days = daysUntil(dueDate);
  if (days === 0) return "Bugün son gün";
  if (days === 1) return "Yarın son gün";
  if (days > 1) return `${days} gün kaldı`;
  return `${Math.abs(days)} gün gecikti`;
}

export function formatScore(score?: number | null) {
  if (score === undefined || score === null) return "—";
  return Number.isInteger(score) ? String(score) : score.toFixed(1);
}
