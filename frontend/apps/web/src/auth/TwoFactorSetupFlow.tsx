import { Check, Copy, Download, Loader2, ShieldCheck } from "lucide-react";
import qrcode from "qrcode-generator";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import type { AuthSession, TwoFactorSetup } from "../lib/api";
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

/**
 * İki adımlı doğrulama kurulumu: QR kod → ilk kodla onay → yedek kodlar.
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
  const [setup, setSetup] = useState<TwoFactorSetup | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ codes: string[]; session: AuthSession } | null>(null);
  const [saved, setSaved] = useState(false);
  const [showSecret, setShowSecret] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api
      .twoFactorSetup()
      .then((data) => {
        if (!cancelled) setSetup(data);
      })
      .catch((setupError) => {
        if (!cancelled) setLoadError(setupError instanceof Error ? setupError.message : "Kurulum başlatılamadı.");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const qr = useMemo(() => (setup ? qrDataUrl(setup.otpauthUrl) : null), [setup]);
  const groupedSecret = useMemo(() => setup?.secret.replace(/(.{4})/g, "$1 ").trim() ?? "", [setup]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    if (code.replace(/\s/g, "").length !== 6) {
      setError("Uygulamadaki 6 haneli kodu girin.");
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
          ? "Kod hatalı ya da süresi dolmuş. Uygulamadaki güncel kodu girin."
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
            Telefonunuza ulaşamadığınızda bu kodlardan biriyle giriş yapabilirsiniz. Her kod bir kez kullanılır ve
            bu ekran kapandıktan sonra bir daha gösterilmez.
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

      {error ? (
        <div className="form-error" role="alert">
          {error}
        </div>
      ) : null}

      <label className="field tfa-field">
        <span>Doğrulama kodu</span>
        <TwoFactorCodeInput onChange={setCode} value={code} />
      </label>
      <button className="primary-action tfa-flow__submit" disabled={submitting} type="submit">
        {submitting ? <Loader2 className="spin" size={18} /> : <ShieldCheck size={18} />}
        Doğrula ve aç
      </button>
    </form>
  );
}
