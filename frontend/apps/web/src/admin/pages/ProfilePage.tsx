import { KeyRound, Loader2, Mail, Save, ShieldCheck, UserRound } from "lucide-react";
import type { FormEvent } from "react";
import { useEffect, useState } from "react";
import type { AuthSession, UserProfile } from "../../lib/api";
import { api, storeAuthSession } from "../../lib/api";
import { roleLabel } from "../utils/labels";
import "./ProfilePage.css";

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
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const updated = await api.updateProfile({
        fullName: fullName.trim(),
        email: email.trim(),
        phone: phone.trim()
      });
      setProfile(updated);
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
      setError(saveError instanceof Error ? saveError.message : "Profil kaydedilemedi.");
    } finally {
      setSaving(false);
    }
  }

  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPasswordError(null);
    setPasswordNotice(null);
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
      // Mevcut şifre, yönetim kapısından yeniden giriş denenerek doğrulanır.
      await api.login({ email: (profile?.email ?? session.principal.email ?? "").trim(), password: currentPassword, portal: "admin" });
    } catch {
      setPasswordSaving(false);
      setPasswordError("Mevcut şifre hatalı.");
      return;
    }
    try {
      const nextSession = await api.changePassword({ newPassword });
      storeAuthSession(nextSession);
      onSessionUpdate(nextSession);
      setCurrentPassword("");
      setNewPassword("");
      setRepeatPassword("");
      setPasswordNotice("Şifre değiştirildi.");
    } catch (changeError) {
      setPasswordError(changeError instanceof Error ? changeError.message : "Şifre değiştirilemedi.");
    } finally {
      setPasswordSaving(false);
    }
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
                  <input autoComplete="current-password" onChange={(event) => setCurrentPassword(event.target.value)} required type="password" value={currentPassword} />
                </div>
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
            </form>
          </article>
        </div>
      )}
    </section>
  );
}
