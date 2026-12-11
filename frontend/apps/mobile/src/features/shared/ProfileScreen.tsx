import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import {
  Bell,
  Building2,
  Camera,
  ChevronRight,
  ImageIcon,
  LogOut,
  Mail,
  Phone,
  Shield,
  Trash2,
  UserRound
} from "lucide-react-native";
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, View } from "react-native";
import { Alert } from "@/shared/ui/alert";
import { api } from "@/shared/api/client";
import { queryKeys } from "@/shared/api/queryKeys";
import { useAuth } from "@/shared/auth/AuthContext";
import { resolveMobileShell, roleLabels } from "@/shared/auth/roleRoutes";
import { countPendingOfflineDrafts, clearOfflineQueueForSession } from "@/features/teacher/offline/storage";
import { colors, roleColors } from "@/shared/theme/colors";
import { ProfileSecurityCard } from "@/features/shared/ProfileSecurityCard";
import { TwoFactorCard } from "@/features/shared/TwoFactorCard";
import { ErrorState } from "@/shared/ui/ErrorState";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import { PageSheet } from "@/shared/ui/PageSheet";
import { platformShadow } from "@/shared/ui/platformShadow";
import { pickProfileAvatarFromCamera, pickProfileAvatarFromLibrary } from "@/shared/utils/pickProfileAvatar";
import { themed } from "@/shared/theme/dynamic";

function profileInitials(fullName: string) {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase();
}

/** Profil başlığı her rolde marka mavisidir. */
function heroColorForRole(_role?: string) {
  return colors.primary;
}

function statusLabel(status: string) {
  if (status === "active") return "Aktif hesap";
  if (status === "passive") return "Pasif hesap";
  return status;
}

function statusTone(status: string) {
  if (status === "active") return { bg: themed("#ecfdf5", "rgba(16, 185, 129, 0.14)"), border: themed("#a7f3d0", "rgba(16, 185, 129, 0.4)"), text: themed("#047857", "#6ee7b7") };
  return { bg: themed("#fef2f2", "rgba(239, 68, 68, 0.14)"), border: themed("#fecaca", "rgba(239, 68, 68, 0.4)"), text: themed("#b91c1c", "#fca5a5") };
}

export function ProfileScreen() {
  const router = useRouter();
  const { session, signIn, signOut } = useAuth();
  const queryClient = useQueryClient();

  const profileQ = useQuery({ queryKey: queryKeys.profile, queryFn: () => api.profile() });
  const tenantQ = useQuery({ queryKey: queryKeys.tenant, queryFn: () => api.tenant() });
  const avatarMut = useMutation({
    mutationFn: (avatarUrl: string | null) => api.updateProfile({ avatarUrl }),
    onSuccess: async (profile) => {
      if (session) {
        await signIn({
          ...session,
          principal: { ...session.principal, name: profile.fullName, email: profile.email }
        });
      }
      void queryClient.invalidateQueries({ queryKey: queryKeys.profile });
    }
  });

  const refreshing = profileQ.isRefetching || tenantQ.isRefetching;
  const onRefresh = () => {
    void profileQ.refetch();
    void tenantQ.refetch();
  };

  const uploadAvatar = async (pick: () => Promise<string | null>, fallbackMessage: string) => {
    try {
      const dataUrl = await pick();
      if (!dataUrl) return;
      avatarMut.mutate(dataUrl);
    } catch (error) {
      Alert.alert("Hata", error instanceof Error ? error.message : fallbackMessage);
    }
  };

  const handleRemoveAvatar = () => {
    Alert.alert("Fotoğrafı kaldır", "Profil fotoğrafınız silinecek.", [
      { text: "Vazgeç", style: "cancel" },
      { text: "Kaldır", style: "destructive", onPress: () => avatarMut.mutate(null) }
    ]);
  };

  if (profileQ.isLoading) {
    return (
      <PageSheet layout="stack" title="Profil">
        <LoadingBlock />
      </PageSheet>
    );
  }

  if (profileQ.isError) {
    return (
      <PageSheet layout="stack" title="Profil">
        <ErrorState message={profileQ.error.message} onRetry={() => void profileQ.refetch()} />
      </PageSheet>
    );
  }

  const profile = profileQ.data;
  const role = session?.principal.role ?? profile?.role;
  const heroColor = heroColorForRole(role);
  const pill = statusTone(profile?.status ?? "active");
  const avatarUrl = profile?.avatarUrl?.trim();
  const shell = role ? resolveMobileShell(role) : null;
  const settingsRoute =
    shell && shell !== "driver" && shell !== "super_admin_blocked" ? `/(app)/${shell}/notification-settings` : null;

  return (
    <PageSheet
      header={
        profile ? (
          <View style={styles.heroTop}>
            <View style={styles.avatarWrap}>
              <View style={styles.avatarRing}>
                {avatarUrl ? (
                  <Image accessibilityLabel={profile.fullName} source={{ uri: avatarUrl }} style={styles.heroAvatarImage} />
                ) : (
                  <Text style={styles.avatarText}>{profileInitials(profile.fullName)}</Text>
                )}
              </View>
            </View>
            <View style={styles.heroCopy}>
              <Text style={styles.heroName}>{profile.fullName}</Text>
              <Text style={styles.heroRole}>{role ? roleLabels[role] : "Kullanıcı"}</Text>
              <View style={[styles.statusPill, { backgroundColor: pill.bg, borderColor: pill.border }]}>
                <Shield color={pill.text} size={12} strokeWidth={2.4} />
                <Text style={[styles.statusPillText, { color: pill.text }]}>{statusLabel(profile.status)}</Text>
              </View>
            </View>
          </View>
        ) : undefined
      }
      layout="stack"
      refreshing={refreshing}
      title="Profil"
      onRefresh={onRefresh}
    >

      {profile ? (
        <>
          <View style={styles.sectionCard}>
            <View style={styles.sectionHead}>
              <UserRound color={colors.accent} size={16} strokeWidth={2.2} />
              <Text style={styles.sectionTitle}>Hesap bilgileri</Text>
            </View>

            <View style={styles.photoBlock}>
              <View style={styles.photoPreviewWrap}>
                {avatarUrl ? (
                  <Image accessibilityLabel={profile.fullName} source={{ uri: avatarUrl }} style={styles.photoPreview} />
                ) : (
                  <View style={[styles.photoFallback, { backgroundColor: heroColor }]}>
                    <Text style={styles.photoFallbackText}>{profileInitials(profile.fullName)}</Text>
                  </View>
                )}
                {avatarMut.isPending ? (
                  <View style={styles.photoLoading}>
                    <ActivityIndicator color="#fff" size="small" />
                  </View>
                ) : null}
              </View>

              <View style={styles.photoCopy}>
                <Text style={styles.photoTitle}>Profil fotoğrafı</Text>
                <Text style={styles.photoHint}>PNG, JPEG veya WebP. En fazla ~900 KB.</Text>
                <View style={styles.photoActions}>
                  <Pressable
                    disabled={avatarMut.isPending}
                    onPress={() => void uploadAvatar(pickProfileAvatarFromLibrary, "Fotoğraf seçilemedi.")}
                    style={({ pressed }) => [styles.photoBtn, styles.photoBtnPrimary, pressed && styles.photoBtnPressed]}
                  >
                    <ImageIcon color="#fff" size={15} strokeWidth={2.2} />
                    <Text style={styles.photoBtnPrimaryText}>Fotoğraf seç</Text>
                  </Pressable>
                  <Pressable
                    disabled={avatarMut.isPending}
                    onPress={() => void uploadAvatar(pickProfileAvatarFromCamera, "Fotoğraf çekilemedi.")}
                    style={({ pressed }) => [styles.photoBtn, styles.photoBtnSecondary, pressed && styles.photoBtnPressed]}
                  >
                    <Camera color={colors.accent} size={15} strokeWidth={2.2} />
                    <Text style={styles.photoBtnSecondaryText}>Fotoğraf çek</Text>
                  </Pressable>
                  {avatarUrl ? (
                    <Pressable
                      disabled={avatarMut.isPending}
                      onPress={handleRemoveAvatar}
                      style={({ pressed }) => [styles.photoBtn, styles.photoBtnGhost, pressed && styles.photoBtnPressed]}
                    >
                      <Trash2 color={colors.danger} size={15} strokeWidth={2.2} />
                      <Text style={styles.photoBtnGhostText}>Kaldır</Text>
                    </Pressable>
                  ) : null}
                </View>
                {avatarMut.isError ? <Text style={styles.errorText}>{avatarMut.error.message}</Text> : null}
              </View>
            </View>

            <View style={styles.infoGrid}>
              <InfoTile icon={Mail} label="E-posta" value={profile.email} />
              <InfoTile icon={Phone} label="Telefon" value={profile.phone?.trim() || "Belirtilmedi"} />
              <InfoTile icon={Shield} label="Rol" value={role ? roleLabels[role] : "—"} />
              {tenantQ.data ? <InfoTile icon={Building2} label="Kurum" value={tenantQ.data.name} /> : null}
            </View>
            {role === "student" ? (
              <Text style={styles.photoHint}>Ad ve e-posta bilgilerinizi okul yönetimi günceller.</Text>
            ) : null}
          </View>

          {settingsRoute ? (
            <Pressable
              accessibilityHint="Cihaz izni ve bildirim türleri"
              accessibilityRole="button"
              onPress={() => router.push(settingsRoute as never)}
              style={({ pressed }) => [styles.sectionCard, styles.linkCard, pressed && styles.photoBtnPressed]}
            >
              <View style={styles.linkIcon}>
                <Bell color={colors.accent} size={18} strokeWidth={2.2} />
              </View>
              <View style={styles.linkCopy}>
                <Text style={styles.sectionTitle}>Bildirim ayarları</Text>
                <Text style={styles.linkText}>Cihaz izni ve hangi bildirimleri alacağınız</Text>
              </View>
              <ChevronRight color={colors.textMuted} size={18} strokeWidth={2} />
            </Pressable>
          ) : null}

          <TwoFactorCard />
          <ProfileSecurityCard />

          <View style={styles.logoutCard}>
            <Pressable
              accessibilityLabel="Çıkış yap"
              accessibilityRole="button"
              onPress={() => {
                void (async () => {
                  const pending = await countPendingOfflineDrafts(session);
                  if (pending > 0) {
                    Alert.alert(
                      "Bekleyen yoklama",
                      `${pending} yoklama henüz senkronize edilmedi. Çıkış yaparsanız bu cihazdaki bekleyen kayıtlar silinir.`,
                      [
                        { text: "İptal", style: "cancel" },
                        {
                          text: "Çıkış yap",
                          style: "destructive",
                          onPress: () => {
                            void clearOfflineQueueForSession(session).then(() =>
                              signOut().then(() => router.replace("/(auth)/login"))
                            );
                          }
                        }
                      ]
                    );
                    return;
                  }
                  await signOut();
                  router.replace("/(auth)/login");
                })();
              }}
              style={({ pressed }) => [styles.logoutBtn, pressed && styles.logoutBtnPressed]}
            >
              <View style={styles.logoutIconWrap}>
                <LogOut color={colors.danger} size={18} strokeWidth={2.2} />
              </View>
              <View style={styles.logoutCopy}>
                <Text style={styles.logoutTitle}>Çıkış yap</Text>
                <Text style={styles.logoutHint}>Yalnızca bu cihazdaki oturum kapanır</Text>
              </View>
            </Pressable>
          </View>
        </>
      ) : null}
    </PageSheet>
  );
}

function InfoTile({ icon: Icon, label, value }: { icon: typeof Mail; label: string; value: string }) {
  return (
    <View style={styles.infoTile}>
      <View style={styles.infoTileIcon}>
        <Icon color={colors.accent} size={15} strokeWidth={2.2} />
      </View>
      <Text style={styles.infoTileLabel}>{label}</Text>
      <Text numberOfLines={2} style={styles.infoTileValue}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  heroShell: { marginBottom: 12 },
  hero: {
    borderRadius: 22,
    padding: 18,
    overflow: "hidden",
    gap: 12
  },
  heroBlob: { position: "absolute", borderRadius: 999 },
  heroBlobLight: { width: 130, height: 130, backgroundColor: "rgba(255,255,255,0.16)", top: -34, right: -20 },
  heroBlobSoft: { width: 90, height: 90, backgroundColor: "rgba(255,255,255,0.1)", bottom: -24, left: -12 },
  heroTop: { flexDirection: "row", alignItems: "center", gap: 14 },
  avatarWrap: { alignItems: "center" },
  avatarRing: {
    width: 78,
    height: 78,
    borderRadius: 24,
    backgroundColor: "rgba(255,255,255,0.22)",
    borderWidth: 2,
    borderColor: "rgba(255,255,255,0.45)",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden"
  },
  heroAvatarImage: { width: "100%", height: "100%" },
  avatarText: { color: "#fff", fontSize: 26, fontWeight: "600", letterSpacing: -0.5 },
  heroCopy: { flex: 1, gap: 6 },
  heroName: { fontSize: 22, fontWeight: "600", color: "#fff", letterSpacing: -0.3 },
  heroRole: { fontSize: 14, color: "rgba(255,255,255,0.88)", fontWeight: "500" },
  statusPill: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 5
  },
  statusPillText: { fontSize: 11, fontWeight: "600" },
  sectionCard: {
    backgroundColor: colors.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
    gap: 12,
    marginBottom: 12
  },
  sectionHead: { flexDirection: "row", alignItems: "center", gap: 8 },
  sectionTitle: { fontSize: 15, fontWeight: "600", color: colors.text },
  linkCard: { flexDirection: "row", alignItems: "center", gap: 12 },
  linkIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.accentLight
  },
  linkCopy: { flex: 1, gap: 2 },
  linkText: { fontSize: 13, color: colors.textMuted },
  photoBlock: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    backgroundColor: colors.background,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12
  },
  photoPreviewWrap: {
    width: 72,
    height: 72,
    borderRadius: 20,
    overflow: "hidden",
    position: "relative"
  },
  photoPreview: { width: "100%", height: "100%" },
  photoFallback: {
    width: "100%",
    height: "100%",
    alignItems: "center",
    justifyContent: "center"
  },
  photoFallbackText: { color: "#fff", fontSize: 22, fontWeight: "600" },
  photoLoading: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(0,0,0,0.45)",
    alignItems: "center",
    justifyContent: "center"
  },
  photoCopy: { flex: 1, gap: 6 },
  photoTitle: { fontSize: 14, fontWeight: "600", color: colors.text },
  photoHint: { fontSize: 12, lineHeight: 17, color: colors.textMuted, fontWeight: "400" },
  photoActions: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 2 },
  photoBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8
  },
  photoBtnPrimary: { backgroundColor: colors.accent },
  photoBtnSecondary: {
    backgroundColor: colors.accentLight,
    borderWidth: 1,
    borderColor: colors.border
  },
  photoBtnGhost: {
    backgroundColor: themed("#fef2f2", "rgba(239, 68, 68, 0.14)"),
    borderWidth: 1,
    borderColor: themed("#fecaca", "rgba(239, 68, 68, 0.4)")
  },
  photoBtnPressed: { opacity: 0.88 },
  photoBtnPrimaryText: { color: "#fff", fontSize: 12, fontWeight: "600" },
  photoBtnSecondaryText: { color: colors.accent, fontSize: 12, fontWeight: "600" },
  photoBtnGhostText: { color: colors.danger, fontSize: 12, fontWeight: "600" },
  infoGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  infoTile: {
    width: "48%",
    flexGrow: 1,
    minWidth: "46%",
    backgroundColor: colors.background,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12,
    gap: 6
  },
  infoTileIcon: {
    width: 28,
    height: 28,
    borderRadius: 10,
    backgroundColor: colors.accentLight,
    alignItems: "center",
    justifyContent: "center"
  },
  infoTileLabel: { fontSize: 11, fontWeight: "600", color: colors.textMuted, textTransform: "uppercase", letterSpacing: 0.3 },
  infoTileValue: { fontSize: 14, fontWeight: "600", color: colors.text, lineHeight: 18 },
  errorText: { fontSize: 13, color: colors.danger, fontWeight: "600" },
  logoutCard: {
    backgroundColor: colors.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden",
    marginBottom: 8
  },
  logoutBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14
  },
  logoutBtnPressed: { backgroundColor: themed("#fff5f5", "rgba(239, 68, 68, 0.14)") },
  logoutIconWrap: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: themed("#fef2f2", "rgba(239, 68, 68, 0.14)"),
    alignItems: "center",
    justifyContent: "center"
  },
  logoutCopy: { flex: 1, gap: 2 },
  logoutTitle: { fontSize: 15, fontWeight: "600", color: colors.danger },
  logoutHint: { fontSize: 12, color: colors.textMuted, fontWeight: "400" }
});
