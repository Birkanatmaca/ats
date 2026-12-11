import { ArrowLeft, Eye, EyeOff, KeyRound, Loader2, LockKeyhole, Mail } from "lucide-react";
import type { FormEvent } from "react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { isValidEmail } from "../auth/formValidation";
import { useToast } from "../components/toast/ToastProvider";
import type { AuthSession } from "../lib/api";
import { api, isTwoFactorChallenge, storeAuthSession } from "../lib/api";
import { TwoFactorLoginStep } from "../auth/TwoFactorLoginStep";
import { OgtaLogoLink } from "../components/OgtaLogoLink";
import { ThemeToggle } from "../components/ThemeToggle";
import "./LoginPage.css";

export function LoginPage({ onLogin }: { onLogin: (session: AuthSession) => void }) {
  const toast = useToast();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  // Şifre doğrulandı, hesapta iki adımlı doğrulama var: kod adımının ara token'ı.
  const [challengeToken, setChallengeToken] = useState<string | null>(null);
  // E-posta yönteminde kodun gönderildiği (maskelenmiş) adres; doğrulama uygulamasında null.
  const [challengeEmail, setChallengeEmail] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedEmail = email.trim();

    if (!trimmedEmail || !password) {
      toast.error("E-posta ve şifreyi giriniz.");
      return;
    }
    if (!isValidEmail(trimmedEmail)) {
      toast.error("E-posta formatını düzgün girin.");
      return;
    }

    setLoading(true);
    try {
      const result = await api.login({ email: trimmedEmail, password });
      if (isTwoFactorChallenge(result)) {
        setPassword("");
        setChallengeEmail(result.twoFactorMethod === "email" ? (result.twoFactorEmail ?? "") : null);
        setChallengeToken(result.challengeToken);
        return;
      }
      storeAuthSession(result);
      onLogin(result);
    } catch (loginError) {
      // Askıdaki hesap türleri (rehberlik, şoför) için sunucunun açıklamasını göster.
      const message = loginError instanceof Error ? loginError.message : "";
      toast.error(message.includes("askıda") ? message : "Hatalı giriş yaptınız, tekrar deneyiniz.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="login-page">
      <a className="login-home-link" href="https://ogtasis.com/">
        <ArrowLeft aria-hidden size={18} />
        Anasayfaya dön
      </a>
      <ThemeToggle className="theme-toggle login-theme-toggle" />

      <div className="login-shell">
        <aside className="login-hero">
          <span aria-hidden className="login-hero__bubble login-hero__bubble--lg" />
          <span aria-hidden className="login-hero__bubble login-hero__bubble--sm" />
          <div className="login-hero__badge">
            <OgtaLogoLink className="login-hero__logo" height={48} width={156} />
          </div>
          <h1>Hoş geldiniz</h1>
          <p>Ödev, yoklama, not ve duyurular; öğrenci, veli ve okul için tek yerde.</p>
        </aside>

        <section aria-label="Giriş" className="login-pane">
          <div className="login-form__titles">
            <h2>{challengeToken ? "Doğrulama kodu" : "Giriş yap"}</h2>
            <p>
              {challengeToken
                ? "Hesabınızda iki adımlı doğrulama açık."
                : "Okulunuzun verdiği e-posta ve şifreyle giriş yapın."}
            </p>
          </div>

          {challengeToken ? (
            <TwoFactorLoginStep
              challengeToken={challengeToken}
              emailAddress={challengeEmail}
              fieldClassName="field login-field tfa-field"
              onCancel={(message) => {
                setChallengeToken(null);
                if (message) toast.error(message);
              }}
              onLogin={onLogin}
              submitClassName="primary-action login-submit"
            />
          ) : (
          <form className="login-form" noValidate onSubmit={(event) => void submit(event)}>
            <label className="field login-field">
              <span>E-posta</span>
              <div className="field-control login-field-control">
                <Mail aria-hidden size={18} />
                <input
                  autoComplete="email"
                  inputMode="email"
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="ornek@kurum.com"
                  type="text"
                  value={email}
                />
              </div>
            </label>

            <label className="field login-field">
              <span>Şifre</span>
              <div className="field-control login-field-control">
                <LockKeyhole aria-hidden size={18} />
                <input
                  autoComplete="current-password"
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Şifrenizi girin"
                  type={showPassword ? "text" : "password"}
                  value={password}
                />
                <button
                  aria-label={showPassword ? "Şifreyi gizle" : "Şifreyi göster"}
                  className="login-password-toggle"
                  onClick={() => setShowPassword((open) => !open)}
                  type="button"
                >
                  {showPassword ? <EyeOff aria-hidden size={18} /> : <Eye aria-hidden size={18} />}
                </button>
              </div>
            </label>

            <button className="primary-action login-submit" disabled={loading} type="submit">
              {loading ? <Loader2 aria-hidden className="spin" size={18} /> : <KeyRound aria-hidden size={18} />}
              Giriş yap
            </button>

            <p className="login-footer-link">
              <Link to="/forgot-password">Şifremi unuttum</Link>
            </p>
          </form>
          )}
        </section>
      </div>
    </main>
  );
}
