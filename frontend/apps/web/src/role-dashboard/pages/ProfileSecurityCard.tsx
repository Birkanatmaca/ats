import { KeyRound, Loader2, LogOut } from "lucide-react";
import { useState, type FormEvent } from "react";
import { LOGOUT_ALL_CONFIRM_MESSAGE, logoutAllDevices } from "../../auth/handleLogout";
import type { AuthSession } from "../../lib/api";
import { ApiError, api, storeAuthSession } from "../../lib/api";
import { TwoFactorCard } from "../../auth/TwoFactorCard";

const MIN_PASSWORD_LENGTH = 8;

/** Profil sayfasının güvenlik bölümü: şifre değiştirme ve tüm cihazlardan çıkış. */
export function ProfileSecurityCard({
  session,
  onSessionUpdate
}: {
  session: AuthSession;
  onSessionUpdate: (session: AuthSession) => void;
}) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [repeatPassword, setRepeatPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [currentPasswordError, setCurrentPasswordError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [loggingOutAll, setLoggingOutAll] = useState(false);

  async function handlePasswordSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setCurrentPasswordError(null);
    setMessage(null);
    if (!currentPassword) {
      setCurrentPasswordError("Mevcut şifrenizi girin.");
      return;
    }
    if (newPassword.length < MIN_PASSWORD_LENGTH) {
      setError(`Yeni şifre en az ${MIN_PASSWORD_LENGTH} karakter olmalı.`);
      return;
    }
    if (newPassword !== repeatPassword) {
      setError("Yeni şifre ile tekrarı aynı değil.");
      return;
    }
    setSaving(true);
    try {
      // İlk giriş ekranıyla aynı yol: dönen yeni oturum saklanır ve uygulamaya bildirilir.
      const nextSession = await api.changePassword({ newPassword, currentPassword });
      storeAuthSession(nextSession);
      onSessionUpdate(nextSession);
      setCurrentPassword("");
      setNewPassword("");
      setRepeatPassword("");
      setMessage("Şifreniz değiştirildi.");
    } catch (submitError) {
      if (
        submitError instanceof ApiError &&
        (submitError.code === "INVALID_CURRENT_PASSWORD" || submitError.code === "CURRENT_PASSWORD_REQUIRED")
      ) {
        setCurrentPasswordError(submitError.message);
      } else {
        setError(submitError instanceof Error ? submitError.message : "Şifre değiştirilemedi.");
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleLogoutAll() {
    if (!window.confirm(LOGOUT_ALL_CONFIRM_MESSAGE)) {
      return;
    }
    setLoggingOutAll(true);
    // Yerel oturum silinince App giriş ekranına yönlendirir; bu bileşen o anda kaldırılır.
    await logoutAllDevices();
  }

  return (
    <>
    <TwoFactorCard onSessionUpdate={onSessionUpdate} session={session} />
    <div className="profile-security-layout">
      <article className="guidance-data-card">
        <header className="guidance-data-card-head">
          <h2>Şifre değiştir</h2>
          <span>{session.principal.email}</span>
        </header>
        <form className="profile-details-body" onSubmit={(event) => void handlePasswordSubmit(event)}>
          {error ? (
            <div className="form-error" role="alert">
              {error}
            </div>
          ) : null}
          {message ? (
            <div className="form-success" role="status">
              {message}
            </div>
          ) : null}
          <label className="field">
            <span>Mevcut şifre</span>
            <input
              type="password"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(event) => {
                setCurrentPassword(event.target.value);
                setCurrentPasswordError(null);
              }}
              aria-invalid={currentPasswordError ? true : undefined}
              aria-describedby={currentPasswordError ? "profile-security-current-error" : undefined}
              required
            />
            {currentPasswordError ? (
              <small className="profile-field-error" id="profile-security-current-error" role="alert">
                {currentPasswordError}
              </small>
            ) : null}
          </label>
          <div className="profile-details-row">
            <label className="field">
              <span>Yeni şifre</span>
              <input
                type="password"
                autoComplete="new-password"
                minLength={MIN_PASSWORD_LENGTH}
                placeholder={`En az ${MIN_PASSWORD_LENGTH} karakter`}
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
                required
              />
            </label>
            <label className="field">
              <span>Yeni şifre (tekrar)</span>
              <input
                type="password"
                autoComplete="new-password"
                minLength={MIN_PASSWORD_LENGTH}
                value={repeatPassword}
                onChange={(event) => setRepeatPassword(event.target.value)}
                required
              />
            </label>
          </div>
          <button className="primary-action profile-save-btn" type="submit" disabled={saving}>
            {saving ? <Loader2 className="spin" size={17} /> : <KeyRound size={17} />}
            Şifreyi güncelle
          </button>
          <p className="profile-field-hint">Şifre değişince diğer cihazlardaki oturumlar kapanır.</p>
        </form>
      </article>

      <article className="guidance-data-card">
        <header className="guidance-data-card-head">
          <h2>Oturumlar</h2>
        </header>
        <div className="profile-details-body">
          <p className="profile-field-hint">
            Hesabınızı başka bir cihazda açık bıraktıysanız ya da cihazınızı kaybettiyseniz tüm oturumları buradan
            kapatabilirsiniz. Bu cihazdan da çıkış yapılır.
          </p>
          <button
            className="ghost-action profile-logout-all-btn"
            type="button"
            onClick={() => void handleLogoutAll()}
            disabled={loggingOutAll}
          >
            {loggingOutAll ? <Loader2 className="spin" size={16} /> : <LogOut size={16} />}
            Tüm cihazlardan çıkış yap
          </button>
        </div>
      </article>
    </div>
    </>
  );
}
