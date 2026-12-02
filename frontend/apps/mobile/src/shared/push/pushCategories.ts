import type { NotificationPreferences, Role } from "@/shared/api/types";

export type PushCategoryKey = keyof NotificationPreferences;

export type PushCategory = {
  /** Backend tercih anahtarı; Android bildirim kanalının kimliği de budur. */
  key: PushCategoryKey;
  label: string;
  description: string;
  /** Android'de kanalın önemi: "high" ekranda belirir ve ses çıkarır. */
  importance: "high" | "default";
};

/**
 * Bildirim türleri. Backend'deki kategori adlarıyla (domain/push) birebir aynıdır;
 * Android'de her biri kullanıcının sistem ayarlarından ayrı ayrı yönetebildiği bir kanaldır.
 */
export const PUSH_CATEGORIES: PushCategory[] = [
  {
    key: "attendance",
    label: "Yoklama ve devamsızlık",
    description: "Devamsızlık, geç kalma ve bekleyen yoklamalar",
    importance: "high"
  },
  {
    key: "announcements",
    label: "Duyurular",
    description: "Okul yönetiminin ve öğretmenlerin duyuruları",
    importance: "default"
  },
  {
    key: "schedule",
    label: "Ders programı",
    description: "Program yayınlandığında ya da değiştiğinde",
    importance: "default"
  },
  {
    key: "guidance",
    label: "Rehberlik",
    description: "Takip planı hatırlatmaları ve rehberlik kayıtları",
    importance: "default"
  },
  {
    key: "transport",
    label: "Servis",
    description: "Servisin yola çıkışı, yaklaşması ve teslim bilgisi",
    importance: "high"
  },
  {
    key: "billing",
    label: "Ödemeler",
    description: "Yaklaşan ve geciken taksitler, alınan ödemeler",
    importance: "default"
  },
  {
    key: "support",
    label: "Destek talepleri",
    description: "Talebinizin durumu değiştiğinde",
    importance: "default"
  }
];

/** Kategorisi olmayan bildirimler için Android varsayılan kanalı (app.json → defaultChannel). */
export const DEFAULT_CHANNEL_ID = "default";

const ROLE_CATEGORIES: Partial<Record<Role, PushCategoryKey[]>> = {
  student: ["attendance", "announcements", "schedule"],
  teacher: ["announcements", "schedule", "guidance", "support"],
  guidance: ["announcements", "schedule", "guidance", "support"],
  guardian: ["attendance", "announcements", "schedule", "transport", "billing", "support"],
  driver: ["announcements", "transport", "support"],
  staff: ["announcements", "support"]
};

/** Rolün gerçekten alabildiği bildirim türleri; diğer roller (müdür, yönetici) hepsini görür. */
export function pushCategoriesForRole(role: Role | undefined): PushCategory[] {
  const allowed = role ? ROLE_CATEGORIES[role] : undefined;
  if (!allowed) return PUSH_CATEGORIES;
  return PUSH_CATEGORIES.filter((item) => allowed.includes(item.key));
}

export type NotificationTopic = PushCategoryKey | "homework" | "observation" | "general";

/**
 * Uygulama içi bildirim kaydının türünü (`kind`, ör. "attendance_absence:…", "announcement:…")
 * bir konuya çevirir. Bilinmeyenler "general" olur.
 */
export function notificationTopic(kind: string): NotificationTopic {
  const value = kind.toLowerCase();
  if (value.includes("absence") || value.includes("attendance")) return "attendance";
  if (value.includes("announcement") || value.startsWith("push.test")) return "announcements";
  if (value.includes("homework")) return "homework";
  if (value.includes("observation")) return "observation";
  if (value.includes("support")) return "support";
  if (value.includes("guidance")) return "guidance";
  if (value.includes("schedule")) return "schedule";
  if (value.includes("transport") || value.includes("trip")) return "transport";
  if (value.includes("billing") || value.includes("payment")) return "billing";
  return "general";
}

const TOPIC_LABELS: Record<NotificationTopic, string> = {
  attendance: "Devamsızlık",
  announcements: "Duyuru",
  schedule: "Program",
  guidance: "Rehberlik",
  transport: "Servis",
  billing: "Ödeme",
  support: "Destek",
  homework: "Ödev",
  observation: "Gözlem",
  general: "Bildirim"
};

export function notificationTopicLabel(topic: NotificationTopic) {
  return TOPIC_LABELS[topic];
}
