import type { Observation } from "@/shared/api/types";
import { categoryLabel } from "@/shared/utils/labels";
import { themed } from "@/shared/theme/dynamic";

export const riskCategories = ["attention", "absence_risk", "academic_drop", "behavior"];

const guidanceCategoryPriority: Record<string, "low" | "medium" | "high"> = {
  attention: "medium",
  absence_risk: "high",
  academic_drop: "high",
  behavior: "medium"
};

export type GuidanceRiskSignal = {
  id: string;
  studentId: string;
  studentName: string;
  className: string;
  category: string;
  level: string;
  sourceCount: number;
  summary: string;
  lastSeenAt: string;
};

export type GuidanceStudentSupport = {
  studentId: string;
  studentName: string;
  className: string;
  observationCount: number;
  riskCount: number;
  lastCategory: string;
  lastSeenAt: string;
  status: "review" | "monitoring" | "stable";
};

export function supportStatusLabel(status: string) {
  const labels: Record<string, string> = {
    review: "İncelemede",
    monitoring: "İzleniyor",
    stable: "Stabil",
    untracked: "Gözlemsiz",
    open: "Açık",
    closed: "Kapalı"
  };
  return labels[status] ?? status;
}

export function caseStatusLabel(status: string) {
  const labels: Record<string, string> = {
    open: "Açık",
    monitoring: "İzleniyor",
    closed: "Kapalı"
  };
  return labels[status] ?? status;
}

export function casePriorityLabel(priority: string) {
  const labels: Record<string, string> = {
    low: "Düşük",
    medium: "Orta",
    high: "Yüksek",
    critical: "Kritik"
  };
  return labels[priority] ?? priority;
}

export function caseEventTypeLabel(eventType: string) {
  const labels: Record<string, string> = {
    note: "Not",
    meeting: "Görüşme",
    plan: "Plan",
    risk: "Risk",
    status_change: "Durum",
    file: "Dosya",
    follow_up: "Takip"
  };
  return labels[eventType] ?? eventType;
}

export function caseTimelineSourceLabel(source: string) {
  const labels: Record<string, string> = {
    case_event: "Vaka olayı",
    guidance_note: "Rehberlik notu",
    support_plan: "Destek planı",
    risk_tracking: "Risk takibi"
  };
  return labels[source] ?? source;
}

export function caseTimelineTypeLabel(item: { source: string; eventType: string }) {
  if (item.source === "case_event") {
    return caseEventTypeLabel(item.eventType);
  }
  return caseTimelineSourceLabel(item.source);
}

export function casePriorityTone(priority: string): { bg: string; text: string; border: string } {
  switch (priority) {
    case "critical":
      return { bg: themed("#fef2f2", "rgba(239, 68, 68, 0.14)"), text: themed("#b91c1c", "#fca5a5"), border: themed("#fecaca", "rgba(239, 68, 68, 0.4)") };
    case "high":
      return { bg: themed("#fff7ed", "rgba(245, 158, 11, 0.14)"), text: themed("#c2410c", "#fdba74"), border: themed("#fed7aa", "rgba(245, 158, 11, 0.4)") };
    case "low":
      return { bg: themed("#f9fafc", "#1c2536"), text: themed("#46506a", "#b9c2d6"), border: themed("#e3e7ef", "#283349") };
    default:
      return { bg: themed("#f0f9ff", "rgba(14, 165, 233, 0.14)"), text: themed("#0369a1", "#7dd3fc"), border: themed("#bae6fd", "rgba(14, 165, 233, 0.4)") };
  }
}

export function buildGuidanceStudentSupports(observations: Observation[]): GuidanceStudentSupport[] {
  const grouped = new Map<string, Observation[]>();
  for (const observation of observations) {
    grouped.set(observation.studentId, [...(grouped.get(observation.studentId) ?? []), observation]);
  }

  return [...grouped.values()]
    .map((items) => {
      const sorted = [...items].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      const latest = sorted[0];
      const riskCount = sorted.filter((item) => riskCategories.includes(item.category)).length;
      const status: GuidanceStudentSupport["status"] = riskCount > 0 ? "review" : sorted.length > 1 ? "monitoring" : "stable";
      return {
        studentId: latest.studentId,
        studentName: latest.studentName,
        className: latest.className,
        observationCount: sorted.length,
        riskCount,
        lastCategory: latest.category,
        lastSeenAt: latest.createdAt,
        status
      };
    })
    .sort((a, b) => b.riskCount - a.riskCount || new Date(b.lastSeenAt).getTime() - new Date(a.lastSeenAt).getTime());
}

function levelRank(level: string) {
  if (level === "high") return 3;
  if (level === "medium") return 2;
  return 1;
}

export function buildGuidanceRiskSignals(observations: Observation[]): GuidanceRiskSignal[] {
  const grouped = new Map<string, Observation[]>();
  for (const o of observations.filter((item) => riskCategories.includes(item.category))) {
    const key = `${o.studentId}:${o.category}`;
    grouped.set(key, [...(grouped.get(key) ?? []), o]);
  }
  return [...grouped.values()]
    .map((items) => {
      const sorted = [...items].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      const latest = sorted[0];
      const level = sorted.length > 1 ? "high" : guidanceCategoryPriority[latest.category] ?? "medium";
      return {
        id: `${latest.studentId}-${latest.category}`,
        studentId: latest.studentId,
        studentName: latest.studentName,
        className: latest.className,
        category: latest.category,
        level,
        sourceCount: sorted.length,
        summary: `${categoryLabel(latest.category)} sinyali değerlendirme bekliyor.`,
        lastSeenAt: latest.createdAt
      };
    })
    .sort((a, b) => levelRank(b.level) - levelRank(a.level) || new Date(b.lastSeenAt).getTime() - new Date(a.lastSeenAt).getTime());
}
