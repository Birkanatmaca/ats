import { CheckCircle2, Copy, KeyRound, Loader2 } from "lucide-react";
import type { FormEvent } from "react";
import { useEffect, useState } from "react";
import { api, type StudentAccount, type StudentAccountCredential } from "../../../lib/api";
import "./StudentAccountCard.css";

/** Müdürün bir öğrenci kaydına giriş hesabı (öğrenci rolü) açtığı kart. */
export function StudentAccountCard({ studentId, studentName }: { studentId: string; studentName: string }) {
  const [account, setAccount] = useState<StudentAccount | null>(null);
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [credential, setCredential] = useState<StudentAccountCredential | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setCredential(null);
    setError(null);
    api
      .principalStudentAccounts()
      .then((accounts) => {
        if (!cancelled) setAccount(accounts.find((item) => item.studentId === studentId) ?? null);
      })
      .catch(() => {
        if (!cancelled) setError("Hesap durumu okunamadı.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [studentId]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const value = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
      setError("Geçerli bir e-posta adresi girin.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const created = await api.createStudentAccount(studentId, value);
      setCredential(created);
      setAccount({ studentId, userId: created.userId, email: created.email, status: "first_login" });
      setEmail("");
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : "Hesap oluşturulamadı.");
    } finally {
      setBusy(false);
    }
  }

  async function copyCredential() {
    if (!credential) return;
    try {
      await navigator.clipboard.writeText(`E-posta: ${credential.email}\nGeçici şifre: ${credential.temporaryPassword}`);
      setCopied(true);
    } catch {
      setError("Panoya kopyalanamadı; bilgileri elle not alın.");
    }
  }

  return (
    <article className="psd-card student-account-card">
      <div className="psd-card-head">
        <span>Öğrenci girişi</span>
        <h2>Giriş hesabı</h2>
        <small>Öğrenci telefon, tablet veya bilgisayardan kendi hesabıyla girer; ödevlerini teslim eder, programını ve notlarını görür.</small>
      </div>

      {loading ? (
        <p className="student-account-muted">
          <Loader2 className="spin" size={15} /> Hesap durumu kontrol ediliyor
        </p>
      ) : credential ? (
        <div className="student-account-credential" role="status">
          <strong>
            <CheckCircle2 size={16} /> Hesap oluşturuldu
          </strong>
          <dl>
            <dt>E-posta</dt>
            <dd>{credential.email}</dd>
            <dt>Geçici şifre</dt>
            <dd>
              <code>{credential.temporaryPassword}</code>
            </dd>
          </dl>
          <p>Bu şifre yalnızca şimdi gösterilir. Öğrenci ilk girişte kendi şifresini belirler.</p>
          <button type="button" className="ghost-action small-action" onClick={() => void copyCredential()}>
            <Copy size={15} />
            {copied ? "Kopyalandı" : "Giriş bilgilerini kopyala"}
          </button>
        </div>
      ) : account ? (
        <div className="student-account-existing">
          <CheckCircle2 size={18} />
          <div>
            <strong>{account.email}</strong>
            <span>{account.status === "first_login" ? "İlk giriş bekleniyor" : account.status === "passive" ? "Hesap pasif" : "Hesap aktif"}</span>
          </div>
        </div>
      ) : (
        <form className="student-account-form" onSubmit={(event) => void submit(event)}>
          <label htmlFor="student-account-email">{studentName} için giriş e-postası</label>
          <div>
            <input
              id="student-account-email"
              type="email"
              inputMode="email"
              autoComplete="off"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="ogrenci@okul.k12.tr"
            />
            <button type="submit" className="primary-action small-action" disabled={busy}>
              {busy ? <Loader2 className="spin" size={15} /> : <KeyRound size={15} />}
              Hesap oluştur
            </button>
          </div>
        </form>
      )}
      {error ? (
        <p className="student-account-error" role="alert">
          {error}
        </p>
      ) : null}
    </article>
  );
}
