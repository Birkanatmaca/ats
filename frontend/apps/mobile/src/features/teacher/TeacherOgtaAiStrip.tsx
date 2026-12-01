import { OgtaAiCard } from "@/features/ai/OgtaAiCard";

const PROMPTS = [
  "Bugünkü derslerimi özetler misin?",
  "Yoklama almam gereken ders hangisi?",
  "Sınıfımda dikkat çeken öğrenci var mı?",
  "Gözlem notu yazmama yardım et",
  "Bu hafta hangi öğrenciye not girmeliyim?",
  "Devamsızlık eğilimi olan öğrenciler kim?"
] as const;

/** Öğretmenin Genel ekranındaki ogta.ai kartı. */
export function TeacherOgtaAiStrip() {
  return <OgtaAiCard prompts={PROMPTS} subtitle="Sınıf asistanın" />;
}
