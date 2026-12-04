import { MapPinned } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { ServiceTripLocation } from "../../lib/api";
import { liveMapHtml, type LiveMapData } from "./liveMapHtml";
import "./ServiceLiveMap.css";

type StopPoint = {
  latitude?: number | null;
  longitude?: number | null;
  label?: string;
};

const TILE_URL = (import.meta.env.VITE_MAP_TILE_URL as string | undefined) || undefined;
const TILE_ATTRIBUTION = (import.meta.env.VITE_MAP_TILE_ATTRIBUTION as string | undefined) || undefined;

function isCoordinate(latitude?: number | null, longitude?: number | null): boolean {
  return typeof latitude === "number" && Number.isFinite(latitude) && typeof longitude === "number" && Number.isFinite(longitude);
}

function sortLocations(locations: ServiceTripLocation[]) {
  return [...locations]
    .filter((location) => isCoordinate(location.latitude, location.longitude))
    .sort((a, b) => new Date(a.capturedAt).getTime() - new Date(b.capturedAt).getTime());
}

/** Servis aracını, izlediği yolu ve hedef durağı gerçek harita üzerinde gösterir. */
export function ServiceLiveMap({
  locations = [],
  lastLocation,
  stop,
  stale = false,
  compact = false,
  vehicleLabel,
  plannedPath
}: {
  locations?: ServiceTripLocation[];
  lastLocation?: ServiceTripLocation | null;
  stop?: StopPoint | null;
  stale?: boolean;
  compact?: boolean;
  vehicleLabel?: string;
  /** Rotanın planlanan güzergahı; kesikli çizgiyle gösterilir. */
  plannedPath?: [number, number][];
}) {
  const frame = useRef<HTMLIFrameElement | null>(null);
  // Her "hazır" mesajında artar; harita yeniden yüklendiğinde veri tekrar gönderilir.
  const [ready, setReady] = useState(0);
  const html = useMemo(() => liveMapHtml({ tileUrl: TILE_URL, attribution: TILE_ATTRIBUTION }), []);

  const track = sortLocations(locations);
  const latest = lastLocation && isCoordinate(lastLocation.latitude, lastLocation.longitude) ? lastLocation : track[track.length - 1] ?? null;
  const hasStop = isCoordinate(stop?.latitude, stop?.longitude);

  const data: LiveMapData = {
    vehicles: latest
      ? [
          {
            id: latest.tripId || "vehicle",
            latitude: latest.latitude,
            longitude: latest.longitude,
            headingDegrees: latest.headingDegrees,
            label: vehicleLabel,
            stale
          }
        ]
      : [],
    stops: hasStop ? [{ latitude: stop!.latitude!, longitude: stop!.longitude!, label: stop?.label || "Durak" }] : [],
    plannedPath,
    trail: track.length > 1 ? track.map((location) => ({ latitude: location.latitude, longitude: location.longitude })) : undefined
  };
  const message = JSON.stringify({ type: "ogta-map", data });
  const hasMap = data.vehicles.length > 0 || hasStop;


  useEffect(() => {
    function onMessage(event: MessageEvent) {
      if (event.source !== frame.current?.contentWindow) return;
      if (typeof event.data === "string" && event.data.includes("ogta-map-ready")) setReady((tick) => tick + 1);
    }
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  useEffect(() => {
    if (ready) frame.current?.contentWindow?.postMessage(message, "*");
  }, [ready, message]);

  if (!hasMap) {
    return (
      <div className={`service-live-map-canvas service-live-map-canvas--empty${compact ? " is-compact" : ""}`}>
        <MapPinned size={18} />
        <span>Canlı konum henüz paylaşılmadı.</span>
      </div>
    );
  }

  const linkPoint = latest ?? (hasStop ? { latitude: stop!.latitude!, longitude: stop!.longitude! } : null);

  return (
    <div className={`service-live-map-canvas${compact ? " is-compact" : ""}${stale ? " is-stale" : ""}`}>
      {/* sandbox: harita panelin kaynağından yalıtılır; içindeki betik oturum bilgisine (localStorage) erişemez. */}
      <iframe className="service-live-map-frame" ref={frame} sandbox="allow-scripts" srcDoc={html} title="Servis canlı harita" />
      <div className="service-live-map-meta">
        <span>{latest ? "Araç" : "Araç konumu bekleniyor"}</span>
        {track.length > 1 ? <span>{track.length} konum</span> : null}
        {hasStop ? <span>{stop?.label || "Durak"}</span> : null}
        {stale ? <span className="is-warning">Gecikmiş</span> : null}
        {linkPoint ? (
          <a href={`https://www.google.com/maps/search/?api=1&query=${linkPoint.latitude},${linkPoint.longitude}`} rel="noreferrer" target="_blank">
            Haritada aç
          </a>
        ) : null}
      </div>
    </div>
  );
}
