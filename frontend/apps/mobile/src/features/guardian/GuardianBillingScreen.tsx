import { GuardianBillingCard } from "@/features/guardian/GuardianBillingCard";
import { useGuardian } from "@/features/guardian/GuardianContext";
import { GuardianPage } from "@/features/guardian/GuardianPage";

export function GuardianBillingScreen() {
  const { selectedChild } = useGuardian();

  return (
    <GuardianPage title="Tahsilat">{selectedChild ? <GuardianBillingCard standalone studentId={selectedChild.id} /> : null}</GuardianPage>
  );
}
