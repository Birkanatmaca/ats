/**
 * Yazı boyutu tercihi: "normal" (varsayılan) ve "large".
 * Stil dosyalarındaki punto değerleri "büyük" boyuta göre yazılmıştır; "normal" bunları küçültür.
 * Bu dosya JSX çalışma zamanından çağrıldığı için JSX içermez ve React'e bağlı değildir.
 */
const FACTORS = { normal: 0.88, large: 1 };

let size = "normal";
const listeners = new Set();
// Aynı stil nesnesi her çizimde yeniden hesaplanmasın.
let cache = new WeakMap();

export function getTextSize() {
  return size;
}

export function setTextSize(next) {
  const value = next === "large" ? "large" : "normal";
  if (value === size) return;
  size = value;
  cache = new WeakMap();
  listeners.forEach((listener) => listener());
}

export function subscribeTextSize(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function scaleObject(style, factor) {
  if (typeof style.fontSize !== "number" && typeof style.lineHeight !== "number") return style;
  const cached = cache.get(style);
  if (cached) return cached;
  const next = { ...style };
  if (typeof style.fontSize === "number") next.fontSize = Math.round(style.fontSize * factor * 10) / 10;
  if (typeof style.lineHeight === "number") next.lineHeight = Math.round(style.lineHeight * factor);
  cache.set(style, next);
  return next;
}

/** Bir Text stilindeki punto ve satır yüksekliğini seçili boyuta göre ölçekler. */
export function scaleTextStyle(style) {
  const factor = FACTORS[size];
  if (factor === 1 || !style) return style;
  if (Array.isArray(style)) return style.map(scaleTextStyle);
  if (typeof style === "object") return scaleObject(style, factor);
  return style;
}
