/**
 * Servis rotası editörünün yol tarifi yardımcıları.
 *
 * Varsayılan olarak herkese açık OSRM ve Nominatim sunucuları kullanılır; bunlar deneme içindir.
 * Gerçek kullanımda kendi sunucunuzu ya da ücretli bir sağlayıcıyı VITE_ROUTING_URL /
 * VITE_GEOCODING_URL ile gösterin (ikisi de aynı API biçimini konuşmalıdır).
 * Dışarıya yalnızca durak koordinatları ve aranan adres metni gider; öğrenci bilgisi gitmez.
 */
export type LatLng = [number, number];

const ROUTING_URL = ((import.meta.env.VITE_ROUTING_URL as string | undefined) || "https://router.project-osrm.org").replace(/\/$/, "");
const GEOCODING_URL = ((import.meta.env.VITE_GEOCODING_URL as string | undefined) || "https://nominatim.openstreetmap.org").replace(/\/$/, "");

/** Kayıtta tutulacak en fazla güzergah noktası; sunucu sınırının (6000) çok altında kalır. */
const MAX_PATH_POINTS = 900;

export type RoutedPath = {
  points: LatLng[];
  distanceMeters: number;
  durationSeconds: number;
  /** Verilen ardışık noktalar arasındaki süre/mesafe; uzunluğu nokta sayısı - 1'dir. */
  legs: { distanceMeters: number; durationSeconds: number }[];
};

function coordinateList(points: LatLng[]) {
  return points.map(([lat, lng]) => `${lng.toFixed(6)},${lat.toFixed(6)}`).join(";");
}

export function haversineMeters(a: LatLng, b: LatLng) {
  const rad = Math.PI / 180;
  const dLat = (b[0] - a[0]) * rad;
  const dLng = (b[1] - a[1]) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(dLng / 2) ** 2;
  return 6371000 * 2 * Math.asin(Math.sqrt(h));
}

/** Noktanın a-b doğru parçasına uzaklığı (metre, küçük alanlar için düzlem yaklaşımı). */
function segmentDistanceMeters(p: LatLng, a: LatLng, b: LatLng) {
  const scale = Math.cos((p[0] * Math.PI) / 180);
  const px = (p[1] - a[1]) * scale;
  const py = p[0] - a[0];
  const bx = (b[1] - a[1]) * scale;
  const by = b[0] - a[0];
  const lengthSq = bx * bx + by * by;
  const t = lengthSq === 0 ? 0 : Math.max(0, Math.min(1, (px * bx + py * by) / lengthSq));
  const dx = px - bx * t;
  const dy = py - by * t;
  return Math.sqrt(dx * dx + dy * dy) * 111_320;
}

/** Douglas-Peucker: çizginin şeklini bozmadan nokta sayısını azaltır. */
function simplify(points: LatLng[], toleranceMeters: number): LatLng[] {
  if (points.length <= 2) return points;
  const keep = new Uint8Array(points.length);
  keep[0] = 1;
  keep[points.length - 1] = 1;
  const stack: [number, number][] = [[0, points.length - 1]];
  while (stack.length) {
    const [start, end] = stack.pop()!;
    let worst = 0;
    let worstIndex = -1;
    for (let index = start + 1; index < end; index++) {
      const distance = segmentDistanceMeters(points[index], points[start], points[end]);
      if (distance > worst) {
        worst = distance;
        worstIndex = index;
      }
    }
    if (worstIndex >= 0 && worst > toleranceMeters) {
      keep[worstIndex] = 1;
      stack.push([start, worstIndex], [worstIndex, end]);
    }
  }
  return points.filter((_, index) => keep[index]);
}

export function compactPath(points: LatLng[]): LatLng[] {
  let tolerance = 3;
  let out = simplify(points, tolerance);
  while (out.length > MAX_PATH_POINTS && tolerance < 200) {
    tolerance *= 2;
    out = simplify(points, tolerance);
  }
  return out.map(([lat, lng]) => [Number(lat.toFixed(6)), Number(lng.toFixed(6))] as LatLng);
}

/** Noktaları verilen sırayla yol üzerinden birleştirir. */
export async function routeThrough(points: LatLng[], signal?: AbortSignal): Promise<RoutedPath> {
  const response = await fetch(
    `${ROUTING_URL}/route/v1/driving/${coordinateList(points)}?overview=full&geometries=geojson&steps=false&continue_straight=false`,
    { signal }
  );
  const body = await response.json().catch(() => null);
  const route = body?.routes?.[0];
  if (!response.ok || body?.code !== "Ok" || !route) {
    throw new Error(body?.code === "NoRoute" ? "Bu noktalar arasında araç yolu bulunamadı." : "Yol tarifi servisine ulaşılamadı.");
  }
  return {
    points: (route.geometry.coordinates as [number, number][]).map(([lng, lat]) => [lat, lng] as LatLng),
    distanceMeters: route.distance,
    durationSeconds: route.duration,
    legs: (route.legs as { distance: number; duration: number }[]).map((leg) => ({
      distanceMeters: leg.distance,
      durationSeconds: leg.duration
    }))
  };
}

/** Yol tarifi alınamadığında kuş uçuşu sıralama: sondan (okuldan) geriye en yakın komşu. */
function nearestNeighbourOrder(points: LatLng[]): number[] {
  const last = points.length - 1;
  const remaining = new Set(points.map((_, index) => index).filter((index) => index !== last));
  const reversed = [last];
  let current = last;
  while (remaining.size) {
    let best = -1;
    let bestDistance = Infinity;
    remaining.forEach((index) => {
      const distance = haversineMeters(points[current], points[index]);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = index;
      }
    });
    remaining.delete(best);
    reversed.push(best);
    current = best;
  }
  return reversed.reverse();
}

/**
 * Durakları en kısa sürüşü verecek şekilde sıralar. Son nokta (okul) yerinde kalır,
 * başlangıç durağını servis kendisi seçer. Dönen dizi, yeni sıradaki eski indekslerdir.
 */
export async function optimizeStopOrder(points: LatLng[], signal?: AbortSignal): Promise<{ order: number[]; exact: boolean }> {
  if (points.length < 3) return { order: points.map((_, index) => index), exact: true };
  try {
    const response = await fetch(
      `${ROUTING_URL}/trip/v1/driving/${coordinateList(points)}?roundtrip=false&source=any&destination=last&overview=false`,
      { signal }
    );
    const body = await response.json();
    if (!response.ok || body?.code !== "Ok") throw new Error("trip failed");
    const order = new Array<number>(points.length);
    (body.waypoints as { waypoint_index: number }[]).forEach((waypoint, inputIndex) => {
      order[waypoint.waypoint_index] = inputIndex;
    });
    if (order.some((value) => value === undefined)) throw new Error("trip incomplete");
    return { order, exact: true };
  } catch (error) {
    if ((error as Error).name === "AbortError") throw error;
    return { order: nearestNeighbourOrder(points), exact: false };
  }
}

/** Haritada tıklanan yerin kısa adı (sokak/mahalle); bulunamazsa null. */
export async function placeName(point: LatLng, signal?: AbortSignal): Promise<string | null> {
  try {
    const response = await fetch(
      `${GEOCODING_URL}/reverse?format=jsonv2&lat=${point[0].toFixed(6)}&lon=${point[1].toFixed(6)}&zoom=17&accept-language=tr`,
      { signal }
    );
    if (!response.ok) return null;
    const body = await response.json();
    const address = body?.address ?? {};
    const primary = body?.name || address.road || address.pedestrian || address.neighbourhood;
    const area = address.suburb || address.neighbourhood || address.quarter;
    if (!primary) return area ?? null;
    return area && area !== primary ? `${primary}, ${area}` : primary;
  } catch {
    return null;
  }
}

export type PlaceResult = { title: string; subtitle: string; point: LatLng };

const SUGGEST_URL = ((import.meta.env.VITE_SUGGEST_URL as string | undefined) || "https://photon.komoot.io").replace(/\/$/, "");

/**
 * Yazdıkça adres önerisi (Photon). `near` verilirse yakındaki sonuçlar öne alınır.
 * Sonuçlar Türkiye sınırlarıyla kısıtlıdır.
 */
export async function suggestPlaces(query: string, near?: LatLng, signal?: AbortSignal): Promise<PlaceResult[]> {
  const bias = near ? `&lat=${near[0].toFixed(4)}&lon=${near[1].toFixed(4)}` : "";
  const response = await fetch(`${SUGGEST_URL}/api/?q=${encodeURIComponent(query)}&limit=6&bbox=25.5,35.8,44.9,42.2${bias}`, { signal });
  if (!response.ok) throw new Error("Adres önerisi alınamadı.");
  const body = (await response.json()) as {
    features: { geometry: { coordinates: [number, number] }; properties: Record<string, string | undefined> }[];
  };
  const seen = new Set<string>();
  const results: PlaceResult[] = [];
  for (const feature of body.features ?? []) {
    const props = feature.properties;
    const title = props.name || [props.street, props.housenumber].filter(Boolean).join(" ") || props.district || props.city;
    if (!title) continue;
    const subtitle = [props.name ? props.street : undefined, props.district, props.city, props.state]
      .filter((part, index, all) => part && part !== title && all.indexOf(part) === index)
      .join(", ");
    const [lng, lat] = feature.geometry.coordinates;
    const key = `${title}|${subtitle}|${lat.toFixed(3)}|${lng.toFixed(3)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    results.push({ title, subtitle, point: [lat, lng] });
  }
  return results;
}

/** Tam adres araması (Nominatim); öneriler yetmediğinde Enter ile kullanılır. */
export async function searchPlaces(query: string, signal?: AbortSignal): Promise<PlaceResult[]> {
  const response = await fetch(
    `${GEOCODING_URL}/search?format=jsonv2&limit=6&countrycodes=tr&accept-language=tr&q=${encodeURIComponent(query)}`,
    { signal }
  );
  if (!response.ok) throw new Error("Adres araması yapılamadı.");
  const body = (await response.json()) as { display_name: string; lat: string; lon: string }[];
  return body.map((item) => {
    const [title, ...rest] = item.display_name.split(", ");
    return { title, subtitle: rest.slice(0, 3).join(", "), point: [Number(item.lat), Number(item.lon)] as LatLng };
  });
}

/**
 * Yeni durağın, toplam yolu en az uzatacağı sırayı bulur (kuş uçuşu mesafeyle).
 * Son durak (okul) yerinde kalır; dönen değer 0..stops.length-1 arasıdır.
 */
export function cheapestInsertion(stops: LatLng[], point: LatLng): number {
  let best = 0;
  let bestCost = haversineMeters(point, stops[0]);
  for (let index = 1; index < stops.length; index++) {
    const cost = haversineMeters(stops[index - 1], point) + haversineMeters(point, stops[index]) - haversineMeters(stops[index - 1], stops[index]);
    if (cost < bestCost) {
      bestCost = cost;
      best = index;
    }
  }
  return best;
}

/** Çizgi üzerinde verilen noktaya en yakın köşenin indeksi; `from` ile aramayı ileriye sınırlar. */
export function nearestPathIndex(points: LatLng[], target: LatLng, from = 0): number {
  let best = from;
  let bestDistance = Infinity;
  for (let index = from; index < points.length; index++) {
    const distance = haversineMeters(points[index], target);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = index;
    }
  }
  return best;
}

export function formatDistance(meters?: number) {
  if (!meters) return "—";
  return meters >= 1000 ? `${(meters / 1000).toFixed(1).replace(".", ",")} km` : `${Math.round(meters)} m`;
}

export function formatDuration(seconds?: number) {
  if (!seconds) return "—";
  const minutes = Math.max(1, Math.round(seconds / 60));
  if (minutes < 60) return `${minutes} dk`;
  return `${Math.floor(minutes / 60)} sa ${minutes % 60} dk`;
}

/** "07:35" → dakika; geçersizse null. */
export function parseClock(value: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  return hours * 60 + minutes;
}

export function formatClock(totalMinutes: number) {
  const wrapped = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(wrapped / 60)).padStart(2, "0")}:${String(wrapped % 60).padStart(2, "0")}`;
}
