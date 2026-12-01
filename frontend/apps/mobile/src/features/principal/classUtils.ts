import { colors } from "@/shared/theme/colors";
import { themed } from "@/shared/theme/dynamic";

type ClassTone = {
  label: string;
  color: string;
  bg: string;
  badge: string;
};

const GRADE_TONES: Record<number, ClassTone> = {
  5: { label: "5", color: themed("#1d4ed8", "#8db1ff"), bg: themed("#f1f5ff", "#1c2a4a"), badge: themed("#d6e3ff", "#24365e") },
  6: { label: "6", color: themed("#0284c7", "#38bdf8"), bg: themed("#f0f9ff", "rgba(14, 165, 233, 0.14)"), badge: themed("#e0f2fe", "rgba(14, 165, 233, 0.14)") },
  7: { label: "7", color: themed("#0d9488", "#5eead4"), bg: themed("#f0fdfa", "rgba(16, 185, 129, 0.14)"), badge: themed("#ccfbf1", "rgba(16, 185, 129, 0.14)") },
  8: { label: "8", color: themed("#d97706", "#fbbf24"), bg: themed("#fffbeb", "rgba(245, 158, 11, 0.14)"), badge: themed("#fef3c7", "rgba(245, 158, 11, 0.14)") },
  9: { label: "9", color: themed("#1d4ed8", "#8db1ff"), bg: themed("#f1f5ff", "#1c2a4a"), badge: themed("#d6e3ff", "#24365e") },
  10: { label: "10", color: themed("#0284c7", "#38bdf8"), bg: themed("#f0f9ff", "rgba(14, 165, 233, 0.14)"), badge: themed("#e0f2fe", "rgba(14, 165, 233, 0.14)") },
  11: { label: "11", color: themed("#0d9488", "#5eead4"), bg: themed("#f0fdfa", "rgba(16, 185, 129, 0.14)"), badge: themed("#ccfbf1", "rgba(16, 185, 129, 0.14)") },
  12: { label: "12", color: themed("#d97706", "#fbbf24"), bg: themed("#fffbeb", "rgba(245, 158, 11, 0.14)"), badge: themed("#fef3c7", "rgba(245, 158, 11, 0.14)") }
};

const DEFAULT_TONE: ClassTone = {
  label: "•",
  color: colors.primaryLight,
  bg: colors.accentLight,
  badge: colors.border
};

export function getClassTone(name: string): ClassTone {
  const match = name.match(/\d+/);
  const grade = match ? Number(match[0]) : null;
  if (grade !== null && GRADE_TONES[grade]) return GRADE_TONES[grade];
  if (/ana/i.test(name)) {
    return { label: "A", color: "#db2777", bg: "#fdf2f8", badge: themed("#fce7f3", "rgba(214, 64, 159, 0.14)") };
  }
  return DEFAULT_TONE;
}

export function sortClasses<T extends { name: string }>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    const an = a.name.match(/\d+/);
    const bn = b.name.match(/\d+/);
    if (an && bn) return Number(an[0]) - Number(bn[0]) || a.name.localeCompare(b.name, "tr");
    return a.name.localeCompare(b.name, "tr");
  });
}

export function sortSections<T extends { name: string }>(items: T[]): T[] {
  return [...items].sort((a, b) => a.name.localeCompare(b.name, "tr", { numeric: true }));
}
