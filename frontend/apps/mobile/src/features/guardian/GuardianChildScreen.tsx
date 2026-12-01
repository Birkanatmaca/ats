import { BadgeCheck, GraduationCap, Hash, HeartHandshake, type LucideIcon } from "lucide-react-native";
import { StyleSheet, Text, View } from "react-native";
import { GuardianAcademicReportCard } from "@/features/guardian/GuardianAcademicReportCard";
import { GuardianBillingCard } from "@/features/guardian/GuardianBillingCard";
import { useGuardian } from "@/features/guardian/GuardianContext";
import { GuardianHero } from "@/features/guardian/GuardianHero";
import { GuardianLifeCard } from "@/features/guardian/GuardianLifeCard";
import { GuardianServiceCard } from "@/features/guardian/GuardianServiceCard";
import { useSuspendedModules } from "@/shared/modules/suspendedModules";
import { colors, radius, roleColors } from "@/shared/theme/colors";
import { EmptyState } from "@/shared/ui/EmptyState";
import { Screen } from "@/shared/ui/Screen";
import { useResponsiveLayout } from "@/shared/ui/useResponsiveLayout";

function InfoTile({ icon: Icon, label, value }: { icon: LucideIcon; label: string; value: string }) {
  return (
    <View style={styles.tile}>
      <View style={styles.tileIcon}>
        <Icon color={roleColors.guardian.main} size={17} strokeWidth={2.2} />
      </View>
      <View style={styles.tileCopy}>
        <Text style={styles.tileLabel}>{label}</Text>
        <Text numberOfLines={1} style={styles.tileValue}>
          {value}
        </Text>
      </View>
    </View>
  );
}

export function GuardianChildScreen() {
  const suspended = useSuspendedModules();
  const { selectedChild } = useGuardian();
  const { isTablet, columnWidth } = useResponsiveLayout();
  const half = isTablet ? { width: columnWidth } : ({ width: "100%" } as const);

  return (
    <Screen topInsetExtra={6}>
      <GuardianHero
        avatar
        eyebrow="Öğrencim"
        subtitle={selectedChild ? `${selectedChild.className} sınıfı` : "Öğrenci bulunamadı"}
        title={selectedChild?.fullName ?? "Öğrencim"}
      />
      {selectedChild ? (
        <>
          <View style={styles.tiles}>
            <InfoTile icon={GraduationCap} label="Sınıf" value={selectedChild.className} />
            <InfoTile icon={Hash} label="Okul numarası" value={selectedChild.schoolNumber} />
            {selectedChild.relation ? <InfoTile icon={HeartHandshake} label="Yakınlık" value={selectedChild.relation} /> : null}
            <InfoTile icon={BadgeCheck} label="Durum" value="Kayıtlı öğrenci" />
          </View>
          <View style={styles.grid}>
            <View style={half}>
              <GuardianAcademicReportCard studentId={selectedChild.id} />
            </View>
            <View style={half}>
              <GuardianBillingCard studentId={selectedChild.id} />
            </View>
            <View style={half}>
              <GuardianLifeCard studentId={selectedChild.id} />
            </View>
            {suspended.transport ? null : (
              <View style={half}>
                <GuardianServiceCard studentId={selectedChild.id} />
              </View>
            )}
          </View>
        </>
      ) : (
        <EmptyState
          message="Çocuğunuzu görebilmek için okul yönetiminin hesabınızı öğrenciyle eşleştirmesi gerekir."
          title="Bu hesaba bağlı öğrenci yok"
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  tiles: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  tile: {
    flexGrow: 1,
    flexBasis: 150,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 60,
    paddingHorizontal: 12,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border
  },
  tileIcon: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: roleColors.guardian.soft
  },
  tileCopy: { flex: 1, minWidth: 0 },
  tileLabel: { fontSize: 11.5, fontWeight: "500", color: colors.textMuted },
  tileValue: { fontSize: 15, fontWeight: "600", color: colors.text },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 12, alignItems: "flex-start" }
});
