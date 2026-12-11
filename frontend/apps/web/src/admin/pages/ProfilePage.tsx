import { KeyRound, Loader2, LogOut, Mail, Save, ShieldCheck, UserRound } from "lucide-react";
import { TwoFactorCard } from "../../auth/TwoFactorCard";
import type { FormEvent } from "react";
import { useEffect, useState } from "react";
import type { AuthSession, UserProfile } from "../../lib/api";
import { LOGOUT_ALL_CONFIRM_MESSAGE, logoutAllDevices } from "../../auth/handleLogout";
import { ApiError, api, storeAuthSession } from "../../lib/api";
import { roleLabel } from "../utils/labels";
import "./ProfilePage.css";

function isCurrentPasswordError(error: unknown): error is ApiError {
  return (
    error instanceof ApiError &&
    (error.code === "INVALID_CURRENT_PASSWORD" || error.code === "CURRENT_PASSWORD_REQUIRED")
  );
}

export function ProfilePage({
  session,
  onSessionUpdate
}: {
  session: AuthSession;
  onSessionUpdate: (session: AuthSession) => void;
}) {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [fullName, setFullName] = useState(session.principal.name);
  const [email, setEmail] = useState(session.principal.email ?? "");
  const [phone, setPhone] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [repeatPassword, setRepeatPassword] = useState("");
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordNotice, setPasswordNotice] = useState<string | null>(null);
  const [currentPasswordError, setCurrentPasswordError] = useState<string | null>(null);
  const [emailPassword, setEmailPassword] = useState("");
  const [emailPasswordError, setEmailPasswordError] = useState<string | null>(null);
  const [loggingOutAll, setLoggingOutAll] = useState(false);

  // E-posta değişiyorsa sunucu mevcut şifreyi ister.
  const savedEmail = (profile?.email ?? session.principal.email ?? "").trim();
  const emailChanged = email.trim() !== savedEmail;

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .profile()
      .then((data) => {
        if (!active) {
          return;
        }
        setProfile(data);
        setFullName(data.fullName);
        setEmail(data.email);
        setPhone(data.phone ?? "");
      })
      .catch((loadError: unknown) => {
        if (active) {
          setError(loadError instanceof Error ? loadError.message : "Profil alınamadı.");
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (emailChanged && !emailPassword) {
      setEmailPasswordError("E-postayı değiştirmek için mevcut şifrenizi girin.");
      return;
    }
    setSaving(true);
    setError(null);
    setNotice(null);
    setEmailPasswordError(null);
    try {
      const updated = await api.updateProfile({
        fullName: fullName.trim(),
        email: email.trim(),
        ...(emailChanged ? { currentPassword: emailPassword } : {}),
        phone: phone.trim()
      });
      setProfile(updated);
      setEmailPassword("");
      const nextSession: AuthSession = {
        ...session,
        principal: {
          ...session.principal,
          name: updated.fullName,
          email: updated.email
        }
      };
      storeAuthSession(nextSession);
      onSessionUpdate(nextSession);
      setNotice("Profil kaydedildi.");
    } catch (saveError) {
      if (isCurrentPasswordError(saveError)) {
        setEmailPasswordError(saveError.message);
      } else {
        setError(saveError instanceof Error ? saveError.message : "Profil kaydedilemedi.");
      }
    } finally {
      setSaving(false);
    }
  }

  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPasswordError(null);
    setPasswordNotice(null);
    setCurrentPasswordError(null);
    if (newPassword.length < 12) {
      setPasswordError("Yeni şifre en az 12 karakter olmalı.");
      return;
    }
    if (!/[a-zçğıöşü]/.test(newPassword) || !/[A-ZÇĞİÖŞÜ]/.test(newPassword) || !/[0-9]/.test(newPassword)) {
      setPasswordError("Yeni şifre büyük harf, küçük harf ve rakam içermeli.");
      return;
    }
    if (newPassword !== repeatPassword) {
      setPasswordError("Yeni şifre ile tekrarı aynı değil.");
      return;
    }
    if (newPassword === currentPassword) {
      setPasswordError("Yeni şifre mevcut şifreden farklı olmalı.");
      return;
    }
    setPasswordSaving(true);
    try {
      // Mevcut şifreyi sunucu doğrular; hatalıysa INVALID_CURRENT_PASSWORD döner.
      const nextSession = await api.changePassword({ newPassword, currentPassword });
      storeAuthSession(nextSession);
      onSessionUpdate(nextSession);
      setCurrentPassword("");
      setNewPassword("");
      setRepeatPassword("");
      setPasswordNotice("Şifre değiştirildi.");
    } catch (changeError) {
      if (isCurrentPasswordError(changeError)) {
        setCurrentPasswordError(changeError.message);
      } else {
        setPasswordError(changeError instanceof Error ? changeError.message : "Şifre değiştirilemedi.");
      }
    } finally {
      setPasswordSaving(false);
    }
  }

  async function logoutAll() {
    if (!window.confirm(LOGOUT_ALL_CONFIRM_MESSAGE)) {
      return;
    }
    setLoggingOutAll(true);
    // Yerel oturum silinince App yönetim girişine döner; bu sayfa o anda kaldırılır.
    await logoutAllDevices();
  }

  const strength = [newPassword.length >= 12, /[a-zçğıöşü]/.test(newPassword) && /[A-ZÇĞİÖŞÜ]/.test(newPassword), /[0-9]/.test(newPassword), /[^A-Za-z0-9çğıöşüÇĞİÖŞÜ]/.test(newPassword)].filter(Boolean).length;

  const initial = (fullName || session.principal.name).slice(0, 1).toLocaleUpperCase("tr-TR");

  return (
    <section className="prf">
      <header className="prf-hero">
        <div>
          <p className="prf-kicker">Sistem</p>
          <h1>Profil</h1>
        </div>
        <p className="prf-hero-note">Ad, e-posta ve iletişim bilgileriniz</p>
      </header>

      {error ? <div className="form-error sa-alert">{error}</div> : null}
      {notice ? <div className="prf-notice">{notice}</div> : null}

      {loading && !profile ? (
        <div className="loading-line">
          <Loader2 className="spin" size={18} />
          Profil yükleniyor
        </div>
      ) : (
        <div className="prf-grid">
          <article className="prf-card prf-card--identity">
            <div className="prf-avatar">{initial}</div>
            <h2>{fullName || "İsimsiz"}</h2>
            <p>{email || "E-posta yok"}</p>
            <span className="prf-pill">{roleLabel(profile?.role ?? session.principal.role)}</span>
          </article>

          <article className="prf-card">
            <div className="prf-card-head">
              <div>
                <h2>Hesap bilgileri</h2>
                <p className="prf-note">Bu bilgiler menüde ve sistem kayıtlarında görünür.</p>
              </div>
            </div>
            <form className="prf-form" onSubmit={(event) => void save(event)}>
              <label>
                Ad soyad
                <div className="prf-field">
                  <UserRound size={16} />
                  <input onChange={(event) => setFullName(event.target.value)} required value={fullName} />
                </div>
              </label>
              <label>
                E-posta
                <div className="prf-field">
                  <Mail size={16} />
                  <input onChange={(event) => setEmail(event.target.value)} required type="email" value={email} />
                </div>
              </label>
              {emailChanged ? (
                <label>
                  Mevcut şifre
                  <div className="prf-field">
                    <KeyRound size={16} />
                    <input
                      aria-describedby="prf-email-password-note"
                      aria-invalid={emailPasswordError ? true : undefined}
                      autoComplete="current-password"
                      onChange={(event) => {
                        setEmailPassword(event.target.value);
                        setEmailPasswordError(null);
                      }}
                      required
                      type="password"
                      value={emailPassword}
                    />
                  </div>
                  {emailPasswordError ? (
                    <small className="prf-field-error" id="prf-email-password-note" role="alert">
                      {emailPasswordError}
                    </small>
                  ) : (
                    <small className="prf-hint" id="prf-email-password-note">
                      E-posta adresini değiştirmek için mevcut şifreniz gerekir.
                    </small>
                  )}
                </label>
              ) : null}
              <label>
                Telefon
                <input onChange={(event) => setPhone(event.target.value)} placeholder="05xx xxx xx xx" value={phone} />
              </label>
              <button className="prf-btn" disabled={saving} type="submit">
                {saving ? <Loader2 className="spin" size={16} /> : <Save size={16} />}
                Profili kaydet
              </button>
            </form>
          </article>

          <article className="prf-card">
            <div className="prf-card-head">
              <h2>Hesap özeti</h2>
            </div>
            <dl className="prf-meta">
              <div>
                <dt>Rol</dt>
                <dd>{roleLabel(profile?.role ?? session.principal.role)}</dd>
              </div>
              <div>
                <dt>Durum</dt>
                <dd>{profile?.status === "active" ? "Aktif" : profile?.status ?? "—"}</dd>
              </div>
              <div>
                <dt>Kayıt</dt>
                <dd>{profile?.createdAt ? new Date(profile.createdAt).toLocaleDateString("tr-TR") : "—"}</dd>
              </div>
            </dl>
            <p className="prf-note">
              <ShieldCheck size={14} /> Bu hesap yalnızca yönetim girişinden kullanılabilir.
            </p>
          </article>

          <TwoFactorCard
            bodyClassName="tfa-flow"
            className="prf-card prf-card--two-factor"
            headClassName="prf-card-head"
            onSessionUpdate={onSessionUpdate}
            session={session}
          />

          <article className="prf-card prf-card--sessions">
            <div className="prf-card-head">
              <div>
                <h2>Oturumlar</h2>
                <p className="prf-note">
                  Hesabı başka bir cihazda açık bıraktıysanız tüm oturumları kapatın. Bu cihazdan da çıkış yapılır.
                </p>
              </div>
            </div>
            <button className="prf-btn prf-btn--danger" disabled={loggingOutAll} onClick={() => void logoutAll()} type="button">
              {loggingOutAll ? <Loader2 className="spin" size={16} /> : <LogOut size={16} />}
              Tüm cihazlardan çıkış yap
            </button>
          </article>

          <article className="prf-card prf-card--password">
            <div className="prf-card-head">
              <div>
                <h2>Şifre değiştir</h2>
                <p className="prf-note">Platformun en yetkili hesabı: uzun ve başka yerde kullanmadığınız bir şifre seçin.</p>
              </div>
            </div>
            {passwordError ? <div className="form-error sa-alert">{passwordError}</div> : null}
            {passwordNotice ? <div className="prf-notice">{passwordNotice}</div> : null}
            <form className="prf-form prf-form--password" onSubmit={(event) => void changePassword(event)}>
              <label>
                Mevcut şifre
                <div className="prf-field">
                  <KeyRound size={16} />
                  <input
                    aria-describedby={currentPasswordError ? "prf-current-password-error" : undefined}
                    aria-invalid={currentPasswordError ? true : undefined}
                    autoComplete="current-password"
                    onChange={(event) => {
                      setCurrentPassword(event.target.value);
                      setCurrentPasswordError(null);
                    }}
                    required
                    type="password"
                    value={currentPassword}
                  />
                </div>
                {currentPasswordError ? (
                  <small className="prf-field-error" id="prf-current-password-error" role="alert">
                    {currentPasswordError}
                  </small>
                ) : null}
              </label>
              <label>
                Yeni şifre
                <div className="prf-field">
                  <KeyRound size={16} />
                  <input autoComplete="new-password" onChange={(event) => setNewPassword(event.target.value)} required type="password" value={newPassword} />
                </div>
                <span aria-hidden className={`prf-strength prf-strength--${strength}`}>
                  <i />
                  <i />
                  <i />
                  <i />
                </span>
                <small className="prf-hint">En az 12 karakter; büyük harf, küçük harf ve rakam.</small>
              </label>
              <label>
                Yeni şifre (tekrar)
                <div className="prf-field">
                  <KeyRound size={16} />
                  <input autoComplete="new-password" onChange={(event) => setRepeatPassword(event.target.value)} required type="password" value={repeatPassword} />
                </div>
              </label>
              <button className="prf-btn" disabled={passwordSaving} type="submit">
                {passwordSaving ? <Loader2 className="spin" size={16} /> : <ShieldCheck size={16} />}
                Şifreyi güncelle
              </button>
              <small className="prf-hint">Şifre değişince diğer cihazlardaki oturumlar kapanır.</small>
            </form>
          </article>
        </div>
      )}
    </section>
  );
}
