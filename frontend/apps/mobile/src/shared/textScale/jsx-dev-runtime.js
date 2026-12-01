/** Geliştirme derlemelerinin JSX çalışma zamanı: jsx-runtime.js ile aynı sarmalama. */
import * as ReactJsxDev from "react/jsx-dev-runtime";
import { resolve } from "./jsx-runtime";

export const Fragment = ReactJsxDev.Fragment;
export function jsxDEV(type, props, key, isStaticChildren, source, self) {
  return ReactJsxDev.jsxDEV(resolve(type), props, key, isStaticChildren, source, self);
}
