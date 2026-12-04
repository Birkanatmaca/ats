import { createElement, useEffect, useMemo, useRef, useState } from "react";
import { View } from "react-native";
import { liveMapHtml } from "@/features/transport/liveMapHtml";
import {
  MAP_TILE_ATTRIBUTION,
  MAP_TILE_URL,
  MapLink,
  MapPlaceholder,
  mapMessage,
  mapStyles,
  toMapData,
  type ServiceLiveMapProps
} from "@/features/transport/liveMapShared";

/** Servis araçlarını canlı haritada gösterir (tarayıcı: iframe içinde Leaflet). */
export function ServiceLiveMap(props: ServiceLiveMapProps) {
  const { height = 220, linkLabel, emptyText } = props;
  const frame = useRef<HTMLIFrameElement | null>(null);
  // Her "hazır" mesajında artar; harita yeniden yüklendiğinde veri tekrar gönderilir.
  const [ready, setReady] = useState(0);
  const html = useMemo(() => liveMapHtml({ tileUrl: MAP_TILE_URL, attribution: MAP_TILE_ATTRIBUTION }), []);
  const data = toMapData(props);
  const message = mapMessage(data);
  const hasVehicles = data.vehicles.length > 0;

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

  if (!hasVehicles) return <MapPlaceholder text={emptyText} />;

  return (
    <View style={mapStyles.wrap}>
      <View style={[mapStyles.frame, { height }]}>
        {createElement("iframe", {
          ref: frame,
          // sandbox: harita uygulamanın kaynağından yalıtılır; içindeki betik oturum bilgisine erişemez.
          sandbox: "allow-scripts",
          srcDoc: html,
          title: "Servis canlı harita",
          style: { border: 0, width: "100%", height: "100%", display: "block" }
        })}
      </View>
      <MapLink data={data} label={linkLabel} />
    </View>
  );
}
