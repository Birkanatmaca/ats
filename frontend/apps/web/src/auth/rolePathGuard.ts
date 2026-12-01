import type { Role } from "../lib/api";

const principalSegments = new Set([
  "overview",
  "reports",
  "teachers",
  "students",
  "guardians",
  "classes",
  "academic",
  "attendance",
  "billing",
  "schedule",
  "life",
  "services",
  "operations",
  "guidance-cases",
  "announcements",
  "notifications",
  "profile"
]);

const teacherSegments = new Set(["overview", "lessons", "homework", "attendance", "observations", "announcements", "notifications", "support", "profile"]);
const guardianSegments = new Set(["overview", "child", "homework", "schedule", "attendance", "announcements", "notifications", "support", "profile"]);
const studentSegments = new Set(["today", "homework", "schedule", "grades", "attendance", "announcements", "notifications", "profile"]);
const guidanceSegments = new Set(["overview", "observations", "notes", "students", "risks", "plans", "announcements", "notifications", "support", "profile"]);

function allowedSegments(role: Role): Set<string> | null {
  switch (role) {
    case "principal":
    case "system_admin":
      return principalSegments;
    case "teacher":
      return teacherSegments;
    case "guardian":
      return guardianSegments;
    case "guidance":
      return guidanceSegments;
    case "student":
      return studentSegments;
    default:
      return null;
  }
}

/** Returns true when the signed-in role may not access this dashboard path. */
export function isDashboardPathForbidden(role: Role, pathname: string): boolean {
  const allowed = allowedSegments(role);
  if (!allowed) {
    return false;
  }
  const rest = pathname.replace(/^\/dashboard\/?/, "");
  if (!rest) {
    return false;
  }
  const segment = rest.split("/")[0];
  return !allowed.has(segment);
}
