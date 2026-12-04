import { useLocation } from "react-router-dom";
import { isDashboardPathForbidden } from "../auth/rolePathGuard";
import { RoleDashboardShell } from "../role-dashboard/RoleDashboardShell";
import { GuidanceConsole } from "../role-dashboard/guidance/GuidanceConsole";
import { GuardianConsole } from "../role-dashboard/guardian/GuardianConsole";
import { PrincipalConsole } from "../role-dashboard/principal/PrincipalConsole";
import { StaffConsole } from "../role-dashboard/staff/StaffConsole";
import { StudentConsole } from "../role-dashboard/student/StudentConsole";
import { TeacherConsole } from "../role-dashboard/teacher/TeacherConsole";
import type { AuthSession } from "../lib/api";
import { ForbiddenPage } from "./ForbiddenPage";

export function RoleDashboardPage({
  session,
  onLogout,
  onSessionUpdate
}: {
  session: AuthSession;
  onLogout: () => void;
  onSessionUpdate: (session: AuthSession) => void;
}) {
  const location = useLocation();
  if (isDashboardPathForbidden(session.principal.role, location.pathname)) {
    return <ForbiddenPage session={session} />;
  }
  if (session.principal.role === "principal" || session.principal.role === "system_admin") {
    return <PrincipalConsole session={session} onLogout={onLogout} onSessionUpdate={onSessionUpdate} />;
  }

  if (session.principal.role === "teacher") {
    return <TeacherConsole session={session} onLogout={onLogout} onSessionUpdate={onSessionUpdate} />;
  }

  if (session.principal.role === "guardian") {
    return <GuardianConsole session={session} onLogout={onLogout} onSessionUpdate={onSessionUpdate} />;
  }

  if (session.principal.role === "student") {
    return <StudentConsole session={session} onLogout={onLogout} onSessionUpdate={onSessionUpdate} />;
  }

  if (session.principal.role === "guidance") {
    return <GuidanceConsole session={session} onLogout={onLogout} onSessionUpdate={onSessionUpdate} />;
  }

  if (session.principal.role === "staff") {
    return <StaffConsole session={session} onLogout={onLogout} onSessionUpdate={onSessionUpdate} />;
  }

  return <RoleDashboardShell session={session} onLogout={onLogout} />;
}
