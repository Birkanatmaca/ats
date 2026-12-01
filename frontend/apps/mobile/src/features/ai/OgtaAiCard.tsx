import { OgtaAiGlyph } from "@/features/ai/OgtaAiGlyph";
import { ArrowUpRight } from "lucide-react-native";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useOgtaAi } from "@/features/ai/OgtaAiContext";
import { accents, colors } from "@/shared/theme/colors";



const ROTATE_MS = 30 * 60 * 1000;

function promptIndex(count: number): number {
  return Math.floor(Date.now() / ROTATE_MS) % Math.max(count, 1);
}

function usePromptRotation(count: number): number {
  const [index, setIndex] = useState(() => promptIndex(count));

  useEffect(() => {
    const sync = () => setIndex(promptIndex(count));
    const msUntilNext = ROTATE_MS - (Date.now() % ROTATE_MS);
    let interval: ReturnType<typeof setInterval> | undefined;

    const timeout = setTimeout(() => {
      sync();
      interval = setInterval(sync, ROTATE_MS);
    }, msUntilNext);

    return () => {
      clearTimeout(timeout);
      if (interval) clearInterval(interval);
    };
  }, [count]);

  return index;
}

/**
 * ogta.ai kısayolu: beyaz kart, lacivert simge. Öne çıkan soru büyük yazılır,
 * altında iki öneri daha ve yazma satırı durur; hepsi asistanı o soruyla açar.
 */
export function OgtaAiCard({ prompts, subtitle }: { prompts: readonly string[]; subtitle: string }) {
  const { open } = useOgtaAi();
  const index = usePromptRotation(prompts.length) % prompts.length;
  const prompt = prompts[index];
  const more = [prompts[(index + 1) % prompts.length], prompts[(index + 2) % prompts.length]];

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <View style={styles.glyph}>
          <OgtaAiGlyph color="#ffffff" size={18} />
        </View>
        <View style={styles.headCopy}>
          <Text style={styles.brand}>ogta.ai</Text>
          <Text style={styles.subtitle}>{subtitle}</Text>
        </View>
      </View>

      <Pressable
        accessibilityHint="ogta.ai eğitim asistanını bu soruyla açar"
        accessibilityLabel={prompt}
        accessibilityRole="button"
        onPress={() => open(prompt)}
        style={({ pressed }) => [pressed && styles.pressed]}
      >
        <View style={styles.promptRow}>
          <View style={styles.promptBar} />
          <Text style={styles.prompt}>{prompt}</Text>
        </View>
      </Pressable>

      <View style={styles.chips}>
        {more.map((item, index) => (
          <Pressable
            key={item}
            accessibilityLabel={item}
            accessibilityRole="button"
            onPress={() => open(item)}
            style={({ pressed }) => [styles.chip, pressed && styles.pressed]}
          >
            <View style={[styles.chipDot, { backgroundColor: (index === 0 ? accents.green : accents.violet).fg }]} />
            <Text numberOfLines={1} style={styles.chipText}>
              {item}
            </Text>
          </Pressable>
        ))}
      </View>

      <Pressable
        accessibilityHint="ogta.ai eğitim asistanını açar"
        accessibilityLabel="Asistana soru yaz"
        accessibilityRole="button"
        onPress={() => open()}
        style={({ pressed }) => [styles.input, pressed && styles.pressed]}
      >
        <Text numberOfLines={1} style={styles.inputPlaceholder}>
          Sorunu yaz, birlikte çözelim…
        </Text>
        <View style={styles.send}>
          <ArrowUpRight color="#ffffff" size={17} strokeWidth={2.4} />
        </View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 18,
    gap: 14
  },
  head: { flexDirection: "row", alignItems: "center", gap: 12 },
  glyph: {
    width: 40,
    height: 40,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#172554"
  },
  headCopy: { flex: 1 },
  brand: { fontSize: 17, fontWeight: "600", color: colors.text, letterSpacing: -0.2 },
  subtitle: { fontSize: 12.5, color: colors.textMuted, marginTop: 1 },
  promptRow: { flexDirection: "row", gap: 12 },
  promptBar: { width: 3, borderRadius: 2, backgroundColor: "#fc3e1e" },
  prompt: { flex: 1, fontSize: 19, lineHeight: 26, fontWeight: "600", color: colors.text, letterSpacing: -0.3 },
  chips: { gap: 8 },
  chip: {
    alignSelf: "flex-start",
    maxWidth: "100%",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border
  },
  chipDot: { width: 7, height: 7, borderRadius: 4 },
  chipText: { flexShrink: 1, fontSize: 13, fontWeight: "500", color: colors.textSecondary },
  input: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 50,
    paddingLeft: 16,
    paddingRight: 7,
    borderRadius: 16,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border
  },
  inputPlaceholder: { flex: 1, fontSize: 14, color: colors.textMuted },
  send: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.primary
  },
  pressed: { opacity: 0.6 }
});
