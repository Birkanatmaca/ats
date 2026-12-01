import { useWindowDimensions } from "react-native";

/** Tablette içerik en fazla bu genişlikte ortalanır. */
export const CONTENT_MAX_WIDTH = 1120;
/** Kısa kenarı bu değerden büyük cihazlar tablet sayılır (yatay tutulan telefon tablet değildir). */
const TABLET_MIN_SHORT_SIDE = 600;
const PHONE_GUTTER = 16;
const TABLET_GUTTER = 24;
/** Yan menü: geniş ekranda tam, dar (dikey) tablette ikon şeridi. */
export const SIDEBAR_WIDTH = 252;
export const SIDEBAR_RAIL_WIDTH = 88;
const SIDEBAR_FULL_MIN_WIDTH = 1000;

/** Tablet kabuğu ölçüleri: yan menü var mı, ne kadar yer kaplıyor. */
export function useTabletShell() {
  const { width, height } = useWindowDimensions();
  const isTablet = Math.min(width, height) >= TABLET_MIN_SHORT_SIDE;
  const compactSidebar = width < SIDEBAR_FULL_MIN_WIDTH;
  const sidebarWidth = isTablet ? (compactSidebar ? SIDEBAR_RAIL_WIDTH : SIDEBAR_WIDTH) : 0;
  return { isTablet, compactSidebar, sidebarWidth, width, height, isLandscape: width > height };
}

export function useIsTablet() {
  return useTabletShell().isTablet;
}

/**
 * Telefon + tablet yerleşimi: içerik en fazla CONTENT_MAX_WIDTH genişliğinde ortalanır,
 * tablette kartlar iki (geniş ekranda üç) sütuna geçer. Genişlikler yan menü düşülerek hesaplanır.
 */
export function useResponsiveLayout(gap = 12) {
  const { isTablet, sidebarWidth, width, isLandscape } = useTabletShell();
  const gutter = isTablet ? TABLET_GUTTER : PHONE_GUTTER;
  const available = width - sidebarWidth;
  const contentWidth = Math.min(available, CONTENT_MAX_WIDTH) - gutter * 2;
  const columns = isTablet ? 2 : 1;
  const wideColumns = !isTablet ? 1 : contentWidth >= 840 ? 3 : 2;
  const columnWidth = columns === 1 ? contentWidth : Math.floor((contentWidth - gap) / 2);
  const wideColumnWidth = Math.floor((contentWidth - gap * (wideColumns - 1)) / wideColumns);
  return { isTablet, isLandscape, columns, wideColumns, contentWidth, columnWidth, wideColumnWidth, gap, gutter };
}
