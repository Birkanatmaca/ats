import { MessageCircleMore } from "lucide-react-native";

/** ogta.ai simgesi: tek yerden yönetilir (konuşma balonu). */
export function OgtaAiGlyph({ color = "#bfd3ff", size = 16, strokeWidth = 2.2 }: { color?: string; size?: number; strokeWidth?: number }) {
  return <MessageCircleMore color={color} size={size} strokeWidth={strokeWidth} />;
}
