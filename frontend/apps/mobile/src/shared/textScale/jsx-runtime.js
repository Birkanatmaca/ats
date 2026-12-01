/**
 * Uygulama kodunun JSX çalışma zamanı (babel.config.js → jsxImportSource).
 * React'inkini aynen kullanır; yalnızca Text ve TextInput öğelerini, yazı boyutu
 * tercihine göre stilini ölçekleyen ince bir sarmalayıcıyla değiştirir. Sarmalayıcı
 * tercihe abone olduğu için ayar değişince ekrandaki tüm yazılar kendiliğinden güncellenir.
 */
import { createElement, useSyncExternalStore } from "react";
import * as ReactJsx from "react/jsx-runtime";
import { getTextSize, scaleTextStyle, subscribeTextSize } from "./scale";

let wrappers = null;

function makeScaled(Base, name) {
  function Scaled(props) {
    // Değer kullanılmaz; abonelik ayar değişince yeniden çizimi tetikler.
    useSyncExternalStore(subscribeTextSize, getTextSize, getTextSize);
    const style = props.style ? scaleTextStyle(props.style) : props.style;
    return createElement(Base, style === props.style ? props : { ...props, style });
  }
  Scaled.displayName = name;
  return Scaled;
}

function resolve(type) {
  if (typeof type === "string") return type;
  if (!wrappers) {
    // react-native tembel yüklenir: modül döngüsü oluşmasın diye ilk kullanımda alınır.
    const RN = require("react-native");
    wrappers = new Map([
      [RN.Text, makeScaled(RN.Text, "Text")],
      [RN.TextInput, makeScaled(RN.TextInput, "TextInput")]
    ]);
  }
  return wrappers.get(type) ?? type;
}

export const Fragment = ReactJsx.Fragment;
export function jsx(type, props, key) {
  return ReactJsx.jsx(resolve(type), props, key);
}
export function jsxs(type, props, key) {
  return ReactJsx.jsxs(resolve(type), props, key);
}
export { resolve };
