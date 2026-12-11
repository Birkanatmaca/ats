import { setSuspendedModules } from "./lib/modules";
import { useEffect, useState } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import type { AuthSession, SystemStatus } from "./lib/api";
import { api, readAuthSession, SESSION_ENDED_EVENT } from "./lib/api";
import { handleLogout } from "./auth/handleLogout";
import { SuperAdminConsole } from "./admin/SuperAdminConsole";
import { AppSeo } from "./components/AppSeo";
import { AdminLoginPage } from "./pages/AdminLoginPage";
import { FirstLoginPasswordPage } from "./pages/FirstLoginPasswordPage";
import { ForgotPasswordPage } from "./pages/ForgotPasswordPage";
import { LoginPage } from "./pages/LoginPage";
import { MaintenancePage } from "./pages/MaintenancePage";
import { ResetPasswordPage } from "./pages/ResetPasswordPage";
import { RoleDashboardPage } from "./pages/RoleDashboardPage";
import { TwoFactorSetupPage } from "./pages/TwoFactorSetupPage";

export function App() {
  const [session, setSession] = useState<AuthSession | null>(() => readAuthSession());
  const [systemStatus, setSystemStatus] = useState<SystemStatus | null>(null);

  useEffect(() => {
    api
      .systemStatus()
      .then((status) => {
        setSuspendedModules(status.suspendedModules);
        setSystemStatus(status);
      })
      .catch(() => setSystemStatus(null));
  }, []);

  // Oturum başka cihazdan kapatıldıysa (401 + başarısız yenileme) ya da tüm cihazlardan çıkış
  // yapıldıysa API katmanı bu olayı yayar; bellekteki oturum da silinir ve giriş ekranına dönülür.
  useEffect(() => {
    const onSessionEnded = () => setSession(null);
    window.addEventListener(SESSION_ENDED_EVENT, onSessionEnded);
    return () => window.removeEventListener(SESSION_ENDED_EVENT, onSessionEnded);
  }, []);

  const homePath = session
    ? session.principal.mustChangePassword
      ? "/first-login"
      : session.principal.mustSetupTwoFactor
        ? "/two-factor-setup"
      : session.principal.role === "super_admin"
        ? "/securityadmin/overview"
        : session.principal.role === "principal" || session.principal.role === "system_admin"
          ? "/dashboard/overview"
          : "/dashboard"
    : "/login";

  return (
    <>
      <AppSeo />
      <Routes>
      <Route
        path="/login"
        element={
          session ? (
            <Navigate to={homePath} replace />
          ) : systemStatus?.maintenance.enabled ? (
            <MaintenancePage status={systemStatus} />
          ) : (
            <LoginPage onLogin={setSession} />
          )
        }
      />

      <Route
        path="/maintenance"
        element={
          systemStatus ? (
            session?.principal.role === "super_admin" && !session.principal.mustChangePassword && !session.principal.mustSetupTwoFactor ? (
              <Navigate to="/securityadmin/overview" replace />
            ) : (
              <MaintenancePage status={systemStatus} onLogout={session ? () => handleLogout(setSession) : undefined} />
            )
          ) : (
            <Navigate to="/login" replace />
          )
        }
      />

      <Route
        path="/first-login"
        element={
          !session ? (
            <Navigate to="/login" replace />
          ) : !session.principal.mustChangePassword ? (
            <Navigate to={homePath} replace />
          ) : (
            <FirstLoginPasswordPage session={session} onSessionUpdated={setSession} onLogout={() => handleLogout(setSession)} />
          )
        }
      />

      {/* Şifre belirlendikten sonra, rolü için zorunluysa iki adımlı doğrulama kurulur. */}
      <Route
        path="/two-factor-setup"
        element={
          !session ? (
            <Navigate to="/login" replace />
          ) : session.principal.mustChangePassword || !session.principal.mustSetupTwoFactor ? (
            <Navigate to={homePath} replace />
          ) : (
            <TwoFactorSetupPage session={session} onSessionUpdated={setSession} onLogout={() => handleLogout(setSession)} />
          )
        }
      />

      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />

      {/* Platform yönetimi: okul girişinden ayrı kapı. Oturum yoksa yönetim girişi gösterilir. */}
      <Route
        path="/securityadmin/*"
        element={
          !session ? (
            <AdminLoginPage onLogin={setSession} />
          ) : session.principal.role !== "super_admin" ? (
            <Navigate to="/dashboard" replace />
          ) : session.principal.mustChangePassword ? (
            <Navigate to="/first-login" replace />
          ) : session.principal.mustSetupTwoFactor ? (
            <Navigate to="/two-factor-setup" replace />
          ) : (
            <SuperAdminConsole
              session={session}
              onLogout={() => handleLogout(setSession)}
              onSessionUpdate={setSession}
              onSystemStatusChange={setSystemStatus}
            />
          )
        }
      />
      <Route path="/admin/*" element={<Navigate to="/securityadmin" replace />} />

      <Route
        path="/dashboard/*"
        element={
          !session ? (
            <Navigate to="/login" replace />
          ) : systemStatus?.maintenance.enabled && session.principal.role !== "super_admin" ? (
            <Navigate to="/maintenance" replace />
          ) : session.principal.mustChangePassword ? (
            <Navigate to="/first-login" replace />
          ) : session.principal.mustSetupTwoFactor ? (
            <Navigate to="/two-factor-setup" replace />
          ) : session.principal.role === "super_admin" ? (
            <Navigate to="/securityadmin/overview" replace />
          ) : (
            <RoleDashboardPage session={session} onLogout={() => handleLogout(setSession)} onSessionUpdate={setSession} />
          )
        }
      />

      <Route path="/" element={<Navigate to={homePath} replace />} />
      <Route path="*" element={<Navigate to={homePath} replace />} />
      </Routes>
    </>
  );
}
