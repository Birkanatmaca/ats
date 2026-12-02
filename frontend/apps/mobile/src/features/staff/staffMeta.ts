import { Briefcase, Brush, Bus, HeartPulse, ShieldCheck, Soup, Users, Wrench, type LucideIcon } from "lucide-react-native";
import type { StaffTag, StaffTask, StaffTaskRepeat } from "@/shared/api/types";
import type { AccentName } from "@/shared/theme/colors";

export type StaffTagMeta = { tag: StaffTag; label: string; icon: LucideIcon; accent: AccentName };

/** Personelin görev alanları; anahtarlar backend'deki domain/staff ile aynıdır. */
export const STAFF_TAGS: StaffTagMeta[] = [
  { tag: "cleaning", label: "Temizlik", icon: Brush, accent: "blue" },
  { tag: "cafeteria", label: "Yemekhane", icon: Soup, accent: "amber" },
  { tag: "transport", label: "Servis", icon: Bus, accent: "orange" },
  { tag: "security", label: "Güvenlik", icon: ShieldCheck, accent: "violet" },
  { tag: "office", label: "Büro", icon: Briefcase, accent: "green" },
  { tag: "maintenance", label: "Teknik / bakım", icon: Wrench, accent: "pink" },
  { tag: "health", label: "Sağlık", icon: HeartPulse, accent: "orange" },
  { tag: "other", label: "Diğer", icon: Users, accent: "blue" }
];

export function staffTagMeta(tag: string): StaffTagMeta {
  return STAFF_TAGS.find((item) => item.tag === tag) ?? STAFF_TAGS[STAFF_TAGS.length - 1];
}

/** Listede görünen unvan: serbest unvan yazıldıysa o, yoksa görev alanının adı. */
export function staffRoleLine(member: { tag: string; title: string }) {
  const meta = staffTagMeta(member.tag);
  return member.title.trim() ? `${member.title.trim()} · ${meta.label}` : meta.label;
}

export const TASK_REPEATS: { value: StaffTaskRepeat; label: string }[] = [
  { value: "", label: "Tek seferlik" },
  { value: "daily", label: "Her gün" },
  { value: "weekly", label: "Her hafta" }
];

export function taskRepeatLabel(repeat: StaffTaskRepeat) {
  return TASK_REPEATS.find((item) => item.value === repeat)?.label ?? "";
}

function todayIso(now = new Date()) {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

/** Görevin tarihi: "Bugün", "Yarın", "3 gün gecikti" ya da kısa tarih. Tarihsiz görevde boş döner. */
export function taskDueLabel(task: Pick<StaffTask, "dueDate" | "status">, now = new Date()): { text: string; overdue: boolean } {
  if (!task.dueDate) return { text: "", overdue: false };
  const due = new Date(`${task.dueDate}T00:00:00`);
  if (Number.isNaN(due.getTime())) return { text: task.dueDate, overdue: false };
  const today = new Date(`${todayIso(now)}T00:00:00`);
  const days = Math.round((due.getTime() - today.getTime()) / 86_400_000);
  if (days === 0) return { text: "Bugün", overdue: false };
  if (days === 1) return { text: "Yarın", overdue: false };
  if (days < 0 && task.status !== "done") return { text: `${-days} gün gecikti`, overdue: true };
  return { text: due.toLocaleDateString("tr-TR", { day: "numeric", month: "long" }), overdue: false };
}

/** Sıralama: önce yapılacaklar (tarihi yakın olan üstte, tarihsizler sonda), sonra tamamlananlar. */
export function sortTasks(tasks: StaffTask[]) {
  return [...tasks].sort((a, b) => {
    if (a.status !== b.status) return a.status === "todo" ? -1 : 1;
    if (a.status === "done") return (b.completedAt ?? "").localeCompare(a.completedAt ?? "");
    return (a.dueDate || "9999").localeCompare(b.dueDate || "9999") || b.createdAt.localeCompare(a.createdAt);
  });
}

export const staffKeys = {
  list: ["principal.staff"] as const,
  tasks: (assigneeId?: string) => ["principal.staffTasks", assigneeId ?? "all"] as const,
  me: ["staff.me"] as const,
  myTasks: ["staff.myTasks"] as const
};
