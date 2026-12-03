import { GuardianAcademicReportCard } from "@/features/guardian/GuardianAcademicReportCard";
import { useGuardian } from "@/features/guardian/GuardianContext";
import { GuardianPage } from "@/features/guardian/GuardianPage";

export function GuardianAcademicScreen() {
  const { selectedChild } = useGuardian();

  return (
    <GuardianPage title="Akademik durum">
      {selectedChild ? <GuardianAcademicReportCard standalone studentId={selectedChild.id} /> : null}
    </GuardianPage>
  );
}
