import { useQuery } from "@tanstack/react-query";
import { api } from "@/shared/api/client";
import { queryKeys } from "@/shared/api/queryKeys";
import type { Lesson } from "@/shared/api/types";

/**
 * Not ekranlarını kimin kullandığı. Öğretmen yalnızca kendi derslerini ve öğrencilerini görür;
 * müdür yayındaki ders programındaki tüm sınıf-ders çiftlerini ve okulun tüm öğrencilerini görür.
 */
export type GradeScope = "teacher" | "principal";

export type GradeStudent = { id: string; classId: string; schoolNumber: string; firstName: string; lastName: string };

export function useGradeScope(scope: GradeScope) {
  const lessonsQ = useQuery<Lesson[]>({
    queryKey: scope === "teacher" ? queryKeys.teacherCalendar : [...queryKeys.schedule, "lessons"],
    queryFn: async () => (scope === "teacher" ? api.teacherCalendar() : ((await api.scheduleOptional())?.lessons ?? []))
  });
  const studentsQ = useQuery<GradeStudent[]>({
    queryKey: scope === "teacher" ? queryKeys.teacherStudents : ["principal.gradeStudents"],
    queryFn: async () => (scope === "teacher" ? api.teacherStudents() : api.listStudents())
  });
  return { lessonsQ, studentsQ };
}
