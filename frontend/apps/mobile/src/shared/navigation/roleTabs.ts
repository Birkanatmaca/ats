import { isModuleSuspended } from "@/shared/modules/suspendedModules";
import type { MobileRoleShell } from "@/shared/auth/roleRoutes";

export type TabbedRoleShell = Exclude<MobileRoleShell, "driver" | "super_admin_blocked">;

export type TabConfig = {
  name: string;
  title: string;
  icon: keyof typeof TAB_ICONS;
};

export type MoreMenuItem = {
  key: string;
  label: string;
  route: string;
  section: "operations" | "learning" | "school" | "communication" | "account";
  description?: string;
};

/** Expo Router tab `name` must match file name without extension. */
export const TAB_ICONS = {
  home: "home",
  users: "users",
  school: "school",
  "clipboard-check": "clipboard-check",
  "ellipsis-horizontal": "ellipsis-horizontal",
  calendar: "calendar",
  "book-open": "book-open",
  "alert-triangle": "alert-triangle",
  "file-text": "file-text",
  "user-round": "user-round",
  homework: "homework",
  megaphone: "megaphone",
  bell: "bell"
} as const;

/** Görünür tab bar: sol 2 + ortada ogta.ai + sağ 2 */
export const roleTabConfigs: Record<TabbedRoleShell, TabConfig[]> = {
  principal: [
    { name: "index", title: "Genel", icon: "home" },
    { name: "students", title: "Öğrenciler", icon: "users" },
    { name: "classes", title: "Sınıflar", icon: "school" },
    { name: "more", title: "Daha Fazla", icon: "ellipsis-horizontal" }
  ],
  teacher: [
    { name: "index", title: "Genel", icon: "home" },
    { name: "lessons", title: "Dersler", icon: "calendar" },
    { name: "observations", title: "Gözlemler", icon: "book-open" },
    { name: "more", title: "Daha Fazla", icon: "ellipsis-horizontal" }
  ],
  guardian: [
    { name: "index", title: "Genel", icon: "home" },
    { name: "child", title: "Öğrencim", icon: "user-round" },
    { name: "schedule", title: "Program", icon: "calendar" },
    { name: "more", title: "Daha Fazla", icon: "ellipsis-horizontal" }
  ],
  student: [
    { name: "index", title: "Bugün", icon: "home" },
    { name: "homework", title: "Ödevler", icon: "homework" },
    { name: "schedule", title: "Program", icon: "calendar" },
    { name: "more", title: "Daha Fazla", icon: "ellipsis-horizontal" }
  ],
  staff: [
    { name: "index", title: "Görevler", icon: "clipboard-check" },
    { name: "announcements", title: "Duyurular", icon: "megaphone" },
    { name: "notifications", title: "Bildirimler", icon: "bell" },
    { name: "more", title: "Daha Fazla", icon: "ellipsis-horizontal" }
  ],
  guidance: [
    { name: "index", title: "Genel", icon: "home" },
    { name: "students", title: "Öğrenciler", icon: "users" },
    { name: "risks", title: "Riskler", icon: "alert-triangle" },
    { name: "more", title: "Daha Fazla", icon: "ellipsis-horizontal" }
  ]
};

/** Tab bar'dan gizlenen ekranlar — Daha Fazla menüsünden erişilir */
export const roleHiddenTabScreens: Record<
  TabbedRoleShell,
  { name: string; title: string }[]
> = {
  principal: [],
  staff: [],
  teacher: [
    { name: "attendance", title: "Yoklama" },
    { name: "homework", title: "Ödevler" },
    { name: "life", title: "Etüt & kulüp" },
    { name: "grades", title: "Not girişi" }
  ],
  guardian: [
    { name: "attendance", title: "Devamsızlık" },
    { name: "service", title: "Servis" },
    { name: "billing", title: "Tahsilat" },
    { name: "academic", title: "Akademik" },
    { name: "homework", title: "Ödevler" }
  ],
  student: [
    { name: "attendance", title: "Devamsızlık" },
    { name: "academic", title: "Notlarım" }
  ],
  guidance: [{ name: "notes", title: "Notlar" }, { name: "observations", title: "Gözlemler" }, { name: "plans", title: "Takip planları" }]
};

const commonMore: Omit<MoreMenuItem, "route">[] = [
  { key: "announcements", label: "Duyurular", section: "communication", description: "Okul duyurularını görüntüle" },
  { key: "notifications", label: "Bildirimler", section: "communication", description: "Son bildirimleriniz" },
  { key: "support", label: "Destek", section: "communication", description: "Yardım ve talep oluştur" },
  { key: "profile", label: "Profil", section: "account", description: "Hesap ve tema ayarları" }
];

/** ogta.ai asistanına erişimi olan kabuklar. Personelde de yoktur (backend kapatır). Öğrenci için backend /api/v1/ai/* ve /support/* uçlarını kapatır. */
export function shellHasAssistant(shell: TabbedRoleShell): boolean {
  return shell !== "student" && shell !== "staff";
}

export function isTabbedRoleShell(shell: MobileRoleShell | null | undefined): shell is TabbedRoleShell {
  return (
    shell === "principal" || shell === "teacher" || shell === "guardian" || shell === "student" || shell === "guidance" || shell === "staff"
  );
}

/** Askıdaki modüllere ait menü satırlarını ayıklar. */
function withoutSuspended(items: MoreMenuItem[]): MoreMenuItem[] {
  return items.filter((item) => {
    if (item.key === "service" || item.key === "services" || item.key === "live-trips") return !isModuleSuspended("transport");
    if (item.key === "guidance-cases") return !isModuleSuspended("guidance");
    return true;
  });
}

export function getMoreMenuItems(shell: TabbedRoleShell): MoreMenuItem[] {
  return withoutSuspended(buildMoreMenuItems(shell));
}

function buildMoreMenuItems(shell: TabbedRoleShell): MoreMenuItem[] {
  const base = `/(app)/${shell}`;
  const items: MoreMenuItem[] = commonMore
    .filter((item) => shell !== "student" || item.key !== "support")
    // Personelde duyurular ve bildirimler alt çubukta sekmedir; menüde yinelenmez.
    .filter((item) => shell !== "staff" || (item.key !== "announcements" && item.key !== "notifications"))
    .map((item) => ({ ...item, route: `${base}/${item.key}` }));

  if (shell === "student") {
    return [
      {
        key: "attendance",
        label: "Devamsızlık",
        route: `${base}/attendance`,
        section: "learning",
        description: "Yoklama kayıtların ve devam özetin"
      },
      {
        key: "academic",
        label: "Notlarım",
        route: `${base}/academic`,
        section: "learning",
        description: "Sınav sonuçların ve ders ortalamaların"
      },
      ...items.map((item) =>
        item.key === "profile" ? { ...item, description: "Hesap bilgilerin ve bildirim ayarların" } : item
      )
    ];
  }

  // Etüt & kulüp ve Not girişi menüde kendi satırlarıyla zaten yer alır.
  const hiddenItems = roleHiddenTabScreens[shell].filter((tab) => tab.name !== "life" && tab.name !== "grades").map((tab) => ({
    key: tab.name,
    label: tab.title,
    route: `${base}/${tab.name}`,
    section: "operations" as const,
    description:
      tab.name === "attendance"
        ? shell === "guardian"
          ? "Çocuğunuzun devamsızlık özeti"
          : "Günlük yoklama takibi"
        : tab.name === "service"
          ? "Servis ataması ve canlı durum"
          : tab.name === "billing"
            ? "Ödeme planı ve gecikmiş taksitler"
            : tab.name === "academic"
              ? "Akademik rapor ve destek sinyalleri"
              : tab.name === "homework"
                ? "Ödev durumu, puan ve öğretmen geri bildirimi"
              : tab.name === "observations"
                ? "Öğretmen gözlem kayıtları"
                : tab.name === "plans"
                  ? "Destek ve takip planları"
                  : "Rehberlik notları ve kayıtlar"
  }));

  if (shell === "principal") {
    return [
      {
        key: "life",
        label: "Okul yaşamı",
        route: `${base}/life`,
        section: "operations" as const,
        description: "Yemek, etüt ve kulüp yönetimi"
      },
      {
        key: "services",
        label: "Servis",
        route: `${base}/services`,
        section: "operations" as const,
        description: "Servis rota, araç ve öğrenci atamaları"
      },
      {
        key: "attendance",
        label: "Yoklama",
        route: `${base}/attendance`,
        section: "operations" as const,
        description: "Günlük yoklama takibi"
      },
      {
        key: "billing",
        label: "Tahsilat",
        route: `${base}/billing`,
        section: "operations" as const,
        description: "Taksitler, gecikenler ve ödeme alma"
      },
      {
        key: "live-trips",
        label: "Canlı servis",
        route: `${base}/live-trips`,
        section: "operations" as const,
        description: "Yoldaki servislerin anlık konumu"
      },
      {
        key: "risks",
        label: "Riskler",
        route: `${base}/risks`,
        section: "operations" as const,
        description: "Öğrenci risk sinyalleri ve gözlemler"
      },
      {
        key: "guidance-cases",
        label: "Rehberlik vakaları",
        route: `${base}/guidance-cases`,
        section: "operations" as const,
        description: "Rehberlik servisinin vaka dosyaları"
      },
      {
        key: "teachers",
        label: "Öğretmenler",
        route: `${base}/teachers`,
        section: "school",
        description: "Öğretmen kadrosu ve sayfa yetkileri"
      },
      {
        key: "staff",
        label: "Personel",
        route: `${base}/staff`,
        section: "school",
        description: "Personel hesapları, görevler ve yetkiler"
      },
      {
        key: "guardians",
        label: "Veliler",
        route: `${base}/guardians`,
        section: "school",
        description: "Veli hesapları ve bağlı öğrenciler"
      },
      {
        key: "academic",
        label: "Akademik",
        route: `${base}/academic`,
        section: "school",
        description: "Sınavlar, değerlendirmeler ve öğrenci notları"
      },
      {
        key: "schedule",
        label: "Program",
        route: `${base}/schedule`,
        section: "school",
        description: "Ders programı ve planlama"
      },
      {
        key: "student-imports",
        label: "Öğrenci import",
        route: `${base}/student-imports`,
        section: "school",
        description: "Toplu öğrenci aktarım geçmişi"
      },
      ...items
    ];
  }

  if (shell === "teacher") {
    return [
      ...hiddenItems,
      {
        key: "grades",
        label: "Not girişi",
        route: `${base}/grades`,
        section: "operations" as const,
        description: "Sınav, performans ödevi ve davranış notları"
      },
      {
        key: "life",
        label: "Etüt & kulüp",
        route: `${base}/life`,
        section: "operations" as const,
        description: "Etüt katılımı ve danışman kulüpleri"
      },
      ...items
    ];
  }

  return [...hiddenItems, ...items];
}

export const moreSectionLabels: Record<MoreMenuItem["section"], string> = {
  operations: "Operasyon",
  learning: "Okul hayatım",
  school: "Kurum yönetimi",
  communication: "Bildirim & destek",
  account: "Hesap"
};

export const moreSectionOrder: MoreMenuItem["section"][] = ["operations", "learning", "school", "communication", "account"];

/** Alt çubuğun ortasındaki merkez düğmeden yay şeklinde açılan kısayollar. */
export type HubItem = {
  key: string;
  label: string;
  /** "assistant": ogta.ai'yi açar; "tab": gizli sekmeye geçer; "route": ayrı ekran açar. */
  kind: "assistant" | "tab" | "route";
  route?: string;
};

const ASSISTANT_HUB_ITEM: HubItem = { key: "assistant", label: "ogta.ai", kind: "assistant" };

/** Kısayollar soldan sağa bu sırayla dizilir; ogta.ai ortada durur. */
export function getHubItems(shell: TabbedRoleShell): HubItem[] {
  const base = `/(app)/${shell}`;
  const tab = (key: string, label: string): HubItem => ({ key, label, kind: "tab" });
  const route = (key: string, label: string): HubItem => ({ key, label, kind: "route", route: `${base}/${key}` });

  switch (shell) {
    case "teacher":
      return [tab("attendance", "Yoklama"), tab("homework", "Ödevler"), ASSISTANT_HUB_ITEM, tab("life", "Etüt & kulüp"), tab("grades", "Not girişi")];
    case "guardian":
      return [tab("attendance", "Devamsızlık"), tab("homework", "Ödevler"), ASSISTANT_HUB_ITEM, tab("academic", "Akademik"), tab("billing", "Tahsilat")];
    case "principal":
      return [route("attendance", "Yoklama"), route("teachers", "Öğretmenler"), ASSISTANT_HUB_ITEM, route("schedule", "Program"), route("announcements", "Duyurular")];
    case "staff":
      return [];
    case "student":
      return [tab("attendance", "Devamsızlık"), tab("academic", "Notlarım"), route("announcements", "Duyurular")];
    case "guidance":
      return [tab("notes", "Notlar"), tab("observations", "Gözlemler"), ASSISTANT_HUB_ITEM, tab("plans", "Planlar")];
  }
}
