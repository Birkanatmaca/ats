import { request } from "@/shared/api/client";
import type { ServiceDirection, ServiceRoute, ServiceStaff } from "@/shared/api/types";

/** Konum paylaşımını başlatır; routeId verilirse sefer o rota için açılır. */
export function startDriverSharingForRoute(routeId?: string) {
  return request<ServiceStaff>("/api/v1/driver/sharing/start", {
    method: "POST",
    body: JSON.stringify(routeId ? { routeId } : {})
  });
}

export type DriverStudentEventType = "student_boarded" | "student_left" | "student_absent";

/** Sunucudaki seçim kuralının aynısı: öğleden önce sabah, sonra akşam; yoksa çift yönlü rota. */
export function suggestDriverRoute(routes: ServiceRoute[], now = new Date()): ServiceRoute | undefined {
  if (routes.length === 0) return undefined;
  const active = routes.filter((route) => route.status === "active");
  const candidates = active.length > 0 ? active : routes;
  const want: ServiceDirection = now.getHours() < 12 ? "morning" : "evening";
  return (
    candidates.find((route) => route.direction === want) ??
    candidates.find((route) => route.direction === "both") ??
    candidates[0]
  );
}

export const directionLabels: Record<ServiceDirection, string> = {
  morning: "Sabah",
  evening: "Akşam",
  both: "Sabah + akşam"
};
