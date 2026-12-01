import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useIsFocused } from "@react-navigation/native";
import { usePathname } from "expo-router";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Animated, BackHandler, Easing, Keyboard, Modal, Platform, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { OgtaAiChatView, type ChatItem } from "@/features/ai/OgtaAiChatView";
import { api } from "@/shared/api/client";
import { queryKeys } from "@/shared/api/queryKeys";
import type { AiConversation } from "@/shared/api/types";
import { useAuth } from "@/shared/auth/AuthContext";
import { tabBarClearance } from "@/shared/navigation/tabBarMetrics";
import { colors } from "@/shared/theme/colors";
import { useIsTablet } from "@/shared/ui/useResponsiveLayout";

type OgtaAiContextValue = {
  /** Asistanı açar. Soru verilirse süren konuşmada hemen sorulur. */
  open: (prompt?: string) => void;
  /** Yeni bir konuşma başlatıp soruyu sorar. */
  openAndSend: (prompt: string) => void;
  close: () => void;
  isOpen: boolean;
};

const OgtaAiContext = createContext<OgtaAiContextValue | null>(null);

type ChatProps = Omit<React.ComponentProps<typeof OgtaAiChatView>, "bottomInset">;

/** Sekme kabuğundaki yuvanın (OgtaAiTabHost) sohbeti çizebilmesi için sağlayıcının paylaştıkları. */
type OgtaAiHostValue = {
  /** Sohbet sekme kabuğunun içinde açıldıysa true. */
  open: boolean;
  chatProps: ChatProps;
  close: () => void;
  setHostActive: (active: boolean) => void;
};

const OgtaAiHostContext = createContext<OgtaAiHostValue | null>(null);

const FALLBACK_SUGGESTIONS = ["Bugünkü derslerimi özetle", "Yoklama durumunu kontrol et", "Öğrenci gözlemi ekle"];
const HISTORY_KEY = ["ai.conversations"] as const;
const USAGE_KEY = ["ai.usage"] as const;

function titleFrom(content: string) {
  const text = content.replace(/\s+/g, " ").trim();
  return text.length > 60 ? `${text.slice(0, 57)}…` : text;
}

/**
 * ogta.ai oturumu. Mantık:
 *  - Konuşma sunucuda ilk mesajla birlikte açılır; asistanı açıp kapatmak boş kayıt bırakmaz.
 *  - Konuşmanın adı ilk sorudur; böylece geçmiş listesinde ne sorulduğu görülür.
 *  - Gönderilemeyen mesaj listede kalır ve yeniden denenebilir.
 *  - Veri değiştiren işlemler her zaman kullanıcının onayını bekler.
 */
export function OgtaAiProvider({
  children,
  onActionCompleted
}: {
  children: ReactNode;
  onActionCompleted?: () => void;
}) {
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatItem[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadingHistory, setLoadingHistory] = useState(false);
  // Sekme kabuğu görünürken sohbet onun içinde çizilir; böylece alt çubuk yerinde kalır.
  // Nerede açılacağına açılış anında karar verilir ve açıkken değişmez: ekran değişirken
  // pencereye geçmek, iOS'ta kapanırken açılmaya çalışan pencerenin dokunmaları yutmasına yol açıyordu.
  const hostActiveRef = useRef(false);
  const [inHost, setInHost] = useState(false);
  const setHostActive = useCallback((active: boolean) => {
    hostActiveRef.current = active;
  }, []);
  // Konuşma kimliği art arda gelen gönderimlerde anında okunabilsin diye ref'te tutulur.
  const conversationRef = useRef<string | null>(null);
  const seq = useRef(0);

  const capsQ = useQuery({ queryKey: queryKeys.aiCapabilities, queryFn: () => api.aiCapabilities(), enabled: open, staleTime: 5 * 60_000 });
  const usageQ = useQuery({ queryKey: USAGE_KEY, queryFn: () => api.aiUsage(), enabled: open, staleTime: 30_000 });
  const historyQ = useQuery({ queryKey: HISTORY_KEY, queryFn: () => api.aiConversations(), enabled: open, staleTime: 30_000 });

  const suggestions = capsQ.data?.suggestions?.length ? capsQ.data.suggestions : FALLBACK_SUGGESTIONS;
  const remaining = usageQ.data ? usageQ.data.remainingToday : null;

  const pendingAction = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      const action = messages[i].pendingAction;
      if (action) return action;
    }
    return null;
  }, [messages]);

  const deliver = useCallback(
    async (content: string, options: { localId?: string; candidateId?: string } = {}) => {
      const text = content.trim();
      if (!text && !options.candidateId) return;
      setError(null);
      setSending(true);

      let localId = options.localId;
      if (text && !localId) {
        localId = `local-${Date.now()}-${(seq.current += 1)}`;
        const id = localId;
        setMessages((list) => [...list, { id, conversationId: conversationRef.current ?? "", role: "user", content: text }]);
      } else if (localId) {
        const id = localId;
        setMessages((list) => list.map((item) => (item.id === id ? { ...item, failed: false } : item)));
      }

      try {
        if (!conversationRef.current) {
          const created = await api.createAiConversation({ title: titleFrom(text) || "ogta.ai" });
          conversationRef.current = created.id;
        }
        const result = await api.sendAiMessage(conversationRef.current, { content: text, selectedCandidateId: options.candidateId });
        setMessages((list) => [
          // Seçim yapıldıktan sonra eski aday listeleri kapanır.
          ...list.map((item) => (options.candidateId ? { ...item, candidates: undefined } : item)),
          { ...result.message, candidates: result.candidates, pendingAction: result.pendingAction }
        ]);
        void queryClient.invalidateQueries({ queryKey: USAGE_KEY });
        void queryClient.invalidateQueries({ queryKey: HISTORY_KEY });
      } catch (err) {
        const message = err instanceof Error ? err.message : "Mesaj gönderilemedi.";
        if (localId) {
          const id = localId;
          setMessages((list) => list.map((item) => (item.id === id ? { ...item, failed: true } : item)));
        }
        setError(message);
      } finally {
        setSending(false);
      }
    },
    [queryClient]
  );

  const startNew = useCallback(() => {
    conversationRef.current = null;
    setMessages([]);
    setInput("");
    setError(null);
  }, []);

  const openSheet = useCallback(
    (prompt?: string) => {
      setInHost(hostActiveRef.current);
      setOpen(true);
      setError(null);
      if (prompt?.trim()) void deliver(prompt);
    },
    [deliver]
  );

  const openAndSend = useCallback(
    (prompt: string) => {
      if (!prompt.trim()) return;
      startNew();
      setInHost(hostActiveRef.current);
      setOpen(true);
      void deliver(prompt);
    },
    [deliver, startNew]
  );

  const closeSheet = useCallback(() => setOpen(false), []);

  const loadConversation = useCallback(async (conversation: AiConversation) => {
    setLoadingHistory(true);
    setError(null);
    try {
      const history = await api.aiConversationMessages(conversation.id);
      conversationRef.current = conversation.id;
      setMessages(history.map((item) => ({ ...item })));
      setInput("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Konuşma açılamadı.");
    } finally {
      setLoadingHistory(false);
    }
  }, []);

  const resolveAction = useCallback(
    async (confirm: boolean) => {
      if (!pendingAction || actionBusy) return;
      setActionBusy(true);
      setError(null);
      try {
        if (confirm) {
          const result = await api.confirmAiAction(pendingAction.id);
          setMessages((list) => [...list.map((item) => ({ ...item, pendingAction: null })), result.message]);
          onActionCompleted?.();
          // Asistan veri değiştirdi: ekranlar güncel veriyi yeniden çeksin.
          void queryClient.invalidateQueries();
        } else {
          await api.cancelAiAction(pendingAction.id);
          setMessages((list) => [
            ...list.map((item) => ({ ...item, pendingAction: null })),
            { id: `local-cancel-${Date.now()}`, conversationId: conversationRef.current ?? "", role: "assistant", content: "İşlem iptal edildi; hiçbir şey değiştirilmedi." }
          ]);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : confirm ? "İşlem tamamlanamadı." : "İşlem iptal edilemedi.");
      } finally {
        setActionBusy(false);
      }
    },
    [actionBusy, onActionCompleted, pendingAction, queryClient]
  );

  const value = useMemo(
    () => ({ open: openSheet, openAndSend, close: closeSheet, isOpen: open }),
    [openSheet, openAndSend, closeSheet, open]
  );

  const firstName = (session?.principal.name ?? "").trim().split(/\s+/)[0] ?? "";

  const chatProps: ChatProps = {
    actionBusy: actionBusy,
    capabilities: capsQ.data?.capabilities ?? [],
    conversations: historyQ.data ?? [],
    dailyLimit: usageQ.data?.dailyLimit ?? null,
    error: error,
    firstName: firstName,
    historyLoading: historyQ.isLoading || loadingHistory,
    input: input,
    messages: messages,
    pendingAction: pendingAction,
    remaining: remaining,
    sending: sending,
    suggestions: suggestions,
    visible: open,
    onCancelAction: () => void resolveAction(false),
    onClose: closeSheet,
    onConfirmAction: () => void resolveAction(true),
    onInputChange: setInput,
    onNewChat: startNew,
    onOpenConversation: (conversation) => void loadConversation(conversation),
    onRetry: (item) => void deliver(item.content, { localId: item.id }),
    onSelectCandidate: (candidateId) => void deliver("", { candidateId }),
    onSend: () => {
      const text = input;
      setInput("");
      void deliver(text);
    },
    onSuggestion: (text) => void deliver(text),
  };

  const hostValue: OgtaAiHostValue = { open: open && inHost, chatProps, close: closeSheet, setHostActive };
  const inModal = open && !inHost;

  return (
    <OgtaAiContext.Provider value={value}>
      <OgtaAiHostContext.Provider value={hostValue}>
        {children}
      </OgtaAiHostContext.Provider>
      {/* Sekme kabuğu ekranda değilse (ör. bir ayrıntı sayfasından açıldıysa) tam ekran açılır. */}
      <Modal animationType="slide" presentationStyle="fullScreen" statusBarTranslucent visible={inModal} onRequestClose={closeSheet}>
        <View style={styles.modalRoot}>
          <OgtaAiChatView {...chatProps} visible={inModal} />
        </View>
      </Modal>
    </OgtaAiContext.Provider>
  );
}

/**
 * Sohbetin sekme kabuğu içindeki yuvası. Alt çubuktan önce çizilir; böylece ogta.ai açıkken
 * alt çubuk (tablette yan menü) görünür kalır ve sekmeler arasında geçilebilir.
 */
export function OgtaAiTabHost() {
  const host = useContext(OgtaAiHostContext);
  const focused = useIsFocused();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const isTablet = useIsTablet();
  const setHostActive = host?.setHostActive;
  const close = host?.close;
  const open = host?.open ?? false;
  const shown = open && focused;
  const enter = useRef(new Animated.Value(0)).current;
  const [keyboardVisible, setKeyboardVisible] = useState(false);

  useEffect(() => {
    if (!setHostActive) return;
    setHostActive(focused);
    return () => setHostActive(false);
  }, [focused, setHostActive]);

  useEffect(() => {
    if (!shown) return;
    enter.setValue(0);
    Animated.timing(enter, { toValue: 1, duration: 240, easing: Easing.out(Easing.cubic), useNativeDriver: Platform.OS !== "web" }).start();
  }, [shown, enter]);

  // Başka bir sayfaya geçilince ya da kabuğun üstüne bir ayrıntı sayfası açılınca sohbet kapanır.
  const lastPath = useRef(pathname);
  useEffect(() => {
    const moved = lastPath.current !== pathname;
    lastPath.current = pathname;
    if (open && (moved || !focused)) close?.();
  }, [pathname, focused, open, close]);

  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow", () => setKeyboardVisible(true));
    const hide = Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide", () => setKeyboardVisible(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  useEffect(() => {
    if (!shown || !close) return;
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      close();
      return true;
    });
    return () => subscription.remove();
  }, [shown, close]);

  if (!host || !shown) return null;

  // Klavye açıkken alt çubuk gizlenir; yazma alanı klavyenin hemen üstüne iner.
  const bottomInset = isTablet || keyboardVisible ? undefined : tabBarClearance(insets.bottom);

  return (
    <Animated.View
      style={[
        StyleSheet.absoluteFill,
        styles.modalRoot,
        { opacity: enter, transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) }] }
      ]}
    >
      <OgtaAiChatView {...host.chatProps} bottomInset={bottomInset} />
    </Animated.View>
  );
}

/** Sağlayıcı yoksa null döner (ör. ogta.ai erişimi olmayan öğrenci kabuğu). */
export function useOptionalOgtaAi() {
  return useContext(OgtaAiContext);
}

export function useOgtaAi() {
  const ctx = useContext(OgtaAiContext);
  if (!ctx) {
    throw new Error("useOgtaAi must be used within OgtaAiProvider");
  }
  return ctx;
}

const styles = StyleSheet.create({
  modalRoot: { flex: 1, backgroundColor: colors.background }
});
