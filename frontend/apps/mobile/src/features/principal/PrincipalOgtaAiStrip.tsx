import { OgtaAiCard } from "@/features/ai/OgtaAiCard";

const PROMPTS = [
  "Bir sınıfın yoklamasını mı arıyorsun?",
  "Öğrenci mi arıyorsun?",
  "Öğretmen mi arıyorsun?",
  "Ders programına mı bakmak istiyorsun?",
  "Bugünkü devamsızlığı mı kontrol edeceksin?",
  "Hangi sınıfta eksik yoklama var?"
] as const;

/** Müdürün Genel ekranındaki ogta.ai kartı. */
export function PrincipalOgtaAiStrip() {
  return <OgtaAiCard prompts={PROMPTS} subtitle="Okul asistanın" />;
}
