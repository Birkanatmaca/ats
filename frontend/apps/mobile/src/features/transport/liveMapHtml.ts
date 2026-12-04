/**
 * Servis canlı haritası: Leaflet + OpenStreetMap karoları, tek bir HTML belgesi olarak.
 * Yerel uygulamada WebView, tarayıcıda iframe içinde çalışır; veri `postMessage` ile gelir,
 * böylece her konum güncellemesinde harita yeniden yüklenmez.
 *
 * Güvenlik: belge, uygulamanın kaynağından yalıtılmış (sandbox) bir çerçevede çalıştırılmalıdır;
 * etiketler düz metin olarak basılır ve harici dosyalar bütünlük özetiyle (SRI) yüklenir.
 *
 * Bu dosyanın bir kopyası web panelinde durur (apps/web/src/role-dashboard/components/liveMapHtml.ts);
 * birini değiştirirken diğerini de güncelleyin.
 */
export type LiveMapVehicle = {
  id: string;
  latitude: number;
  longitude: number;
  label?: string;
  headingDegrees?: number;
  stale?: boolean;
};

export type LiveMapStop = { latitude: number; longitude: number; label?: string };

export type LiveMapData = {
  vehicles: LiveMapVehicle[];
  stops?: LiveMapStop[];
  /** Sunucudan gelen geçmiş konumlar (eskiden yeniye). Verilmezse iz, gelen güncellemelerden birikir. */
  trail?: { latitude: number; longitude: number }[];
  /** Müdürün çizdiği planlanan güzergah ([enlem, boylam] çiftleri); kesikli çizgiyle gösterilir. */
  plannedPath?: [number, number][];
  /** Haritanın odaklanacağı araç; verilmezse tüm noktalar sığdırılır. */
  focusId?: string;
};

const DEFAULT_TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const DEFAULT_ATTRIBUTION = "&copy; OpenStreetMap katkıda bulunanlar";

/**
 * Haritanın satır içi betiği. İçine hiçbir değişken gömülmez: metni sabit kaldığı için sitenin içerik
 * güvenlik politikasında (CSP) SHA-256 özetiyle izin verilir. Bu metni değiştirirseniz
 * deploy/staging/remote.sh içindeki MAP_SCRIPT_HASH değerini de güncelleyin
 * (liveMapHtml.test.ts doğru değeri söyler).
 */
export const LIVE_MAP_SCRIPT = String.raw`
(function () {
  if (!window.L) { document.getElementById("fallback").style.display = "flex"; return; }
  var BUS_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v10H4z"/><path d="M4 11h16"/><circle cx="8" cy="18" r="1.6"/><circle cx="16" cy="18" r="1.6"/></svg>';
  var map = L.map("map", { zoomControl: true, attributionControl: true }).setView([39.0, 35.0], 5);
  map.attributionControl.setPrefix(false);
  var config = JSON.parse(document.getElementById("ogta-map-config").textContent);
  L.tileLayer(config.tileUrl, { maxZoom: 19, attribution: config.attribution }).addTo(map);

  var vehicles = {}, stopLayer = L.layerGroup().addTo(map);
  var plannedLine = L.polyline([], { color: "#64748b", weight: 4, opacity: 0.75, dashArray: "2 9", lineCap: "round", interactive: false }).addTo(map);
  var plannedKey = "";
  var trailLine = L.polyline([], { color: "#1d4ed8", weight: 4, opacity: 0.55, lineJoin: "round" }).addTo(map);
  var ownTrail = [], follow = true, firstFit = true, last = null, programmatic = false;

  var Recenter = L.Control.extend({
    options: { position: "bottomright" },
    onAdd: function () {
      var b = L.DomUtil.create("button", "recenter");
      b.type = "button"; b.title = "Servisi ortala"; b.setAttribute("aria-label", "Servisi ortala");
      b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="#1d4ed8" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="3.5"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/></svg>';
      L.DomEvent.disableClickPropagation(b);
      b.onclick = function () { follow = true; b.style.display = "none"; if (last) frame(last, true); };
      recenterButton = b;
      return b;
    }
  });
  var recenterButton = null;
  map.addControl(new Recenter());
  map.on("dragstart zoomstart", function () {
    if (programmatic) return;
    follow = false;
    if (recenterButton) recenterButton.style.display = "flex";
  });

  // Etiketler (durak adı, plaka, rota adı) sunucudan gelir; HTML olarak değil düz metin olarak basılır.
  function textNode(value) {
    var el = document.createElement("span");
    el.textContent = String(value).slice(0, 80);
    return el;
  }

  function busIcon(v) {
    var arrow = typeof v.headingDegrees === "number" ? '<div class="arrow" style="transform:rotate(' + v.headingDegrees + 'deg)"></div>' : "";
    return L.divIcon({ className: "", html: '<div class="bus' + (v.stale ? " stale" : "") + '">' + arrow + BUS_SVG + "</div>", iconSize: [34, 34], iconAnchor: [17, 17] });
  }

  function move(points, animate) {
    programmatic = true;
    if (points.length === 1) map.setView(points[0], Math.max(map.getZoom(), 15), { animate: animate });
    else map.fitBounds(L.latLngBounds(points), { padding: [36, 36], maxZoom: 16, animate: animate });
    setTimeout(function () { programmatic = false; }, 600);
  }

  function frame(data, animate) {
    var points = [];
    var focus = data.focusId && vehicles[data.focusId];
    if (focus) points.push(focus.getLatLng());
    else {
      Object.keys(vehicles).forEach(function (id) { points.push(vehicles[id].getLatLng()); });
      (data.stops || []).forEach(function (s) { points.push(L.latLng(s.latitude, s.longitude)); });
    }
    if (points.length) move(points, animate);
  }

  function render(data) {
    last = data;
    var seen = {};
    (data.vehicles || []).forEach(function (v) {
      if (typeof v.latitude !== "number" || typeof v.longitude !== "number") return;
      seen[v.id] = true;
      var marker = vehicles[v.id];
      if (!marker) {
        marker = vehicles[v.id] = L.marker([v.latitude, v.longitude], { icon: busIcon(v), zIndexOffset: 500 }).addTo(map);
        if (v.label) marker.bindTooltip(textNode(v.label), { permanent: true, direction: "top", offset: [0, -20], className: "tag" });
      } else {
        marker.setLatLng([v.latitude, v.longitude]);
        marker.setIcon(busIcon(v));
      }
    });
    Object.keys(vehicles).forEach(function (id) { if (!seen[id]) { map.removeLayer(vehicles[id]); delete vehicles[id]; } });

    stopLayer.clearLayers();
    (data.stops || []).forEach(function (s) {
      if (typeof s.latitude !== "number" || typeof s.longitude !== "number") return;
      var m = L.marker([s.latitude, s.longitude], { icon: L.divIcon({ className: "", html: '<div class="stop"></div>', iconSize: [16, 16], iconAnchor: [8, 8] }) });
      if (s.label) m.bindTooltip(textNode(s.label), { permanent: true, direction: "bottom", offset: [0, 8], className: "tag" });
      stopLayer.addLayer(m);
    });

    var planned = data.plannedPath || [];
    var nextKey = planned.length + ":" + (planned.length ? planned[0].join(",") + ":" + planned[planned.length - 1].join(",") : "");
    if (nextKey !== plannedKey) { plannedKey = nextKey; plannedLine.setLatLngs(planned); }

    var list = data.vehicles || [];
    if (data.trail && data.trail.length > 1) {
      trailLine.setLatLngs(data.trail.map(function (p) { return [p.latitude, p.longitude]; }));
    } else if (list.length === 1) {
      var p = [list[0].latitude, list[0].longitude], tail = ownTrail[ownTrail.length - 1];
      if (!tail || tail[0] !== p[0] || tail[1] !== p[1]) ownTrail.push(p);
      if (ownTrail.length > 400) ownTrail.shift();
      trailLine.setLatLngs(ownTrail);
    } else {
      trailLine.setLatLngs([]);
    }

    if (follow || firstFit) { frame(data, !firstFit); firstFit = false; }
  }

  function onMessage(event) {
    // Yalnızca haritayı gömen sayfadan gelen veriyi kabul et; başka pencereler haritaya veri basamasın.
    if (window.parent !== window && event.source !== window.parent) return;
    var payload = event.data;
    try { if (typeof payload === "string") payload = JSON.parse(payload); } catch (e) { return; }
    if (payload && payload.type === "ogta-map") render(payload.data || { vehicles: [] });
  }
  window.addEventListener("message", onMessage);
  document.addEventListener("message", onMessage);
  window.__ogtaRender = render;
  setTimeout(function () { map.invalidateSize(); }, 200);
  window.addEventListener("resize", function () { map.invalidateSize(); });

  var ready = JSON.stringify({ type: "ogta-map-ready" });
  if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(ready);
  else if (window.parent && window.parent !== window) window.parent.postMessage(ready, "*");
})();
`;

export function liveMapHtml(options?: { tileUrl?: string; attribution?: string; dark?: boolean }) {
  const tileUrl = options?.tileUrl || DEFAULT_TILE_URL;
  const attribution = options?.attribution || DEFAULT_ATTRIBUTION;
  // Ayarlar çalıştırılmayan bir veri bloğunda taşınır; "<" kaçışı bloğun erken kapanmasını önler.
  const config = JSON.stringify({ tileUrl, attribution }).replace(/</g, "\\u003c");
  return `<!doctype html>
<html lang="tr">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" />
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" integrity="sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=" crossorigin="" />
<style>
  html, body, #map { height: 100%; margin: 0; padding: 0; background: #e8ecf5; }
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
  #fallback { position: absolute; inset: 0; display: none; align-items: center; justify-content: center; padding: 16px; text-align: center; color: #5b6478; font-size: 13px; font-weight: 600; }
  .bus { width: 34px; height: 34px; border-radius: 17px; background: #1d4ed8; border: 3px solid #fff; box-shadow: 0 2px 8px rgba(15,23,42,.35); display: flex; align-items: center; justify-content: center; box-sizing: border-box; }
  .bus.stale { background: #94a3b8; }
  .bus svg { width: 16px; height: 16px; }
  .bus .arrow { position: absolute; inset: -9px; pointer-events: none; }
  .bus .arrow::before { content: ""; position: absolute; left: 50%; top: 0; margin-left: -5px; border-left: 5px solid transparent; border-right: 5px solid transparent; border-bottom: 8px solid #1d4ed8; }
  .bus.stale .arrow::before { border-bottom-color: #94a3b8; }
  .stop { width: 16px; height: 16px; border-radius: 8px; background: #fff; border: 4px solid #ea580c; box-sizing: border-box; box-shadow: 0 1px 4px rgba(15,23,42,.3); }
  .leaflet-tooltip.tag { background: #fff; border: 0; border-radius: 8px; padding: 2px 7px; font-size: 11px; font-weight: 700; color: #0f172a; box-shadow: 0 1px 5px rgba(15,23,42,.25); }
  .leaflet-tooltip.tag::before { display: none; }
  .recenter { width: 34px; height: 34px; border-radius: 8px; border: 0; background: #fff; box-shadow: 0 1px 5px rgba(15,23,42,.3); display: none; align-items: center; justify-content: center; cursor: pointer; padding: 0; }
  .recenter svg { width: 18px; height: 18px; }
  .leaflet-control-attribution { font-size: 9px; }
</style>
</head>
<body>
<div id="map"></div>
<div id="fallback">Harita yüklenemedi. İnternet bağlantınızı kontrol edin.</div>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js" integrity="sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=" crossorigin=""></script>
<script id="ogta-map-config" type="application/json">${config}</script>
<script>${LIVE_MAP_SCRIPT}</script>
</body>
</html>`;
}
