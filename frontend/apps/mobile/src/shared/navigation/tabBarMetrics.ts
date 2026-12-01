/** Alt çubuğun (güvenli alan hariç) yüksekliği. */
export const TAB_BAR_HEIGHT = 62;
/** Ortadaki merkez düğmenin çapı. */
export const TAB_BAR_HUB_SIZE = 60;
/** Düğme merkezinin çubuğun üst kenarından aşağı uzaklığı: büyüdükçe düğme çentiğe gömülür. */
export const TAB_BAR_NOTCH_CY = 13;
/** Düğmenin çubuğun üst kenarından yukarı taşan kısmı. */
export const TAB_BAR_HUB_RISE = TAB_BAR_HUB_SIZE / 2 - TAB_BAR_NOTCH_CY;

/** Çubuğun altında bırakılan boşluk (ana ekran çizgisi olan cihazlarda güvenli alan). */
export function tabBarBottomPad(safeBottom = 0): number {
  return Math.max(safeBottom - 6, 10);
}

/** İçerik için alt çubuğun üstünde bırakılacak boşluk. */
export function tabBarClearance(safeBottom = 0): number {
  return TAB_BAR_HEIGHT + tabBarBottomPad(safeBottom) + TAB_BAR_HUB_RISE + 6;
}
