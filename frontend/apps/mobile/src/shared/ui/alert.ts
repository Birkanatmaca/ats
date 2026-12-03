import { Alert as NativeAlert, Platform, type AlertButton } from "react-native";

/**
 * `Alert.alert`'in web'de de çalışan sürümü.
 *
 * react-native-web'de Alert.alert hiçbir şey yapmaz: silme onayları açılmaz, geçici şifre
 * gösterilmez ve düğme sessizce işlevsiz kalır. Web'de tarayıcının kendi pencereleri kullanılır:
 * tek düğmeli uyarı `alert`, vazgeçilebilen onay `confirm` olur. Native'de davranış aynıdır.
 */
function alert(title: string, message?: string, buttons?: AlertButton[]) {
  if (Platform.OS !== "web") {
    NativeAlert.alert(title, message, buttons);
    return;
  }
  const text = message ? `${title}\n\n${message}` : title;
  const cancel = buttons?.find((button) => button.style === "cancel");
  const actions = (buttons ?? []).filter((button) => button !== cancel);

  if (!cancel || actions.length === 0) {
    globalThis.alert?.(text);
    (actions[0] ?? cancel)?.onPress?.();
    return;
  }
  // Onay: "Tamam" ilk eylemi, "İptal" vazgeçmeyi çalıştırır.
  if (globalThis.confirm?.(text)) {
    actions[0].onPress?.();
  } else {
    cancel.onPress?.();
  }
}

export const Alert = { alert };
