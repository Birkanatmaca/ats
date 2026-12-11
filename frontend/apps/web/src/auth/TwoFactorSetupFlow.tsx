import { Check, Copy, Download, Loader2, Mail, Send, ShieldCheck, Smartphone } from "lucide-react";
import qrcode from "qrcode-generator";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import type { AuthSession, TwoFactorMethod, TwoFactorSetup } from "../lib/api";
import { ApiError, api, storeAuthSession } from "../lib/api";
import "./TwoFactor.css";

/** otpauth adresini QR koda çevirir (GIF veri adresi; harici servis kullanılmaz). */
function qrDataUrl(text: string) {
  const qr = qrcode(0, "M");
  qr.addData(text);
  qr.make();
  return qr.createDataURL(6, 12);
}

export function RecoveryCodeList({ codes, accountLabel }: { codes: string[]; accountLabel: string }) {
  const [copied, setCopied] = useState(false);
  const text = codes.join("\n");

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  function download() {
    const body = `OGTA yedek kodları (${accountLabel})\nHer kod yalnızca bir kez kullanılabilir.\n\n${text}\n`;
    const url = URL.createObjectURL(new Blob([body], { type: "text/plain;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "ogta-yedek-kodlar.txt";
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="tfa-recovery">
      <ul className="tfa-recovery__codes">
        {codes.map((code) => (
          <li key={code}>{code}</li>
        ))}
      </ul>
      <div className="tfa-recovery__actions">
        <button className="ghost-action" onClick={() => void copy()} type="button">
          {copied ? <Check size={16} /> : <Copy size={16} />}
          {copied ? "Kopyalandı" : "Kopyala"}
        </button>
        <button className="ghost-action" onClick={download} type="button">
          <Download size={16} />
          Dosya olarak indir
        </button>
      </div>
    </div>
  );
}

/** 6 haneli kod ya da yedek kod alanı. */
export function TwoFactorCodeInput({
  value,
  onChange,
  allowRecovery = false,
  autoFocus = false,
  id
}: {
  value: string;
  onChange: (value: string) => void;
  allowRecovery?: boolean;
  autoFocus?: boolean;
  id?: string;
}) {
  return (
    <input
      autoComplete="one-time-code"
      autoFocus={autoFocus}
      className="tfa-code-input"
      id={id}
      inputMode={allowRecovery ? "text" : "numeric"}
      maxLength={allowRecovery ? 11 : 7}
      onChange={(event) => onChange(allowRecovery ? event.target.value : event.target.value.replace(/[^\d\s]/g, ""))}
      placeholder={allowRecovery ? "123456 ya da yedek kod" : "123456"}
      spellCheck={false}
      type="text"
      value={value}
    />
  );
}

/** Sunucunun iki kod gönderimi arasında beklettiği süre (saniye). */
const RESEND_WAIT_SECONDS = 60;

/**
 * "Kodu yeniden gönder" düğmesi: gönderimden sonra bir dakika geri sayar. startWaiting, kodun az önce
 * (ör. girişte ya da kurulum başlarken) gönderildiği durumlarda sayacı dolu başlatır.
 */
export function ResendCodeButton({
  onSend,
  startWaiting = false,
  label = "Kodu yeniden gönder"
}: {
  onSend: () => Promise<unknown>;
  startWaiting?: boolean;
  label?: string;
}) {
  const [wait, setWait] = useState(startWaiting ? RESEND_WAIT_SECONDS : 0);
  const [sending, setSending] = useState(false);
  const [note, setNote] = useState<{ text: string; error: boolean } | null>(null);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = window.setTimeout(() => setWait((value) => value - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [wait]);

  async function send() {
    setSending(true);
    setNote(null);
    try {
      await onSend();
      setWait(RESEND_WAIT_SECONDS);
      setNote({ text: "Kod gönderildi. Gelen kutunuzu ve spam klasörünü kontrol edin.", error: false });
    } catch (sendError) {
      if (sendError instanceof ApiError && sendError.code === "TWO_FACTOR_CODE_RECENTLY_SENT") {
        setWait(RESEND_WAIT_SECONDS);
      }
      setNote({ text: sendError instanceof Error ? sendError.message : "Kod gönderilemedi.", error: true });
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="tfa-resend">
      <button className="ghost-action" disabled={sending || wait > 0} onClick={() => void send()} type="button">
        {sending ? <Loader2 className="spin" size={16} /> : <Send size={16} />}
        {wait > 0 ? `${label} (${wait} sn)` : label}
      </button>
      {note ? (
        <span className={note.error ? "tfa-resend__note tfa-resend__note--error" : "tfa-resend__note"} role="status">
          {note.text}
        </span>
      ) : null}
    </div>
  );
}

function isEmailAddress(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

type Stage = "loading" | "choose" | "totp" | "email";

/**
 * İki adımlı doğrulama kurulumu: yöntem seçimi (e-posta ya da doğrulama uygulaması) → ilk kodla onay →
 * yedek kodlar. E-posta gönderimi yapılandırılmamışsa doğrudan doğrulama uygulaması kurulur.
 * Onaydan sonra sunucu eski oturumu kapatıp yenisini verir; yenisi hemen saklanır, uygulamaya ise
 * kullanıcı yedek kodları kaydettiğini onaylayınca (onDone) bildirilir. Aksi halde sayfa değişir ve
 * kodlar bir daha gösterilemeden kaybolur.
 */
export function TwoFactorSetupFlow({
  accountLabel,
  onDone,
  doneLabel = "Devam et"
}: {
  accountLabel: string;
  onDone: (session: AuthSession) => void;
  doneLabel?: string;
}) {
  const [stage, setStage] = useState<Stage>("loading");
  const [method, setMethod] = useState<TwoFactorMethod>("email");
  const [emailAvailable, setEmailAvailable] = useState(false);
  const [address, setAddress] = useState(isEmailAddress(accountLabel) ? accountLabel : "");
  const [setup, setSetup] = useState<TwoFactorSetup | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ codes: string[]; session: AuthSession } | null>(null);
  const [saved, setSaved] = useState(false);
  const [showSecret, setShowSecret] = useState(false);

  async function startTotp() {
    setError(null);
    setCode("");
    setSubmitting(true);
    try {
      setSetup(await api.twoFactorSetup({ method: "totp" }));
      setStage("totp");
    } catch (setupError) {
      const text = setupError instanceof Error ? setupError.message : "Kurulum başlatılamadı.";
      if (stage === "loading") setLoadError(text);
      else setError(text);
    } finally {
      setSubmitting(false);
    }
  }

  useEffect(() => {
    let cancelled = false;
    api
      .twoFactorStatus()
      .then((status) => {
        if (cancelled) return;
        if (status.emailAvailable) {
          setEmailAvailable(true);
          setStage("choose");
        } else {
          void startTotp();
        }
      })
      .catch((statusError) => {
        if (!cancelled) setLoadError(statusError instanceof Error ? statusError.message : "Kurulum başlatılamadı.");
      });
    return () => {
      cancelled = true;
    };
    // Yalnızca ilk açılışta çalışır.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const qr = useMemo(() => (setup?.otpauthUrl ? qrDataUrl(setup.otpauthUrl) : null), [setup]);
  const groupedSecret = useMemo(() => setup?.secret?.replace(/(.{4})/g, "$1 ").trim() ?? "", [setup]);

  async function choose(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (method === "totp") {
      await startTotp();
      return;
    }
    setError(null);
    const target = address.trim().toLowerCase();
    if (!isEmailAddress(target)) {
      setError("Kodların gönderileceği geçerli bir e-posta adresi girin.");
      return;
    }
    setSubmitting(true);
    try {
      setSetup(await api.twoFactorSetup({ method: "email", email: target }));
      setCode("");
      setStage("email");
    } catch (setupError) {
      setError(setupError instanceof Error ? setupError.message : "Kod gönderilemedi.");
    } finally {
      setSubmitting(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    if (code.replace(/\s/g, "").length !== 6) {
      setError(stage === "email" ? "E-postanıza gelen 6 haneli kodu girin." : "Uygulamadaki 6 haneli kodu girin.");
      return;
    }
    setSubmitting(true);
    try {
      const enabled = await api.twoFactorEnable({ code });
      storeAuthSession(enabled.session);
      setResult({ codes: enabled.recoveryCodes, session: enabled.session });
    } catch (enableError) {
      setError(
        enableError instanceof ApiError && enableError.code === "INVALID_TWO_FACTOR_CODE"
          ? stage === "email"
            ? "Kod hatalı ya da süresi dolmuş. E-postanıza gelen son kodu girin."
            : "Kod hatalı ya da süresi dolmuş. Uygulamadaki güncel kodu girin."
          : enableError instanceof Error
            ? enableError.message
            : "İki adımlı doğrulama açılamadı."
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (result) {
    return (
      <div className="tfa-flow">
        <div className="form-success" role="status">
          İki adımlı doğrulama açıldı.
        </div>
        <div>
          <h3 className="tfa-flow__title">Yedek kodlarınızı saklayın</h3>
          <p className="tfa-flow__text">
            {stage === "email"
              ? "E-postanıza ulaşamadığınızda bu kodlardan biriyle giriş yapabilirsiniz."
              : "Telefonunuza ulaşamadığınızda bu kodlardan biriyle giriş yapabilirsiniz."}{" "}
            Her kod bir kez kullanılır ve bu ekran kapandıktan sonra bir daha gösterilmez.
          </p>
        </div>
        <RecoveryCodeList accountLabel={accountLabel} codes={result.codes} />
        <label className="tfa-confirm">
          <input checked={saved} onChange={(event) => setSaved(event.target.checked)} type="checkbox" />
          <span>Yedek kodlarımı güvenli bir yere kaydettim.</span>
        </label>
        <button className="primary-action tfa-flow__submit" disabled={!saved} onClick={() => onDone(result.session)} type="button">
          <ShieldCheck size={18} />
          {doneLabel}
        </button>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="form-error" role="alert">
        {loadError}
      </div>
    );
  }

  if (stage === "loading") {
    return (
      <p className="tfa-flow__loading">
        <Loader2 className="spin" size={18} /> Kurulum hazırlanıyor…
      </p>
    );
  }

  const errorBox = error ? (
    <div className="form-error" role="alert">
      {error}
    </div>
  ) : null;

  if (stage === "choose") {
    return (
      <form className="tfa-flow" noValidate onSubmit={(event) => void choose(event)}>
        <p className="tfa-flow__text">Girişte ikinci adım olarak kodu nereden almak istediğinizi seçin.</p>
        <div className="tfa-methods" role="radiogroup">
          <label className={method === "email" ? "tfa-method tfa-method--active" : "tfa-method"}>
            <input checked={method === "email"} name="tfa-method" onChange={() => setMethod("email")} type="radio" />
            <Mail size={20} />
            <span>
              <strong>E-posta ile kod</strong>
              <small>Her girişte e-posta adresinize 6 haneli bir kod göndeririz.</small>
            </span>
          </label>
          <label className={method === "totp" ? "tfa-method tfa-method--active" : "tfa-method"}>
            <input checked={method === "totp"} name="tfa-method" onChange={() => setMethod("totp")} type="radio" />
            <Smartphone size={20} />
            <span>
              <strong>Doğrulama uygulaması</strong>
              <small>Kodu telefonunuzdaki Google Authenticator ya da benzeri bir uygulama üretir.</small>
            </span>
          </label>
        </div>
        {errorBox}
        {method === "email" ? (
          <label className="field tfa-field">
            <span>Kodların gönderileceği e-posta adresi</span>
            <input
              autoComplete="email"
              className="tfa-text-input"
              inputMode="email"
              onChange={(event) => setAddress(event.target.value)}
              placeholder="ad@ornek.com"
              spellCheck={false}
              type="email"
              value={address}
            />
          </label>
        ) : null}
        <button className="primary-action tfa-flow__submit" disabled={submitting} type="submit">
          {submitting ? <Loader2 className="spin" size={18} /> : method === "email" ? <Send size={18} /> : <ShieldCheck size={18} />}
          {method === "email" ? "Kodu gönder" : "Devam et"}
        </button>
      </form>
    );
  }

  const backToChoice = emailAvailable ? (
    <button
      className="tfa-login-back"
      onClick={() => {
        setError(null);
        setCode("");
        setStage("choose");
      }}
      type="button"
    >
      Yöntemi değiştir
    </button>
  ) : null;

  if (stage === "email") {
    return (
      <form className="tfa-flow" noValidate onSubmit={(event) => void submit(event)}>
        <p className="tfa-flow__text">
          <strong>{setup?.email}</strong> adresine 6 haneli bir kod gönderdik. Kod 10 dakika geçerlidir; gelmediyse
          spam klasörüne de bakın.
        </p>
        {errorBox}
        <label className="field tfa-field">
          <span>E-postadaki kod</span>
          <TwoFactorCodeInput autoFocus onChange={setCode} value={code} />
        </label>
        <button className="primary-action tfa-flow__submit" disabled={submitting} type="submit">
          {submitting ? <Loader2 className="spin" size={18} /> : <ShieldCheck size={18} />}
          Doğrula ve aç
        </button>
        <ResendCodeButton onSend={() => api.twoFactorSendCode()} startWaiting />
        {backToChoice}
      </form>
    );
  }

  if (!setup || !qr) {
    return (
      <p className="tfa-flow__loading">
        <Loader2 className="spin" size={18} /> Kurulum hazırlanıyor…
      </p>
    );
  }

  return (
    <form className="tfa-flow" noValidate onSubmit={(event) => void submit(event)}>
      <ol className="tfa-steps">
        <li>
          Telefonunuza bir doğrulama uygulaması kurun: <strong>Google Authenticator</strong>,{" "}
          <strong>Microsoft Authenticator</strong> ya da benzeri.
        </li>
        <li>Uygulamada “hesap ekle”yi seçip aşağıdaki QR kodu okutun.</li>
        <li>Uygulamanın gösterdiği 6 haneli kodu girin.</li>
      </ol>

      <div className="tfa-qr">
        <img alt="Doğrulama uygulamasına okutulacak QR kod" height={198} src={qr} width={198} />
        <div className="tfa-qr__side">
          <p className="tfa-flow__text">QR kodu okutamıyorsanız anahtarı uygulamaya elle girin.</p>
          {showSecret ? (
            <code className="tfa-secret">{groupedSecret}</code>
          ) : (
            <button className="ghost-action" onClick={() => setShowSecret(true)} type="button">
              Anahtarı göster
            </button>
          )}
        </div>
      </div>

      {errorBox}

      <label className="field tfa-field">
        <span>Doğrulama kodu</span>
        <TwoFactorCodeInput onChange={setCode} value={code} />
      </label>
      <button className="primary-action tfa-flow__submit" disabled={submitting} type="submit">
        {submitting ? <Loader2 className="spin" size={18} /> : <ShieldCheck size={18} />}
        Doğrula ve aç
      </button>
      {backToChoice}
    </form>
  );
}
