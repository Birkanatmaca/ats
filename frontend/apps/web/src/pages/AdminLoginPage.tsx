import { Eye, EyeOff, Loader2, LockKeyhole, Mail, ShieldCheck } from "lucide-react";
import type { FormEvent } from "react";
import { useState } from "react";
import { isValidEmail } from "../auth/formValidation";
import { useToast } from "../components/toast/ToastProvider";
import type { AuthSession } from "../lib/api";
import { api, isTwoFactorChallenge, storeAuthSession } from "../lib/api";
import { TwoFactorLoginStep } from "../auth/TwoFactorLoginStep";
import "./AdminLoginPage.css";

/**
 * Platform yönetimi girişi (/securityadmin). Okul kullanıcılarının giriş sayfasından ayrıdır;
 * yalnızca süper admin hesapları bu kapıdan girebilir (sunucu tarafında da zorunlu tutulur).
 */
export function AdminLoginPage({ onLogin }: { onLogin: (session: AuthSession) => void }) {
  const toast = useToast();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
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
      const result = await api.login({ email: trimmedEmail, password, portal: "admin" });
      if (isTwoFactorChallenge(result)) {
        setPassword("");
        setChallengeEmail(result.twoFactorMethod === "email" ? (result.twoFactorEmail ?? "") : null);
        setChallengeToken(result.challengeToken);
        return;
      }
      storeAuthSession(result);
      onLogin(result);
    } catch {
      toast.error("Giriş başarısız. Bilgilerinizi kontrol edin.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="adminlogin">
      <span aria-hidden className="adminlogin__glow adminlogin__glow--a" />
      <span aria-hidden className="adminlogin__glow adminlogin__glow--b" />

      <section aria-label="Yönetim girişi" className="adminlogin__card">
        <div className="adminlogin__badge">
          <img alt="OGTA" height={40} src="/ogta-logo-light.png" width={130} />
        </div>

        <div className="adminlogin__head">
          <span className="adminlogin__chip">
            <ShieldCheck aria-hidden size={15} /> Platform yönetimi
          </span>
          <h1>Yönetim girişi</h1>
          <p>Bu sayfa yalnızca OGTA platform yöneticileri içindir. Tüm giriş denemeleri kayıt altına alınır.</p>
        </div>

        {challengeToken ? (
          <div className="adminlogin__form adminlogin__form--code">
            <TwoFactorLoginStep
              challengeToken={challengeToken}
              emailAddress={challengeEmail}
              fieldClassName="adminlogin__field adminlogin__field--code"
              onCancel={(message) => {
                setChallengeToken(null);
                if (message) toast.error(message);
              }}
              onLogin={onLogin}
              submitClassName="adminlogin__submit"
            />
          </div>
        ) : (
        <form className="adminlogin__form" noValidate onSubmit={(event) => void submit(event)}>
          <label className="adminlogin__field">
            <span>E-posta</span>
            <div>
              <Mail aria-hidden size={18} />
              <input
                autoComplete="username"
                inputMode="email"
                onChange={(event) => setEmail(event.target.value)}
                placeholder="yonetici@ogtasis.com"
                type="text"
                value={email}
              />
            </div>
          </label>

          <label className="adminlogin__field">
            <span>Şifre</span>
            <div>
              <LockKeyhole aria-hidden size={18} />
              <input
                autoComplete="current-password"
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Şifreniz"
                type={showPassword ? "text" : "password"}
                value={password}
              />
              <button
                aria-label={showPassword ? "Şifreyi gizle" : "Şifreyi göster"}
                onClick={() => setShowPassword((open) => !open)}
                type="button"
              >
                {showPassword ? <EyeOff aria-hidden size={18} /> : <Eye aria-hidden size={18} />}
              </button>
            </div>
          </label>

          <button className="adminlogin__submit" disabled={loading} type="submit">
            {loading ? <Loader2 aria-hidden className="spin" size={18} /> : <ShieldCheck aria-hidden size={18} />}
            Güvenli giriş
          </button>
        </form>
        )}

        <p className="adminlogin__foot">
          Okul hesabınız mı var? <a href="/login">Okul girişine gidin</a>
        </p>
      </section>
    </main>
  );
}
