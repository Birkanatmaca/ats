import { TeacherGradesScreen } from "@/features/teacher/grades/TeacherGradesScreen";

/** Müdür: tüm sınıfların not kalemleri (ekle, düzenle, sil) ve öğrenci notları. */
export default function PrincipalAcademic() {
  return <TeacherGradesScreen scope="principal" />;
}
