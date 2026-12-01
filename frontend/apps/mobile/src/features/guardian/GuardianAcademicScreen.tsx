import { GuardianAcademicReportCard } from "@/features/guardian/GuardianAcademicReportCard";
import { useGuardian } from "@/features/guardian/GuardianContext";
import { GuardianHero } from "@/features/guardian/GuardianHero";
import { EmptyState } from "@/shared/ui/EmptyState";
import { Screen } from "@/shared/ui/Screen";

export function GuardianAcademicScreen() {
  const { selectedChild } = useGuardian();

  return (
    <Screen contentMaxWidth={760} topInsetExtra={6}>
      <GuardianHero title="Akademik durum" />
      {selectedChild ? (
        <GuardianAcademicReportCard studentId={selectedChild.id} />
      ) : (
        <EmptyState message="Bu hesaba bağlı öğrenci bulunamadı." title="Öğrenci yok" />
      )}
    </Screen>
  );
}
