import { ArrowUp, ChevronDown, ChevronLeft, ChevronRight, History, RotateCcw, ShieldCheck, SquarePen } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View
} from "react-native";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { OgtaAiGlyph } from "@/features/ai/OgtaAiGlyph";
import type { AiConversation, AiMessage, AiPendingActionSummary } from "@/shared/api/types";
import { accents, colors } from "@/shared/theme/colors";
import { useOverlayStatusBar } from "@/shared/ui/statusBar";
import { useResponsiveLayout } from "@/shared/ui/useResponsiveLayout";

export type ChatItem = AiMessage & {
  candidates?: Array<{ id: string; label: string; meta: string }>;
  pendingAction?: AiPendingActionSummary | null;
  /** Gönderilemedi; kullanıcı yeniden deneyebilir. */
  failed?: boolean;
};

type Props = {
  visible: boolean;
  /** Sekme kabuğunda açıldığında alt çubuğun üstünde bırakılacak boşluk. */
  bottomInset?: number;
  firstName: string;
  messages: ChatItem[];
  input: string;
  suggestions: string[];
  capabilities: Array<{ key: string; label: string; description: string }>;
  conversations: AiConversation[];
  historyLoading: boolean;
  pendingAction: AiPendingActionSummary | null;
  /** Bugün kalan mesaj hakkı; bilinmiyorsa null. */
  remaining: number | null;
  dailyLimit: number | null;
  sending: boolean;
  actionBusy: boolean;
  error: string | null;
  onClose: () => void;
  onInputChange: (value: string) => void;
  onSend: () => void;
  onSuggestion: (text: string) => void;
  onRetry: (item: ChatItem) => void;
  onSelectCandidate: (candidateId: string) => void;
  onConfirmAction: () => void;
  onCancelAction: () => void;
  onNewChat: () => void;
  onOpenConversation: (conversation: AiConversation) => void;
};

/** Asistanın koyu lacivert kimlik rengi (simge kutusu, gönder düğmesi). */
const NAVY = "#172554";
const SUGGESTION_TONES = [accents.blue, accents.green, accents.violet, accents.amber, accents.pink, accents.orange];

function formatWhen(value?: string) {
  if (!value) return "";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  const today = new Date();
  const sameDay = date.toDateString() === today.toDateString();
  return sameDay
    ? date.toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" })
    : date.toLocaleDateString("tr-TR", { day: "numeric", month: "long" });
}

/**
 * ogta.ai ekranı. Açık renkli, uygulamanın geri kalanıyla aynı dilde:
 * başlangıçta hazır sorular ve yapabildikleri; konuşmada baloncuklar, seçim listeleri ve
 * onay kartı; üstte geçmiş ve yeni sohbet düğmeleri, altta yazma alanı ve günlük hak.
 */
export function OgtaAiChatView({
  visible,
  bottomInset,
  firstName,
  messages,
  input,
  suggestions,
  capabilities,
  conversations,
  historyLoading,
  pendingAction,
  remaining,
  dailyLimit,
  sending,
  actionBusy,
  error,
  onClose,
  onInputChange,
  onSend,
  onSuggestion,
  onRetry,
  onSelectCandidate,
  onConfirmAction,
  onCancelAction,
  onNewChat,
  onOpenConversation
}: Props) {
  const insets = useSafeAreaInsets();
  const { isTablet } = useResponsiveLayout();
  const scrollRef = useRef<ScrollView>(null);
  const [showHistory, setShowHistory] = useState(false);
  const outOfQuota = remaining !== null && remaining <= 0;
  const canSend = !sending && !outOfQuota && input.trim().length > 0;
  const last = messages[messages.length - 1];
  // Yanıt geldikten sonra, bekleyen seçim ya da onay yoksa devam soruları önerilir.
  const followUps =
    last && last.role !== "user" && !pendingAction && !last.candidates?.length && !sending
      ? suggestions.filter((text) => !messages.some((item) => item.role === "user" && item.content === text)).slice(0, 3)
      : [];

  useEffect(() => {
    if (!visible || showHistory) return;
    const timer = setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);
    return () => clearTimeout(timer);
  }, [visible, showHistory, messages.length, pendingAction, sending, error]);

  useEffect(() => {
    if (!visible) setShowHistory(false);
  }, [visible]);

  // Sohbet, renkli başlıklı ekranların üstünü tema zeminiyle kaplar.
  useOverlayStatusBar("content", visible);

  if (!visible) return null;

  const past = conversations.filter((item) => item.title && item.title !== "ogta.ai");

  return (
    <View style={styles.root}>
      <KeyboardAvoidingView behavior="padding" style={styles.flex}>
        <View style={[styles.header, { paddingTop: insets.top + (Platform.OS === "web" ? 12 : 8) }]}>
          <Pressable
            accessibilityLabel={showHistory ? "Sohbete dön" : "Asistanı kapat"}
            accessibilityRole="button"
            hitSlop={10}
            onPress={showHistory ? () => setShowHistory(false) : onClose}
            style={({ pressed }) => [styles.iconBtn, pressed && styles.pressed]}
          >
            {showHistory ? (
              <ChevronLeft color={colors.text} size={22} strokeWidth={2.2} />
            ) : (
              <ChevronDown color={colors.text} size={22} strokeWidth={2.2} />
            )}
          </Pressable>

          <View style={styles.brand}>
            <View style={styles.glyph}>
              <OgtaAiGlyph color="#ffffff" size={17} />
            </View>
            <View style={styles.brandCopy}>
              <Text numberOfLines={1} style={styles.brandTitle}>
                {showHistory ? "Geçmiş sohbetler" : "ogta.ai"}
              </Text>
              <Text numberOfLines={1} style={styles.brandSub}>
                {showHistory
                  ? `${past.length} sohbet`
                  : remaining !== null && dailyLimit
                    ? `Bugün ${remaining} mesaj hakkınız kaldı`
                    : "Eğitim asistanınız"}
              </Text>
            </View>
          </View>

          {showHistory ? null : (
            <>
              <Pressable
                accessibilityLabel="Geçmiş sohbetler"
                accessibilityRole="button"
                hitSlop={8}
                onPress={() => setShowHistory(true)}
                style={({ pressed }) => [styles.iconBtn, pressed && styles.pressed]}
              >
                <History color={colors.text} size={20} strokeWidth={2.1} />
              </Pressable>
              <Pressable
                accessibilityLabel="Yeni sohbet"
                accessibilityRole="button"
                disabled={messages.length === 0}
                hitSlop={8}
                onPress={onNewChat}
                style={({ pressed }) => [styles.iconBtn, messages.length === 0 && styles.iconBtnDisabled, pressed && styles.pressed]}
              >
                <SquarePen color={colors.text} size={19} strokeWidth={2.1} />
              </Pressable>
            </>
          )}
        </View>

        {showHistory ? (
          <ScrollView contentContainerStyle={[styles.content, isTablet && styles.contentTablet]} showsVerticalScrollIndicator={false}>
            {historyLoading ? <ActivityIndicator color={colors.primary} style={styles.loading} /> : null}
            {!historyLoading && past.length === 0 ? (
              <View style={styles.emptyHistory}>
                <Text style={styles.emptyTitle}>Henüz kayıtlı sohbet yok</Text>
                <Text style={styles.emptyText}>Sorduğunuz ilk soru sohbetin adı olur ve burada listelenir.</Text>
              </View>
            ) : null}
            {past.length > 0 ? (
              <View style={styles.list}>
                {past.map((item, index) => (
                  <Pressable
                    key={item.id}
                    accessibilityLabel={`Sohbeti aç: ${item.title}`}
                    accessibilityRole="button"
                    onPress={() => {
                      onOpenConversation(item);
                      setShowHistory(false);
                    }}
                    style={({ pressed }) => [styles.listRow, index > 0 && styles.listDivider, pressed && styles.pressed]}
                  >
                    <View style={styles.listCopy}>
                      <Text numberOfLines={2} style={styles.listTitle}>
                        {item.title}
                      </Text>
                      <Text style={styles.listMeta}>{formatWhen(item.updatedAt ?? item.createdAt)}</Text>
                    </View>
                    <ChevronRight color={colors.textMuted} size={18} strokeWidth={2.2} />
                  </Pressable>
                ))}
              </View>
            ) : null}
          </ScrollView>
        ) : (
          <>
            <ScrollView
              ref={scrollRef}
              contentContainerStyle={[styles.content, isTablet && styles.contentTablet]}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              style={styles.flex}
            >
              {historyLoading && messages.length === 0 ? <ActivityIndicator color={colors.primary} style={styles.loading} /> : null}

              {messages.length === 0 && !historyLoading ? (
                <>
                  <View style={styles.welcome}>
                    <Text style={styles.welcomeTitle}>{firstName ? `Merhaba ${firstName},` : "Merhaba,"}</Text>
                    <Text style={styles.welcomeTitle}>bugün ne yapalım?</Text>
                    <Text style={styles.welcomeText}>
                      Kendi sınıflarınız ve öğrencileriniz hakkında soru sorun ya da bir iş isteyin. Veri değiştiren her
                      işlemde önce onayınızı alırım.
                    </Text>
                  </View>

                  <Text style={styles.sectionLabel}>Hazır sorular</Text>
                  <View style={styles.suggestions}>
                    {suggestions.map((text, index) => {
                      const tone = SUGGESTION_TONES[index % SUGGESTION_TONES.length];
                      return (
                        <Pressable
                          key={text}
                          accessibilityLabel={text}
                          accessibilityRole="button"
                          disabled={outOfQuota}
                          onPress={() => onSuggestion(text)}
                          style={({ pressed }) => [styles.suggestion, outOfQuota && styles.disabled, pressed && styles.pressed]}
                        >
                          <View style={[styles.suggestionDot, { backgroundColor: tone.fg }]} />
                          <Text style={styles.suggestionText}>{text}</Text>
                          <ChevronRight color={colors.textMuted} size={17} strokeWidth={2.2} />
                        </Pressable>
                      );
                    })}
                  </View>

                  {capabilities.length > 0 ? (
                    <>
                      <Text style={styles.sectionLabel}>Neler yapabilirim?</Text>
                      <View style={styles.list}>
                        {capabilities.map((item, index) => (
                          <View key={item.key} style={[styles.capability, index > 0 && styles.listDivider]}>
                            <Text style={styles.capabilityTitle}>{item.label}</Text>
                            <Text style={styles.capabilityText}>{item.description}</Text>
                          </View>
                        ))}
                      </View>
                    </>
                  ) : null}
                </>
              ) : null}

              {messages.map((item) =>
                item.role === "user" ? (
                  <View key={item.id} style={styles.userRow}>
                    <View style={[styles.userBubble, item.failed && styles.userBubbleFailed]}>
                      <Text style={styles.userText}>{item.content}</Text>
                    </View>
                    {item.failed ? (
                      <Pressable
                        accessibilityLabel="Mesajı yeniden gönder"
                        accessibilityRole="button"
                        hitSlop={6}
                        onPress={() => onRetry(item)}
                        style={({ pressed }) => [styles.retry, pressed && styles.pressed]}
                      >
                        <RotateCcw color={colors.danger} size={14} strokeWidth={2.4} />
                        <Text style={styles.retryText}>Gönderilemedi · Tekrar dene</Text>
                      </Pressable>
                    ) : null}
                  </View>
                ) : (
                  <View key={item.id} style={styles.assistantRow}>
                    <View style={styles.avatar}>
                      <OgtaAiGlyph color="#ffffff" size={13} />
                    </View>
                    <View style={styles.assistantBody}>
                      <View style={styles.assistantBubble}>
                        <Text style={styles.assistantText}>{item.content}</Text>
                      </View>
                      {item.candidates?.length ? (
                        <View style={styles.list}>
                          {item.candidates.map((candidate, index) => (
                            <Pressable
                              key={candidate.id}
                              accessibilityLabel={`Seç: ${candidate.label}`}
                              accessibilityRole="button"
                              disabled={sending}
                              onPress={() => onSelectCandidate(candidate.id)}
                              style={({ pressed }) => [styles.listRow, index > 0 && styles.listDivider, pressed && styles.pressed]}
                            >
                              <View style={styles.listCopy}>
                                <Text numberOfLines={1} style={styles.candidateTitle}>
                                  {candidate.label}
                                </Text>
                                {candidate.meta ? (
                                  <Text numberOfLines={1} style={styles.listMeta}>
                                    {candidate.meta}
                                  </Text>
                                ) : null}
                              </View>
                              <ChevronRight color={colors.textMuted} size={18} strokeWidth={2.2} />
                            </Pressable>
                          ))}
                        </View>
                      ) : null}
                    </View>
                  </View>
                )
              )}

              {pendingAction ? (
                <View style={styles.action}>
                  <View style={styles.actionHead}>
                    <ShieldCheck color={colors.warning} size={18} strokeWidth={2.2} />
                    <Text style={styles.actionTitle}>Onayınız gerekiyor</Text>
                  </View>
                  <Text style={styles.actionBody}>{pendingAction.summary}</Text>
                  <View style={styles.actionRow}>
                    <Pressable
                      accessibilityRole="button"
                      disabled={actionBusy}
                      onPress={onCancelAction}
                      style={({ pressed }) => [styles.actionGhost, actionBusy && styles.disabled, pressed && styles.pressed]}
                    >
                      <Text style={styles.actionGhostText}>{pendingAction.cancelLabel || "Vazgeç"}</Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      disabled={actionBusy}
                      onPress={onConfirmAction}
                      style={({ pressed }) => [styles.actionPrimary, actionBusy && styles.disabled, pressed && styles.pressed]}
                    >
                      {actionBusy ? (
                        <ActivityIndicator color="#ffffff" size="small" />
                      ) : (
                        <Text style={styles.actionPrimaryText}>{pendingAction.confirmLabel || "Onayla"}</Text>
                      )}
                    </Pressable>
                  </View>
                </View>
              ) : null}

              {sending ? (
                <View style={styles.assistantRow}>
                  <View style={styles.avatar}>
                    <OgtaAiGlyph color="#ffffff" size={13} />
                  </View>
                  <View style={[styles.assistantBubble, styles.typing]}>
                    <ActivityIndicator color={colors.primary} size="small" />
                    <Text style={styles.typingText}>Yanıt hazırlanıyor…</Text>
                  </View>
                </View>
              ) : null}

              {error ? (
                <View style={styles.error}>
                  <Text style={styles.errorText}>{error}</Text>
                </View>
              ) : null}

              {followUps.length > 0 ? (
                <View style={styles.followUps}>
                  {followUps.map((text) => (
                    <Pressable
                      key={text}
                      accessibilityLabel={text}
                      accessibilityRole="button"
                      disabled={outOfQuota}
                      onPress={() => onSuggestion(text)}
                      style={({ pressed }) => [styles.followUp, pressed && styles.pressed]}
                    >
                      <Text numberOfLines={1} style={styles.followUpText}>
                        {text}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              ) : null}
            </ScrollView>

            <View style={[styles.composerWrap, { paddingBottom: bottomInset ?? Math.max(insets.bottom, 12) + 6 }]}>
              <View style={[styles.composerInner, isTablet && styles.contentTablet]}>
                {outOfQuota ? (
                  <Text style={styles.quota}>Bugünkü mesaj hakkınız doldu. Yarın yeniden sorabilirsiniz.</Text>
                ) : null}
                <View style={styles.composer}>
                  <TextInput
                    editable={!outOfQuota}
                    multiline
                    onChangeText={onInputChange}
                    placeholder={pendingAction ? "Önce yukarıdaki işlemi onaylayın ya da vazgeçin" : "Bir şey sorun ya da isteyin"}
                    placeholderTextColor={colors.textMuted}
                    style={[styles.input, Platform.OS === "web" && styles.inputWeb]}
                    value={input}
                  />
                  <Pressable
                    accessibilityLabel="Gönder"
                    accessibilityRole="button"
                    disabled={!canSend}
                    onPress={onSend}
                    style={({ pressed }) => [styles.send, !canSend && styles.sendDisabled, pressed && styles.pressed]}
                  >
                    {sending ? <ActivityIndicator color="#ffffff" size="small" /> : <ArrowUp color="#ffffff" size={19} strokeWidth={2.6} />}
                  </Pressable>
                </View>
              </View>
            </View>
          </>
        )}
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { ...StyleSheet.absoluteFillObject, backgroundColor: colors.background },
  flex: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 14,
    paddingBottom: 12,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border
  },
  iconBtnDisabled: { opacity: 0.4 },
  brand: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10, minWidth: 0, paddingLeft: 4 },
  glyph: { width: 36, height: 36, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: NAVY },
  brandCopy: { flex: 1, minWidth: 0 },
  brandTitle: { fontSize: 16.5, fontWeight: "700", color: colors.text, letterSpacing: -0.2 },
  brandSub: { fontSize: 12.5, color: colors.textMuted },
  content: { padding: 16, gap: 12, paddingBottom: 20 },
  contentTablet: { width: "100%", maxWidth: 760, alignSelf: "center" },
  loading: { paddingVertical: 28 },
  welcome: { gap: 2, paddingTop: 10, paddingBottom: 6 },
  welcomeTitle: { fontSize: 27, lineHeight: 33, fontWeight: "700", color: colors.text, letterSpacing: -0.6 },
  welcomeText: { fontSize: 14.5, lineHeight: 21, color: colors.textMuted, marginTop: 8 },
  sectionLabel: { fontSize: 13, fontWeight: "600", color: colors.textSecondary, marginTop: 8, paddingHorizontal: 2 },
  suggestions: { gap: 8 },
  suggestion: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 54,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 18,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border
  },
  suggestionDot: { width: 8, height: 8, borderRadius: 4 },
  suggestionText: { flex: 1, fontSize: 15, lineHeight: 20, fontWeight: "500", color: colors.text },
  list: {
    backgroundColor: colors.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14
  },
  listRow: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 56, paddingVertical: 10 },
  listDivider: { borderTopWidth: 1, borderTopColor: colors.border },
  listCopy: { flex: 1, minWidth: 0, gap: 2 },
  listTitle: { fontSize: 15, lineHeight: 20, fontWeight: "600", color: colors.text },
  listMeta: { fontSize: 12.5, color: colors.textMuted },
  capability: { paddingVertical: 12, gap: 2 },
  capabilityTitle: { fontSize: 14.5, fontWeight: "600", color: colors.text },
  capabilityText: { fontSize: 13, lineHeight: 18, color: colors.textMuted },
  emptyHistory: { alignItems: "center", gap: 6, paddingVertical: 36, paddingHorizontal: 22 },
  emptyTitle: { fontSize: 16, fontWeight: "600", color: colors.text },
  emptyText: { fontSize: 13.5, lineHeight: 19, color: colors.textMuted, textAlign: "center" },
  userRow: { alignItems: "flex-end", gap: 5 },
  userBubble: {
    maxWidth: "86%",
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 20,
    borderBottomRightRadius: 6,
    backgroundColor: colors.primary
  },
  userBubbleFailed: { opacity: 0.6 },
  userText: { fontSize: 15, lineHeight: 21, color: "#ffffff" },
  retry: { flexDirection: "row", alignItems: "center", gap: 5 },
  retryText: { fontSize: 12.5, fontWeight: "600", color: colors.danger },
  assistantRow: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  avatar: { width: 28, height: 28, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: NAVY, marginTop: 2 },
  assistantBody: { flex: 1, minWidth: 0, gap: 8 },
  assistantBubble: {
    alignSelf: "flex-start",
    maxWidth: "100%",
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 20,
    borderTopLeftRadius: 6,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border
  },
  assistantText: { fontSize: 15, lineHeight: 22, color: colors.text },
  candidateTitle: { fontSize: 15, fontWeight: "600", color: colors.text },
  typing: { flexDirection: "row", alignItems: "center", gap: 10 },
  typingText: { fontSize: 14, color: colors.textMuted },
  action: {
    gap: 12,
    padding: 16,
    borderRadius: 20,
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.warning
  },
  actionHead: { flexDirection: "row", alignItems: "center", gap: 8 },
  actionTitle: { fontSize: 14, fontWeight: "700", color: colors.warning },
  actionBody: { fontSize: 15, lineHeight: 22, color: colors.text },
  actionRow: { flexDirection: "row", gap: 10 },
  actionGhost: {
    flex: 1,
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 15,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border
  },
  actionGhostText: { fontSize: 15, fontWeight: "600", color: colors.text },
  actionPrimary: { flex: 1, minHeight: 48, alignItems: "center", justifyContent: "center", borderRadius: 15, backgroundColor: colors.primary },
  actionPrimaryText: { fontSize: 15, fontWeight: "600", color: "#ffffff" },
  error: { padding: 12, borderRadius: 14, backgroundColor: colors.dangerSoft },
  errorText: { fontSize: 13.5, lineHeight: 19, fontWeight: "500", color: colors.danger },
  followUps: { flexDirection: "row", flexWrap: "wrap", gap: 8, paddingLeft: 38 },
  followUp: {
    maxWidth: "100%",
    minHeight: 36,
    paddingHorizontal: 13,
    justifyContent: "center",
    borderRadius: 999,
    backgroundColor: colors.primarySoft
  },
  followUpText: { fontSize: 13, fontWeight: "600", color: colors.primaryText },
  composerWrap: {
    paddingTop: 10,
    paddingHorizontal: 14,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border
  },
  composerInner: { gap: 8 },
  quota: { fontSize: 13, fontWeight: "500", color: colors.warning, textAlign: "center" },
  composer: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 8,
    paddingLeft: 16,
    paddingRight: 6,
    paddingVertical: 6,
    borderRadius: 24,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border
  },
  input: { flex: 1, minHeight: 40, maxHeight: 130, paddingTop: 10, paddingBottom: 10, fontSize: 15.5, lineHeight: 21, color: colors.text },
  inputWeb: { outlineStyle: "none" } as object,
  send: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: NAVY },
  sendDisabled: { opacity: 0.35 },
  disabled: { opacity: 0.5 },
  pressed: { opacity: 0.6 }
});
