import { Loader2, ShieldCheck } from "lucide-react";
import { useState, type FormEvent } from "react";
import type { AuthSession } from "../lib/api";
import { ApiError, api, storeAuthSession } from "../lib/api";
import { ResendCodeButton, TwoFactorCodeInput } from "./TwoFactorSetupFlow";
import "./TwoFactor.css";

/**
 * Girişin ikinci adımı: şifre doğrulandıktan sonra doğrulama uygulamasındaki ya da e-postayla
 * gönderilen kod istenir (emailAddress doluysa e-posta yöntemi).
 * Okul ve yönetim giriş sayfaları formun yerine bunu gösterir; düğme ve alan sınıflarını sayfa verir.
 */
export function TwoFactorLoginStep({
  challengeToken,
  emailAddress = null,
  onLogin,
  onCancel,
  submitClassName,
  fieldClassName
}: {
  challengeToken: string;
  /** E-posta yönteminde kodun gönderildiği maskelenmiş adres; doğrulama uygulamasında null. */
  emailAddress?: string | null;
  onLogin: (session: AuthSession) => void;
  /** Kod adımından vazgeçip e-posta/şifre formuna döner (ara token süresi dolduğunda da çağrılır). */
  onCancel: (message?: string) => void;
  submitClassName: string;
  fieldClassName: string;
}) {
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const byEmail = emailAddress !== null;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const length = code.replace(/[\s-]/g, "").length;
    if (length !== 6 && length !== 10) {
      setError("6 haneli kodu ya da bir yedek kodu girin.");
      return;
    }
    setLoading(true);
    try {
      const session = await api.twoFactorVerify({ challengeToken, code });
      storeAuthSession(session);
      onLogin(session);
    } catch (verifyError) {
      if (verifyError instanceof ApiError && verifyError.code === "TWO_FACTOR_CHALLENGE_EXPIRED") {
        onCancel("Doğrulama süresi doldu. Lütfen yeniden giriş yapın.");
        return;
      }
      if (verifyError instanceof ApiError && verifyError.code === "INVALID_TWO_FACTOR_CODE") {
        setError(
          byEmail
            ? "Kod hatalı ya da süresi dolmuş. E-postanıza gelen son kodu girin."
            : "Kod hatalı ya da süresi dolmuş. Uygulamadaki güncel kodu girin."
        );
      } else {
        setError(verifyError instanceof Error ? verifyError.message : "Giriş yapılamadı.");
      }
      setCode("");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form className="tfa-flow" noValidate onSubmit={(event) => void submit(event)}>
      {error ? (
        <div className="form-error" role="alert">
          {error}
        </div>
      ) : null}
      <label className={fieldClassName}>
        <span>Doğrulama kodu</span>
        <TwoFactorCodeInput allowRecovery autoFocus onChange={setCode} value={code} />
      </label>
      {byEmail ? (
        <p className="tfa-login-hint">
          {emailAddress ? <strong>{emailAddress}</strong> : "E-posta"} adresinize gönderdiğimiz 6 haneli kodu girin. Kod
          10 dakika geçerlidir; gelmediyse spam klasörüne bakın. E-postanıza ulaşamıyorsanız yedek kodlarınızdan
          birini yazın.
        </p>
      ) : (
        <p className="tfa-login-hint">
          Telefonunuzdaki doğrulama uygulamasında OGTA için görünen 6 haneli kodu girin. Telefonunuza
          ulaşamıyorsanız yedek kodlarınızdan birini yazın.
        </p>
      )}
      <button className={submitClassName} disabled={loading} type="submit">
        {loading ? <Loader2 aria-hidden className="spin" size={18} /> : <ShieldCheck aria-hidden size={18} />}
        Doğrula ve giriş yap
      </button>
      {byEmail ? <ResendCodeButton onSend={() => api.twoFactorResend(challengeToken)} startWaiting /> : null}
      <button className="tfa-login-back" onClick={() => onCancel()} type="button">
        Farklı bir hesapla giriş yap
      </button>
    </form>
  );
}
