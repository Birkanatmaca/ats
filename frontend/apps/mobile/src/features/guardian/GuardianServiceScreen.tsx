import { useGuardian } from "@/features/guardian/GuardianContext";
import { GuardianPage } from "@/features/guardian/GuardianPage";
import { GuardianServiceCard } from "@/features/guardian/GuardianServiceCard";
import { useSuspendedModules } from "@/shared/modules/suspendedModules";
import { EmptyState } from "@/shared/ui/EmptyState";

export function GuardianServiceScreen() {
  const { selectedChild } = useGuardian();
  const suspended = useSuspendedModules();

  return (
    <GuardianPage title="Servis">
      {suspended.transport ? (
        // Menüde gizlenir; bildirimden ya da eski bir bağlantıdan gelinirse sayfa boş kalmasın.
        <EmptyState message="Okulunuz için servis takibi şu an kullanılamıyor." title="Servis bölümü kapalı" />
      ) : selectedChild ? (
        <GuardianServiceCard standalone studentId={selectedChild.id} />
      ) : null}
    </GuardianPage>
  );
}
