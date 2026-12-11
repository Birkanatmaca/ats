import { LogOut } from "lucide-react";
import { TwoFactorSetupFlow } from "../auth/TwoFactorSetupFlow";
import { OgtaLogoLink } from "../components/OgtaLogoLink";
import type { AuthSession } from "../lib/api";
import "./LoginPage.css";
import "../auth/TwoFactor.css";

/**
 * Zorunlu iki adımlı doğrulama kurulumu. Rolü için 2FA zorunlu olan hesap (platform yöneticisi,
 * müdür) kurulumu bitirene kadar başka sayfaya geçemez; sunucu da diğer tüm uçları kapalı tutar.
 */
export function TwoFactorSetupPage({
  session,
  onSessionUpdated,
  onLogout
}: {
  session: AuthSession;
  onSessionUpdated: (session: AuthSession) => void;
  onLogout: () => void;
}) {
  return (
    <main className="login-page">
      <section aria-label="İki adımlı doğrulama kurulumu" className="login-card tfa-card">
        <div className="login-form__brand">
          <OgtaLogoLink />
          <div className="login-form__titles">
            <h1>İki adımlı doğrulamayı kurun</h1>
            <p>
              <strong>{session.principal.email}</strong> hesabı geniş yetkilere sahip olduğu için girişte şifreye
              ek olarak telefonunuzdaki bir kod da istenir. Kurulum bir kez yapılır.
            </p>
          </div>
        </div>

        <TwoFactorSetupFlow
          accountLabel={session.principal.email ?? session.principal.name}
          doneLabel="Panele geç"
          onDone={onSessionUpdated}
        />

        <button className="ghost-action tfa-card__logout" onClick={onLogout} type="button">
          <LogOut size={18} />
          Çıkış
        </button>
      </section>
    </main>
  );
}
