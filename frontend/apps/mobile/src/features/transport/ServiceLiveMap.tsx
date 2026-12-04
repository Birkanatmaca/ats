import { useEffect, useMemo, useRef, useState } from "react";
import { View } from "react-native";
import { WebView } from "react-native-webview";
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

/** Servis araçlarını canlı haritada gösterir (yerel uygulama: WebView içinde Leaflet). */
export function ServiceLiveMap(props: ServiceLiveMapProps) {
  const { height = 220, linkLabel, emptyText } = props;
  const webview = useRef<WebView>(null);
  // Her "hazır" mesajında artar; harita yeniden yüklendiğinde veri tekrar gönderilir.
  const [ready, setReady] = useState(0);
  const html = useMemo(() => liveMapHtml({ tileUrl: MAP_TILE_URL, attribution: MAP_TILE_ATTRIBUTION }), []);
  const data = toMapData(props);
  const message = mapMessage(data);

  useEffect(() => {
    if (!ready) return;
    webview.current?.injectJavaScript(`window.__ogtaRender && window.__ogtaRender(${JSON.stringify(data)}); true;`);
    // `message` veriyi tümüyle temsil eder; nesne kimliği her çizimde değiştiği için ona bağlanıyoruz.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, message]);

  if (data.vehicles.length === 0) return <MapPlaceholder text={emptyText} />;

  return (
    <View style={mapStyles.wrap}>
      <View accessibilityLabel="Servis canlı harita" style={[mapStyles.frame, { height }]}>
        <WebView
          ref={webview}
          // Karo sunucuları kaynağı belli olmayan istekleri reddedebildiği için bir temel adres veriyoruz.
          source={{ html, baseUrl: "https://mobile.ogtasis.com/" }}
          originWhitelist={["https://mobile.ogtasis.com"]}
          javaScriptEnabled
          domStorageEnabled
          scrollEnabled={false}
          nestedScrollEnabled
          setSupportMultipleWindows={false}
          onMessage={(event) => {
            if (event.nativeEvent.data.includes("ogta-map-ready")) setReady((tick) => tick + 1);
          }}
          onShouldStartLoadWithRequest={(request) => request.url.startsWith("https://mobile.ogtasis.com") || request.url === "about:blank"}
          style={{ flex: 1, backgroundColor: "transparent" }}
        />
      </View>
      <MapLink data={data} label={linkLabel} />
    </View>
  );
}
