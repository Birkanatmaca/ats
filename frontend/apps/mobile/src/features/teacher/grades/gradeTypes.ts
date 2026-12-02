import { BookOpen, ClipboardList, FolderKanban, Presentation, Smile, Timer, type LucideIcon } from "lucide-react-native";
import type { AcademicAssessment, AcademicAssessmentType, AcademicResult } from "@/shared/api/types";
import type { AccentName } from "@/shared/theme/colors";

export type GradeTypeMeta = {
  type: AcademicAssessmentType;
  label: string;
  /** Yeni kalem eklerken tür seçiminin altında görünen kısa açıklama. */
  hint: string;
  /** Tarih alanının başlığı: ödevlerde teslim, diğerlerinde uygulama tarihi. */
  dateLabel: string;
  icon: LucideIcon;
  accent: AccentName;
};

/** Not kalemi türleri; ekleme sayfasında ve süzgeçte bu sırayla görünür. */
export const GRADE_TYPES: GradeTypeMeta[] = [
  { type: "exam", label: "Sınav", hint: "Yazılı sınav puanları", dateLabel: "Sınav tarihi", icon: ClipboardList, accent: "blue" },
  { type: "quiz", label: "Quiz", hint: "Kısa süreli ölçme", dateLabel: "Quiz tarihi", icon: Timer, accent: "violet" },
  {
    type: "performance",
    label: "Performans ödevi",
    hint: "Ödevi verin, teslimden sonra notlandırın",
    dateLabel: "Teslim tarihi",
    icon: Presentation,
    accent: "orange"
  },
  { type: "project", label: "Proje", hint: "Dönemlik proje çalışması", dateLabel: "Teslim tarihi", icon: FolderKanban, accent: "amber" },
  { type: "behavior", label: "Sınıf içi davranış", hint: "Derse katılım ve davranış notu", dateLabel: "Değerlendirme tarihi", icon: Smile, accent: "green" },
  { type: "homework", label: "Ödev", hint: "Günlük ödev notu", dateLabel: "Teslim tarihi", icon: BookOpen, accent: "pink" }
];

export function gradeTypeMeta(type: AcademicAssessmentType): GradeTypeMeta {
  return GRADE_TYPES.find((item) => item.type === type) ?? GRADE_TYPES[0];
}

/** Aynı sınıf ve derste o türden kaçıncı kalem olacağına göre ad önerir: "2. Performans ödevi". */
export function suggestGradeName(type: AcademicAssessmentType, existing: AcademicAssessment[]): string {
  const count = existing.filter((item) => item.assessmentType === type).length;
  return `${count + 1}. ${gradeTypeMeta(type).label}`;
}

export function formatGradeDate(iso: string): string {
  const [year, month, day] = iso.slice(0, 10).split("-").map(Number);
  if (!year || !month || !day) return iso;
  return new Date(year, month - 1, day).toLocaleDateString("tr-TR", { day: "numeric", month: "long" });
}

export function formatGradeNumber(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1).replace(".", ",");
}

export function averageScore(results: AcademicResult[]): number | null {
  if (results.length === 0) return null;
  return results.reduce((sum, item) => sum + item.score, 0) / results.length;
}

export type GradeScoreParse = { ok: true; value: number | null } | { ok: false };

/** Boş → not yok. 0 ile tam puan arasında sayı kabul edilir; virgül ondalık ayırıcı olabilir. */
export function parseGradeScore(input: string, maxScore: number): GradeScoreParse {
  const trimmed = input.trim().replace(",", ".");
  if (!trimmed) return { ok: true, value: null };
  if (!/^\d{1,4}(\.\d{1,2})?$/.test(trimmed)) return { ok: false };
  const value = Number(trimmed);
  return value >= 0 && value <= maxScore ? { ok: true, value } : { ok: false };
}
