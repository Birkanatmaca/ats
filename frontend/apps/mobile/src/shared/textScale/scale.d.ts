export function getTextSize(): "normal" | "large";
export function setTextSize(next: "normal" | "large"): void;
export function subscribeTextSize(listener: () => void): () => void;
export function scaleTextStyle<T>(style: T): T;
