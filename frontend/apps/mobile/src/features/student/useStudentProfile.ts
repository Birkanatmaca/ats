import { useQuery } from "@tanstack/react-query";
import { api } from "@/shared/api/client";
import { queryKeys } from "@/shared/api/queryKeys";

/** Oturumdaki öğrencinin sınıf/numara bilgisi. Kimlik backend tarafında oturumdan çözülür. */
export function useStudentProfile() {
  return useQuery({ queryKey: queryKeys.studentMe, queryFn: () => api.studentMe(), staleTime: 5 * 60_000 });
}
