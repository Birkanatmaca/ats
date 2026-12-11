import { KeyRound, Loader2, ShieldCheck, ShieldOff } from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { AuthSession, TwoFactorStatus } from "../lib/api";
import { ApiError, api } from "../lib/api";
import { RecoveryCodeList, ResendCodeButton, TwoFactorCodeInput, TwoFactorSetupFlow } from "./TwoFactorSetupFlow";
import "./TwoFactor.css";

type Mode = "idle" | "setup" | "disable" | "codes";

/** Profil sayfasındaki iki adımlı doğrulama bölümü: açma, kapatma ve yedek kodları yenileme. */
export function TwoFactorCard({
  session,
  onSessionUpdate,
  className = "guidance-data-card",
  headClassName = "guidance-data-card-head",
  bodyClassName = "profile-details-body"
}: {
  session: AuthSession;
  onSessionUpdate: (session: AuthSession) => void;
  className?: string;
  headClassName?: string;
  bodyClassName?: string;
}) {
  const [status, setStatus] = useState<TwoFactorStatus | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [mode, setMode] = useState<Mode>("idle");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [newCodes, setNewCodes] = useState<string[] | null>(null);

  const load = useCallback(async () => {
    try {
      setStatus(await api.twoFactorStatus());
    } catch (loadError) {
      if (loadError instanceof ApiError && loadError.code === "TWO_FACTOR_UNAVAILABLE") {
        setUnavailable(true);
      }
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function reset(next: Mode) {
    setMode(next);
    setPassword("");
    setCode("");
    setError(null);
    setNewCodes(null);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setMessage(null);
    if (!password) {
      setError("Mevcut şifrenizi girin.");
      return;
    }
    setBusy(true);
    try {
      if (mode === "disable") {
        await api.twoFactorDisable({ code, currentPassword: password });
        reset("idle");
        setMessage("İki adımlı doğrulama kapatıldı.");
        await load();
      } else {
        const result = await api.twoFactorRecoveryCodes({ code, currentPassword: password });
        setNewCodes(result.recoveryCodes);
        setPassword("");
        setCode("");
        await load();
      }
    } catch (submitError) {
      setError(
        submitError instanceof ApiError && submitError.code === "INVALID_TWO_FACTOR_CODE"
          ? status?.method === "email"
            ? "Kod hatalı ya da süresi dolmuş. E-postanıza gelen son kodu girin."
            : "Kod hatalı ya da süresi dolmuş. Uygulamadaki güncel kodu girin."
          : submitError instanceof Error
            ? submitError.message
            : "İşlem tamamlanamadı."
      );
    } finally {
      setBusy(false);
    }
  }

  if (unavailable || !status) {
    return null;
  }
  const byEmail = status.enabled && status.method === "email";
  const codeSource = byEmail ? "e-postanıza gönderilen kodu" : "doğrulama uygulamasındaki kodu";

  return (
    <article className={className}>
      <header className={headClassName}>
        <h2>İki adımlı doğrulama</h2>
        <span className={`tfa-status ${status.enabled ? "tfa-status--on" : "tfa-status--off"}`}>
          {status.enabled ? <ShieldCheck size={14} /> : <ShieldOff size={14} />}
          {status.enabled ? "Açık" : "Kapalı"}
        </span>
      </header>
      <div className={bodyClassName}>
        {message ? (
          <div className="form-success" role="status">
            {message}
          </div>
        ) : null}

        {mode === "setup" ? (
          <TwoFactorSetupFlow
            accountLabel={session.principal.email ?? session.principal.name}
            doneLabel="Tamam"
            onDone={(next) => {
              onSessionUpdate(next);
              reset("idle");
              setMessage("İki adımlı doğrulama açıldı.");
              void load();
            }}
          />
        ) : null}

        {mode === "idle" ? (
          <>
            <p className="profile-field-hint tfa-flow__text">
              {status.enabled
                ? byEmail
                  ? `Girişte şifrenize ek olarak ${status.email ?? "e-posta adresinize"} adresine gönderilen kod istenir. Kalan yedek kod: ${status.recoveryCodesLeft}.`
                  : `Girişte şifrenize ek olarak telefonunuzdaki doğrulama uygulamasının kodu istenir. Kalan yedek kod: ${status.recoveryCodesLeft}.`
                : "Açtığınızda girişte şifrenize ek olarak e-postanıza gönderilen ya da telefonunuzdaki doğrulama uygulamasının ürettiği bir kod istenir; şifreniz ele geçse bile hesabınıza girilemez."}
              {status.enabled && status.required ? " Bu hesap türünde zorunludur, kapatılamaz." : ""}
            </p>
            <div className="tfa-card-actions">
              {status.enabled ? (
                <>
                  <button className="ghost-action" onClick={() => reset("codes")} type="button">
                    <KeyRound size={16} />
                    Yedek kodları yenile
                  </button>
                  {!status.required ? (
                    <button className="ghost-action" onClick={() => reset("disable")} type="button">
                      <ShieldOff size={16} />
                      Kapat
                    </button>
                  ) : null}
                </>
              ) : (
                <button className="primary-action" onClick={() => reset("setup")} type="button">
                  <ShieldCheck size={16} />
                  İki adımlı doğrulamayı aç
                </button>
              )}
            </div>
          </>
        ) : null}

        {mode === "codes" && newCodes ? (
          <div className="tfa-flow">
            <p className="tfa-flow__text">
              Yeni yedek kodlarınız aşağıda. Eski kodlar artık geçersiz. Bu ekran kapandıktan sonra kodlar bir daha
              gösterilmez.
            </p>
            <RecoveryCodeList accountLabel={session.principal.email ?? session.principal.name} codes={newCodes} />
            <div className="tfa-card-actions">
              <button className="primary-action" onClick={() => reset("idle")} type="button">
                Kodları kaydettim
              </button>
            </div>
          </div>
        ) : null}

        {(mode === "disable" || mode === "codes") && !newCodes ? (
          <form className="tfa-flow" noValidate onSubmit={(event) => void submit(event)}>
            <p className="tfa-flow__text">
              {mode === "disable"
                ? `Kapatmak için mevcut şifrenizi ve ${codeSource} (ya da bir yedek kodu) girin.`
                : `Yeni yedek kodlar üretmek için mevcut şifrenizi ve ${codeSource} girin. Eski kodlar geçersiz olur.`}
            </p>
            {error ? (
              <div className="form-error" role="alert">
                {error}
              </div>
            ) : null}
            <label className="field">
              <span>Mevcut şifre</span>
              <input
                autoComplete="current-password"
                onChange={(event) => setPassword(event.target.value)}
                type="password"
                value={password}
              />
            </label>
            {byEmail ? <ResendCodeButton label="Kodu e-postama gönder" onSend={() => api.twoFactorSendCode()} /> : null}
            <label className="field tfa-field">
              <span>Doğrulama kodu</span>
              <TwoFactorCodeInput allowRecovery={mode === "disable"} onChange={setCode} value={code} />
            </label>
            <div className="tfa-card-actions">
              <button className="primary-action" disabled={busy} type="submit">
                {busy ? <Loader2 className="spin" size={16} /> : null}
                {mode === "disable" ? "İki adımlı doğrulamayı kapat" : "Yeni kodları üret"}
              </button>
              <button className="ghost-action" onClick={() => reset("idle")} type="button">
                Vazgeç
              </button>
            </div>
          </form>
        ) : null}

        {mode === "setup" ? (
          <button className="tfa-login-back" onClick={() => reset("idle")} type="button">
            Vazgeç
          </button>
        ) : null}
      </div>
    </article>
  );
}
