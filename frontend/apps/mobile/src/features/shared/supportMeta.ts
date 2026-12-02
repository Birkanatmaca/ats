import { Bug, Flag, LifeBuoy, Lightbulb, type LucideIcon } from "lucide-react-native";
import type { AccentName } from "@/shared/theme/colors";

export type SupportTypeMeta = {
  /** Backend'deki talep türü. */
  value: string;
  label: string;
  /** Kısa eylem adı; hızlı başlangıç kutularında görünür. */
  action: string;
  hint: string;
  subjectPlaceholder: string;
  messagePlaceholder: string;
  icon: LucideIcon;
  accent: AccentName;
};

export const SUPPORT_TYPES: SupportTypeMeta[] = [
  {
    value: "support",
    label: "Destek talebi",
    action: "Yardım iste",
    hint: "Bir işlemi yapamıyorsanız",
    subjectPlaceholder: "Ör. Yoklamayı kaydedemiyorum",
    messagePlaceholder: "Ne yapmaya çalıştınız, nerede takıldınız?",
    icon: LifeBuoy,
    accent: "blue"
  },
  {
    value: "report",
    label: "Rapor / hata",
    action: "Hata bildir",
    hint: "Bir şey yanlış çalışıyorsa",
    subjectPlaceholder: "Ör. Bildirimler açılmıyor",
    messagePlaceholder: "Hangi ekranda, ne oldu? Mümkünse adım adım yazın.",
    icon: Bug,
    accent: "orange"
  },
  {
    value: "suggestion",
    label: "Öneri",
    action: "Öneride bulun",
    hint: "Uygulamayı geliştirecek fikirler",
    subjectPlaceholder: "Ör. Ders programında haftalık görünüm",
    messagePlaceholder: "Öneriniz nedir, size nasıl yardımcı olur?",
    icon: Lightbulb,
    accent: "amber"
  },
  {
    value: "complaint",
    label: "Şikayet",
    action: "Şikayet ilet",
    hint: "Memnun kalmadığınız bir konu",
    subjectPlaceholder: "Ör. Geç gelen servis bildirimi",
    messagePlaceholder: "Yaşadığınız durumu ayrıntısıyla anlatın.",
    icon: Flag,
    accent: "pink"
  }
];

export function supportTypeMeta(value: string): SupportTypeMeta {
  return SUPPORT_TYPES.find((item) => item.value === value) ?? SUPPORT_TYPES[0];
}

/** Talebin durum adımları; "closed" son adımla aynı yerde durur. */
export const SUPPORT_STEPS = [
  { status: "open", label: "Alındı" },
  { status: "in_review", label: "İnceleniyor" },
  { status: "resolved", label: "Çözüldü" }
] as const;

export function supportStepIndex(status: string) {
  if (status === "in_review") return 1;
  if (status === "resolved" || status === "closed") return 2;
  return 0;
}
