import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { ChildSelector } from "@/features/guardian/ChildSelector";
import { useGuardian } from "@/features/guardian/GuardianContext";
import { StudentHero } from "@/features/student/StudentHero";

function initials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toLocaleUpperCase("tr-TR") ?? "")
    .join("");
}

type Props = {
  title: string;
  eyebrow?: string;
  /** Verilmezse seçili öğrencinin adı ve sınıfı yazılır. */
  subtitle?: string;
  /** Çocuğun baş harflerini başlığın solunda göster. */
  avatar?: boolean;
  children?: ReactNode;
};

/** Veli ekranlarının ortak başlığı: deniz yeşili kart + (birden çok çocuk varsa) çocuk seçici. */
export function GuardianHero({ title, eyebrow, subtitle, avatar, children }: Props) {
  const { selectedChild } = useGuardian();
  const childLine = selectedChild ? `${selectedChild.fullName} · ${selectedChild.className}` : undefined;

  return (
    <>
      <StudentHero
        eyebrow={eyebrow}
        leading={
          avatar && selectedChild ? (
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{initials(selectedChild.fullName)}</Text>
            </View>
          ) : undefined
        }
        subtitle={subtitle ?? childLine}
        title={title}
      >
        {children}
      </StudentHero>
      <ChildSelector />
    </>
  );
}

const styles = StyleSheet.create({
  avatar: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.18)",
    borderWidth: 2,
    borderColor: "rgba(255,255,255,0.7)"
  },
  avatarText: { color: "#ffffff", fontSize: 20, fontWeight: "700" }
});
