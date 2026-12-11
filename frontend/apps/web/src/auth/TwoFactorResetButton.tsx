import { Loader2, ShieldOff } from "lucide-react";
import { useState } from "react";
import { api } from "../lib/api";

/**
 * Telefonunu kaybeden kullanıcının iki adımlı doğrulamasını sıfırlar. Kullanıcının açık oturumları
 * kapanır; rolü için zorunluysa bir sonraki girişinde yeniden kurması istenir.
 */
export function TwoFactorResetButton({
  userId,
  userName,
  className = "ghost-action",
  onResult
}: {
  userId: string;
  userName: string;
  className?: string;
  onResult: (result: { ok: boolean; message: string }) => void;
}) {
  const [busy, setBusy] = useState(false);

  async function reset() {
    const confirmed = window.confirm(
      `${userName} için iki adımlı doğrulama sıfırlanacak ve açık oturumları kapatılacak. Kullanıcı şifresiyle giriş yapıp gerekirse yeniden kuracak. Devam edilsin mi?`
    );
    if (!confirmed) {
      return;
    }
    setBusy(true);
    try {
      await api.resetUserTwoFactor(userId);
      onResult({ ok: true, message: `${userName} için iki adımlı doğrulama sıfırlandı.` });
    } catch (resetError) {
      onResult({
        ok: false,
        message: resetError instanceof Error ? resetError.message : "İki adımlı doğrulama sıfırlanamadı."
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <button className={className} disabled={busy} onClick={() => void reset()} type="button">
      {busy ? <Loader2 className="spin" size={16} /> : <ShieldOff size={16} />}
      İki adımlı doğrulamayı sıfırla
    </button>
  );
}
