import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { ArrowDown, ArrowUp, Clock, GripVertical, ListOrdered, LocateFixed, MapPin, Plus, Route as RouteIcon, Search, Trash2, Undo2, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "../../../lib/api";
import type { ServiceDirection, ServicePathLeg, ServiceRoute, ServiceStaff, ServiceVehicle } from "../../../lib/api";
import {
  cheapestInsertion,
  compactPath,
  formatClock,
  formatDistance,
  formatDuration,
  haversineMeters,
  nearestPathIndex,
  optimizeStopOrder,
  parseClock,
  placeName,
  routeThrough,
  searchPlaces,
  suggestPlaces,
  type LatLng,
  type PlaceResult
} from "../services/routing";
import "./ServiceRouteEditor.css";

type LegKey = "outbound" | "return";

type StopDraft = {
  key: string;
  id?: string;
  name: string;
  plannedTime: string;
  lat: number | null;
  lng: number | null;
};

type Via = { afterStop: number; lat: number; lng: number };

type Draft = {
  name: string;
  direction: ServiceDirection;
  vehicleId: string;
  driverId: string;
  stops: StopDraft[];
  via: Record<LegKey, Via[]>;
};

type ComputedLeg = {
  points: LatLng[];
  distanceMeters: number;
  durationSeconds: number;
  /** Ayak sırasındaki ardışık duraklar arası süre (saniye); bilinmiyorsa boş. */
  stopLegSeconds: number[];
  /** Yol tarifi alınamadı; duraklar düz çizgiyle birleştirildi. */
  straight?: boolean;
};

type FlatNode = { kind: "stop"; stopIndex: number; point: LatLng } | { kind: "via"; viaIndex: number; point: LatLng };

const TILE_URL = (import.meta.env.VITE_MAP_TILE_URL as string | undefined) || "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const TILE_ATTRIBUTION = (import.meta.env.VITE_MAP_TILE_ATTRIBUTION as string | undefined) || "&copy; OpenStreetMap katkıda bulunanlar";
const DWELL_SECONDS = 60;
const LEG_LABEL: Record<LegKey, string> = { outbound: "Gidiş", return: "Dönüş" };
const DIRECTION_OPTIONS: { value: ServiceDirection; label: string }[] = [
  { value: "both", label: "Gidiş ve dönüş" },
  { value: "morning", label: "Yalnızca gidiş (sabah)" },
  { value: "evening", label: "Yalnızca dönüş (akşam)" }
];

let keySeed = 0;
const nextKey = () => `stop-${++keySeed}`;

function legsFor(direction: ServiceDirection): LegKey[] {
  if (direction === "morning") return ["outbound"];
  if (direction === "evening") return ["return"];
  return ["outbound", "return"];
}

function draftFromRoute(route: ServiceRoute): Draft {
  const toVia = (leg?: ServicePathLeg): Via[] =>
    (leg?.via ?? []).map((item) => ({ afterStop: item.afterStop, lat: item.latitude, lng: item.longitude }));
  return {
    name: route.name,
    direction: route.direction,
    vehicleId: route.vehicleId ?? "",
    driverId: route.driverId ?? "",
    stops: [...route.stops]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((stop) => ({
        key: nextKey(),
        id: stop.id,
        name: stop.name,
        plannedTime: stop.plannedTime,
        lat: typeof stop.latitude === "number" ? stop.latitude : null,
        lng: typeof stop.longitude === "number" ? stop.longitude : null
      })),
    via: { outbound: toVia(route.path?.outbound), return: toVia(route.path?.return) }
  };
}

function savedLeg(leg?: ServicePathLeg): ComputedLeg | null {
  if (!leg || leg.points.length < 2) return null;
  return { points: leg.points, distanceMeters: leg.distanceMeters ?? 0, durationSeconds: leg.durationSeconds ?? 0, stopLegSeconds: [] };
}

/** Konumu olan durakları ayak sırasına göre verir (dönüşte ters). */
function locatedStops(stops: StopDraft[], leg: LegKey) {
  const located = stops.filter((stop) => stop.lat != null && stop.lng != null);
  return leg === "return" ? [...located].reverse() : located;
}

/** Durakları ve aralarındaki elle eklenmiş ara noktaları gezilecek sıraya dizer. */
function flatten(stops: StopDraft[], via: Via[], leg: LegKey): FlatNode[] {
  const ordered = locatedStops(stops, leg);
  const nodes: FlatNode[] = [];
  ordered.forEach((stop, stopIndex) => {
    nodes.push({ kind: "stop", stopIndex, point: [stop.lat!, stop.lng!] });
    if (stopIndex === ordered.length - 1) return;
    via.forEach((item, viaIndex) => {
      if (item.afterStop === stopIndex) nodes.push({ kind: "via", viaIndex, point: [item.lat, item.lng] });
    });
  });
  return nodes;
}

function straightLeg(nodes: FlatNode[]): ComputedLeg {
  const points = nodes.map((node) => node.point);
  const stopLegSeconds: number[] = [];
  let total = 0;
  let sinceStop = 0;
  for (let index = 1; index < nodes.length; index++) {
    const meters = haversineMeters(nodes[index - 1].point, nodes[index].point) * 1.3;
    total += meters;
    sinceStop += meters / (25 / 3.6);
    if (nodes[index].kind === "stop") {
      stopLegSeconds.push(sinceStop);
      sinceStop = 0;
    }
  }
  return { points, distanceMeters: total, durationSeconds: total / (25 / 3.6), stopLegSeconds, straight: true };
}

function stopIcon(label: string, variant: "start" | "middle" | "end" | "muted") {
  return L.divIcon({
    className: "",
    html: `<div class="sre-stop sre-stop--${variant}">${label}</div>`,
    iconSize: [30, 30],
    iconAnchor: [15, 15]
  });
}

const previewIcon = L.divIcon({ className: "", html: '<div class="sre-preview"></div>', iconSize: [22, 22], iconAnchor: [11, 11] });
/** Leaflet metin içeriğini HTML olarak basar; durak ve yer adları dış servislerden gelebildiği için düz metne çevrilir. */
function plainText(value: string) {
  const element = document.createElement("span");
  element.textContent = value;
  return element;
}

const viaIcon = L.divIcon({ className: "", html: '<div class="sre-via"></div>', iconSize: [16, 16], iconAnchor: [8, 8] });

export function ServiceRouteEditor() {
  const [routes, setRoutes] = useState<ServiceRoute[]>([]);
  const [vehicles, setVehicles] = useState<ServiceVehicle[]>([]);
  const [staff, setStaff] = useState<ServiceStaff[]>([]);
  const [routeId, setRouteId] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [computed, setComputed] = useState<Partial<Record<LegKey, ComputedLeg | null>>>({});
  const [activeLeg, setActiveLeg] = useState<LegKey>("outbound");
  const [keepLastAsSchool, setKeepLastAsSchool] = useState(true);
  const [placingKey, setPlacingKey] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [routing, setRouting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [newName, setNewName] = useState("");
  const [creating, setCreating] = useState(false);
  const [query, setQuery] = useState("");
  const [places, setPlaces] = useState<PlaceResult[]>([]);
  const [searching, setSearching] = useState(false);
  /** Aramadan seçilip haritada gösterilen, henüz durak yapılmamış yer. */
  const [preview, setPreview] = useState<PlaceResult | null>(null);
  const [dragKey, setDragKey] = useState<string | null>(null);
  const [overKey, setOverKey] = useState<string | null>(null);
  const [undoCount, setUndoCount] = useState(0);
  const history = useRef<{ stack: Draft[]; tag: string; at: number }>({ stack: [], tag: "", at: 0 });

  const mapNode = useRef<HTMLDivElement | null>(null);
  const map = useRef<L.Map | null>(null);
  const layers = useRef<{ route: L.LayerGroup; markers: L.LayerGroup } | null>(null);
  const fitPending = useRef(true);

  const selectedRoute = routes.find((route) => route.id === routeId);
  const legs = useMemo(() => (draft ? legsFor(draft.direction) : []), [draft?.direction]);
  const shownLeg: LegKey = legs.includes(activeLeg) ? activeLeg : legs[0] ?? "outbound";

  /* ---------- veri ---------- */

  const openRoute = useCallback((route: ServiceRoute | undefined) => {
    setRouteId(route?.id ?? "");
    setDraft(route ? draftFromRoute(route) : null);
    setComputed(route ? { outbound: savedLeg(route.path?.outbound), return: savedLeg(route.path?.return) } : {});
        setPlacingKey(null);
    setPreview(null);
    setDirty(false);
    history.current = { stack: [], tag: "", at: 0 };
    setUndoCount(0);
    fitPending.current = true;
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const [routeList, vehicleList, staffList] = await Promise.all([api.serviceRoutes(), api.serviceVehicles(), api.serviceStaff()]);
        if (cancelled) return;
        setRoutes(routeList ?? []);
        setVehicles(vehicleList ?? []);
        setStaff(staffList ?? []);
        openRoute((routeList ?? [])[0]);
      } catch (loadError) {
        if (!cancelled) setError(loadError instanceof Error ? loadError.message : "Rotalar alınamadı.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [openRoute]);

  /** `tag`: aynı alana art arda yazılan harfler tek bir geri alma adımı sayılır. */
  function changeDraft(update: (current: Draft) => Draft, tag = "") {
    if (draft) {
      const now = Date.now();
      const record = history.current;
      if (!tag || tag !== record.tag || now - record.at > 1500) {
        record.stack.push(draft);
        if (record.stack.length > 40) record.stack.shift();
        setUndoCount(record.stack.length);
      }
      record.tag = tag;
      record.at = now;
    }
    setDraft((current) => (current ? update(current) : current));
    setDirty(true);
    setMessage(null);
  }

  function undo() {
    const previous = history.current.stack.pop();
    if (!previous) return;
    history.current.tag = "";
    setUndoCount(history.current.stack.length);
    setDraft(previous);
    setDirty(true);
    setMessage("Son değişiklik geri alındı.");
  }

  function switchRoute(nextId: string) {
    if (nextId === routeId) return;
    if (dirty && !window.confirm("Kaydedilmemiş değişiklikler var. Diğer rotaya geçilsin mi?")) return;
    setMessage(null);
    setError(null);
    openRoute(routes.find((route) => route.id === nextId));
  }

  async function createRoute(event: React.FormEvent) {
    event.preventDefault();
    const name = newName.trim();
    if (!name) return;
    if (dirty && !window.confirm("Kaydedilmemiş değişiklikler var. Yeni rota açılsın mı?")) return;
    setCreating(true);
    setError(null);
    try {
      const created = await api.createServiceRoute({ name, direction: "both", stops: [] });
      setRoutes((current) => [...current, created]);
      openRoute(created);
      setNewName("");
      setMessage(`${created.name} açıldı. Haritaya tıklayarak durak ekleyin; son durak okul olmalı.`);
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : "Rota oluşturulamadı.");
    } finally {
      setCreating(false);
    }
  }

  /* ---------- durak işlemleri ---------- */

  const clearViaNote = (current: Draft) =>
    current.via.outbound.length + current.via.return.length > 0 ? "Durak sırası değiştiği için elle yapılan yol düzeltmeleri sıfırlandı." : null;

  /**
   * Durak ekler. Rotada en az iki durak varsa ve "son durak okul" işaretliyse yeni durak,
   * güzergahı en az uzatacağı sıraya yerleştirilir; aksi halde sona eklenir.
   */
  function addStopAt(point: LatLng, name?: string) {
    if (!draft) return;
    const key = nextKey();
    const located = draft.stops.filter((stop) => stop.lat != null);
    const smart = keepLastAsSchool && located.length >= 2;
    const position = smart
      ? cheapestInsertion(
          located.map((stop) => [stop.lat!, stop.lng!] as LatLng),
          point
        )
      : located.length; // konumlu duraklar içindeki yeri
    const listIndex = position < located.length ? draft.stops.indexOf(located[position]) : draft.stops.length;
    const reversePosition = located.length - position;
    const neighbour = draft.stops[listIndex - 1] ?? draft.stops[listIndex];
    const fallbackName = `Durak ${draft.stops.length + 1}`;
    const stop: StopDraft = {
      key,
      name: name?.trim() || fallbackName,
      plannedTime: neighbour?.plannedTime || "07:30",
      lat: point[0],
      lng: point[1]
    };
    changeDraft((current) => {
      const stops = [...current.stops];
      stops.splice(listIndex, 0, stop);
      return {
        ...current,
        stops,
        via: {
          outbound: current.via.outbound.map((item) => (item.afterStop >= position ? { ...item, afterStop: item.afterStop + 1 } : item)),
          return: current.via.return.map((item) => (item.afterStop >= reversePosition ? { ...item, afterStop: item.afterStop + 1 } : item))
        }
      };
    });
    if (smart) setMessage(`${stop.name === fallbackName ? "Yeni durak" : stop.name} güzergahta en uygun yere, ${position + 1}. sıraya eklendi.`);
    if (stop.name !== fallbackName) return;
    void placeName(point).then((found) => {
      if (!found) return;
      setDraft((current) =>
        current
          ? { ...current, stops: current.stops.map((item) => (item.key === key && item.name === fallbackName ? { ...item, name: found } : item)) }
          : current
      );
    });
  }

  function addPlaceAsStop(place: PlaceResult) {
    addStopAt(place.point, place.title);
    map.current?.setView(place.point, Math.max(map.current.getZoom(), 16));
    setPreview(null);
    setPlaces([]);
    setQuery("");
  }

  function showPlace(place: PlaceResult) {
    map.current?.setView(place.point, 17);
    setPreview(place);
    setPlaces([]);
  }

  function dropStop(targetKey: string) {
    const moving = dragKey;
    setDragKey(null);
    setOverKey(null);
    if (!moving || moving === targetKey) return;
    restructure((stops) => {
      const from = stops.findIndex((stop) => stop.key === moving);
      const to = stops.findIndex((stop) => stop.key === targetKey);
      if (from < 0 || to < 0) return stops;
      const next = [...stops];
      const [item] = next.splice(from, 1);
      next.splice(to, 0, item);
      return next;
    });
  }

  function focusStop(stop: StopDraft) {
    if (stop.lat != null && stop.lng != null) map.current?.setView([stop.lat, stop.lng], Math.max(map.current.getZoom(), 16));
  }

  function patchStop(key: string, patch: Partial<StopDraft>) {
    const typed = "name" in patch || "plannedTime" in patch;
    changeDraft(
      (current) => ({ ...current, stops: current.stops.map((stop) => (stop.key === key ? { ...stop, ...patch } : stop)) }),
      typed ? `stop:${key}:${Object.keys(patch).join(",")}` : ""
    );
  }

  function restructure(update: (stops: StopDraft[]) => StopDraft[], note?: string) {
    if (!draft) return;
    const viaNote = clearViaNote(draft);
    changeDraft((current) => ({ ...current, stops: update(current.stops), via: { outbound: [], return: [] } }));
    setMessage([note, viaNote].filter(Boolean).join(" ") || null);
  }

  function moveStop(key: string, delta: number) {
    restructure((stops) => {
      const index = stops.findIndex((stop) => stop.key === key);
      const target = index + delta;
      if (index < 0 || target < 0 || target >= stops.length) return stops;
      const next = [...stops];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }

  function removeStop(key: string) {
    if (!draft) return;
    const stop = draft.stops.find((item) => item.key === key);
    const riders = stop?.id ? (selectedRoute?.assignments ?? []).filter((item) => item.stopId === stop.id).length : 0;
    if (riders > 0 && !window.confirm(`${stop?.name} durağına ${riders} öğrenci atanmış. Durak silinirse bu öğrencilerin durağı boş kalır. Silinsin mi?`)) return;
    restructure((stops) => stops.filter((item) => item.key !== key));
  }

  async function autoOrder() {
    if (!draft) return;
    const located = draft.stops.filter((stop) => stop.lat != null);
    if (located.length < 3) {
      setMessage("Otomatik sıralama için haritada en az üç durak olmalı.");
      return;
    }
    setRouting(true);
    setError(null);
    try {
      const { order, exact } = await optimizeStopOrder(located.map((stop) => [stop.lat!, stop.lng!] as LatLng));
      const unlocated = draft.stops.filter((stop) => stop.lat == null);
      const reordered = order.map((index) => located[index]);
      restructure(
        () => [...reordered, ...unlocated],
        exact
          ? "Duraklar en kısa sürüşe göre sıralandı; son durak (okul) yerinde kaldı. İsterseniz saatleri yeniden hesaplayın."
          : "Yol tarifi servisi yanıt vermedi; duraklar kuş uçuşu mesafeye göre sıralandı."
      );
    } catch {
      setError("Otomatik sıralama yapılamadı.");
    } finally {
      setRouting(false);
    }
  }

  function computeTimes() {
    if (!draft) return;
    const located = draft.stops.filter((stop) => stop.lat != null);
    const legSeconds = computed.outbound?.stopLegSeconds ?? [];
    const arrival = parseClock(located[located.length - 1]?.plannedTime ?? "");
    if (located.length < 2 || legSeconds.length !== located.length - 1) {
      setMessage("Saatleri hesaplamak için gidiş güzergahının çizilmiş olması gerekir.");
      return;
    }
    if (arrival == null) {
      setError("Önce son durağın (okul) varış saatini SS:DD biçiminde girin.");
      return;
    }
    const times = new Map<string, string>();
    let cursor = arrival * 60;
    times.set(located[located.length - 1].key, formatClock(arrival));
    for (let index = located.length - 2; index >= 0; index--) {
      cursor -= legSeconds[index] + DWELL_SECONDS;
      times.set(located[index].key, formatClock(Math.floor(cursor / 60)));
    }
    changeDraft((current) => ({
      ...current,
      stops: current.stops.map((stop) => (times.has(stop.key) ? { ...stop, plannedTime: times.get(stop.key)! } : stop))
    }));
    setMessage(`Saatler okula ${formatClock(arrival)} varışa göre hesaplandı (her durakta 1 dk bekleme).`);
  }

  /* ---------- yol düzeltme noktaları ---------- */

  function addVia(leg: LegKey, point: LatLng) {
    if (!draft) return;
    const path = computed[leg]?.points ?? [];
    const nodes = flatten(draft.stops, draft.via[leg], leg);
    if (path.length < 2 || nodes.length < 2) return;
    const clicked = nearestPathIndex(path, point);
    let cursor = 0;
    let previous = 0;
    for (let index = 0; index < nodes.length - 1; index++) {
      cursor = nearestPathIndex(path, nodes[index].point, cursor);
      if (cursor <= clicked) previous = index;
    }
    const node = nodes[previous];
    const stopsBefore = nodes.slice(0, previous + 1).filter((item) => item.kind === "stop").length;
    const afterStop = stopsBefore - 1;
    const insertAt = node.kind === "via" ? node.viaIndex + 1 : draft.via[leg].filter((item) => item.afterStop < afterStop).length;
    changeDraft((current) => {
      const list = [...current.via[leg]];
      list.splice(insertAt, 0, { afterStop, lat: point[0], lng: point[1] });
      return { ...current, via: { ...current.via, [leg]: list } };
    });
  }

  function patchVia(leg: LegKey, index: number, point: LatLng | null) {
    changeDraft((current) => {
      const list = [...current.via[leg]];
      if (point) list[index] = { ...list[index], lat: point[0], lng: point[1] };
      else list.splice(index, 1);
      return { ...current, via: { ...current.via, [leg]: list } };
    });
  }

  function copyOutboundToReturn() {
    if (!draft) return;
    const count = locatedStops(draft.stops, "outbound").length;
    changeDraft((current) => ({
      ...current,
      via: {
        ...current.via,
        // Aynı noktalar ters sırayla: gidişte i. duraktan sonra gelen nokta, dönüşte (n-2-i). duraktan sonra gelir.
        return: [...current.via.outbound].reverse().map((item) => ({ ...item, afterStop: count - 2 - item.afterStop }))
      }
    }));
    setMessage("Dönüş güzergahı gidişteki düzeltmelerle yeniden oluşturuldu. Tek yönlü yollar için haritada kontrol edin.");
  }

  /* ---------- yol tarifi ---------- */

  const routeSignature = useMemo(() => {
    if (!draft) return "";
    return JSON.stringify(legs.map((leg) => [leg, flatten(draft.stops, draft.via[leg], leg).map((node) => node.point)]));
  }, [draft?.stops, draft?.via, legs]);

  useEffect(() => {
    if (!draft || !routeSignature) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setRouting(true);
      const next: Partial<Record<LegKey, ComputedLeg | null>> = {};
      let failed = false;
      for (const leg of legs) {
        const nodes = flatten(draft.stops, draft.via[leg], leg);
        if (nodes.length < 2) {
          next[leg] = null;
          continue;
        }
        try {
          const routed = await routeThrough(
            nodes.map((node) => node.point),
            controller.signal
          );
          const stopLegSeconds: number[] = [];
          let sinceStop = 0;
          routed.legs.forEach((part, index) => {
            sinceStop += part.durationSeconds;
            if (nodes[index + 1].kind === "stop") {
              stopLegSeconds.push(sinceStop);
              sinceStop = 0;
            }
          });
          next[leg] = { points: routed.points, distanceMeters: routed.distanceMeters, durationSeconds: routed.durationSeconds, stopLegSeconds };
        } catch (routeError) {
          if ((routeError as Error).name === "AbortError") return;
          failed = true;
          next[leg] = straightLeg(nodes);
        }
      }
      if (controller.signal.aborted) return;
      setComputed((current) => {
        // Kaydedilmiş güzergah, servis yanıt vermediğinde düz çizgiyle ezilmesin.
        const merged = { ...next };
        legs.forEach((leg) => {
          if (merged[leg]?.straight && !dirty && current[leg] && !current[leg]!.straight) merged[leg] = current[leg];
        });
        return merged;
      });
      setRouting(false);
      if (failed) setError("Yol tarifi alınamadı; duraklar geçici olarak düz çizgiyle birleştirildi. Birazdan tekrar deneyin.");
      else setError((current) => (current?.startsWith("Yol tarifi") ? null : current));
    }, 350);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
    // `draft` ve `dirty` imzanın içinde temsil edilir; her tuş vuruşunda yeniden istek atılmasın.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeSignature]);

  /* ---------- harita ---------- */

  const handlers = useRef({ addStopAt, addVia, patchStop, patchVia, placingKey, shownLeg, setPlacingKey });
  handlers.current = { addStopAt, addVia, patchStop, patchVia, placingKey, shownLeg, setPlacingKey };

  useEffect(() => {
    if (!mapNode.current || map.current) return;
    const instance = L.map(mapNode.current, { zoomControl: true }).setView([39.0, 35.0], 6);
    instance.attributionControl.setPrefix(false);
    L.tileLayer(TILE_URL, { maxZoom: 19, attribution: TILE_ATTRIBUTION }).addTo(instance);
    layers.current = { route: L.layerGroup().addTo(instance), markers: L.layerGroup().addTo(instance) };
    instance.on("click", (event) => {
      const point: LatLng = [event.latlng.lat, event.latlng.lng];
      const current = handlers.current;
      if (current.placingKey) {
        current.patchStop(current.placingKey, { lat: point[0], lng: point[1] });
        current.setPlacingKey(null);
      } else {
        current.addStopAt(point);
      }
    });
    map.current = instance;
    const observer = new ResizeObserver(() => instance.invalidateSize());
    observer.observe(mapNode.current);
    return () => {
      observer.disconnect();
      instance.remove();
      map.current = null;
      layers.current = null;
    };
  }, [loading, routes.length]);

  useEffect(() => {
    const instance = map.current;
    const group = layers.current;
    if (!instance || !group) return;
    group.route.clearLayers();
    group.markers.clearLayers();
    if (!draft) return;

    // Diğer yön, bağlam için soluk çizilir.
    legs
      .filter((leg) => leg !== shownLeg)
      .forEach((leg) => {
        const points = computed[leg]?.points;
        if (points && points.length > 1) {
          L.polyline(points, { color: "#94a3b8", weight: 4, opacity: 0.55, dashArray: "6 8", interactive: false }).addTo(group.route);
        }
      });

    const active = computed[shownLeg];
    if (active && active.points.length > 1) {
      L.polyline(active.points, {
        color: shownLeg === "outbound" ? "#1d4ed8" : "#0f766e",
        weight: 5,
        opacity: 0.9,
        dashArray: active.straight ? "4 10" : undefined,
        interactive: false
      }).addTo(group.route);
      // Görünmez kalın çizgi: tıklamayı yakalamak kolay olsun.
      const hit = L.polyline(active.points, { color: "#000", weight: 22, opacity: 0, className: "sre-route-hit" }).addTo(group.route);
      hit.bindTooltip("Yolu düzeltmek için tıklayın, çıkan noktayı sürükleyin", { sticky: true, direction: "top", opacity: 0.92 });
      hit.on("click", (event) => {
        L.DomEvent.stop(event);
        handlers.current.addVia(handlers.current.shownLeg, [event.latlng.lat, event.latlng.lng]);
      });
    }

    const ordered = locatedStops(draft.stops, shownLeg);
    ordered.forEach((stop, index) => {
      const variant = ordered.length > 1 && index === 0 ? "start" : ordered.length > 1 && index === ordered.length - 1 ? "end" : "middle";
      const marker = L.marker([stop.lat!, stop.lng!], { icon: stopIcon(String(index + 1), variant), draggable: true, zIndexOffset: 400 });
      marker.bindTooltip(plainText(`${stop.name || "Durak"} · ${stop.plannedTime}`), { direction: "top", offset: [0, -16] });
      marker.on("dragend", () => {
        const position = marker.getLatLng();
        handlers.current.patchStop(stop.key, { lat: position.lat, lng: position.lng });
      });
      marker.on("click", (event) => L.DomEvent.stop(event));
      marker.addTo(group.markers);
    });

    draft.via[shownLeg].forEach((item, index) => {
      const marker = L.marker([item.lat, item.lng], { icon: viaIcon, draggable: true, zIndexOffset: 300 });
      marker.bindTooltip("Sürükle: yolu değiştir · Tıkla: kaldır", { direction: "top", offset: [0, -8] });
      marker.on("dragend", () => {
        const position = marker.getLatLng();
        handlers.current.patchVia(handlers.current.shownLeg, index, [position.lat, position.lng]);
      });
      marker.on("click", (event) => {
        L.DomEvent.stop(event);
        handlers.current.patchVia(handlers.current.shownLeg, index, null);
      });
      marker.addTo(group.markers);
    });

    if (preview) {
      L.marker(preview.point, { icon: previewIcon, zIndexOffset: 600, interactive: false })
        .bindTooltip(plainText(preview.title), { permanent: true, direction: "top", offset: [0, -12], className: "sre-preview-tag" })
        .addTo(group.markers);
    }

    if (fitPending.current) {
      const points: LatLng[] = [...ordered.map((stop) => [stop.lat!, stop.lng!] as LatLng), ...(active?.points ?? [])];
      if (points.length === 1) instance.setView(points[0], 15);
      else if (points.length > 1) instance.fitBounds(L.latLngBounds(points), { padding: [40, 40], maxZoom: 16 });
      if (points.length > 0) fitPending.current = false;
    }
  }, [draft, computed, shownLeg, legs, preview]);

  function fitRoute() {
    fitPending.current = true;
    setComputed((current) => ({ ...current }));
  }

  // Yazdıkça öneri: kısa bir bekleme sonrası, haritanın baktığı yere yakın sonuçlar öne alınır.
  useEffect(() => {
    const text = query.trim();
    if (text.length < 3) {
      setPlaces([]);
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      const center = map.current?.getCenter();
      const near: LatLng | undefined = center && (map.current?.getZoom() ?? 0) >= 9 ? [center.lat, center.lng] : undefined;
      suggestPlaces(text, near, controller.signal)
        .then(setPlaces)
        .catch(() => undefined);
    }, 300);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [query]);

  /** Enter: öneriler yetmediyse tam adres araması yapılır. */
  async function runSearch(event: React.FormEvent) {
    event.preventDefault();
    if (query.trim().length < 3) return;
    setSearching(true);
    try {
      const results = await searchPlaces(query.trim());
      setPlaces(results);
      if (results.length === 0) setMessage("Adres bulunamadı. Mahalle ve ilçe adıyla deneyin ya da haritaya tıklayarak ekleyin.");
    } catch (searchError) {
      setError(searchError instanceof Error ? searchError.message : "Adres araması yapılamadı.");
    } finally {
      setSearching(false);
    }
  }

  /* ---------- kaydet ---------- */

  async function save() {
    if (!draft || !selectedRoute) return;
    setError(null);
    setMessage(null);
    if (!draft.name.trim()) {
      setError("Rota adı boş olamaz.");
      return;
    }
    const invalid = draft.stops.find((stop) => !stop.name.trim() || parseClock(stop.plannedTime) == null);
    if (invalid) {
      setError(`${invalid.name.trim() || "Adsız durak"} için ad ve SS:DD biçiminde saat girin.`);
      return;
    }
    const toLeg = (leg: LegKey): ServicePathLeg | undefined => {
      const value = legs.includes(leg) ? computed[leg] : null;
      if (!value || value.points.length < 2) return undefined;
      return {
        points: compactPath(value.points),
        via: draft.via[leg].map((item) => ({ afterStop: item.afterStop, latitude: item.lat, longitude: item.lng })),
        distanceMeters: Math.round(value.distanceMeters),
        durationSeconds: Math.round(value.durationSeconds)
      };
    };
    setSaving(true);
    try {
      const updated = await api.updateServiceRoute(selectedRoute.id, {
        name: draft.name.trim(),
        direction: draft.direction,
        vehicleId: draft.vehicleId,
        driverId: draft.driverId,
        stops: draft.stops.map((stop, index) => ({
          id: stop.id,
          name: stop.name.trim(),
          plannedTime: formatClock(parseClock(stop.plannedTime)!),
          sortOrder: index + 1,
          latitude: stop.lat ?? undefined,
          longitude: stop.lng ?? undefined
        })),
        path: { outbound: toLeg("outbound"), return: toLeg("return") }
      });
      setRoutes((current) => current.map((route) => (route.id === updated.id ? updated : route)));
      const keepView = fitPending.current;
      const keepComputed = computed;
      openRoute(updated);
      // Koordinatlar değişmediği için yol tarifi yeniden istenmez; hesaplanmış süreler korunur.
      setComputed(keepComputed);
      fitPending.current = keepView;
      setMessage(`${updated.name} kaydedildi: ${updated.stops.length} durak, güzergah ${updated.path?.outbound || updated.path?.return ? "çizildi" : "yok"}.`);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Rota kaydedilemedi.");
    } finally {
      setSaving(false);
    }
  }

  /* ---------- görünüm ---------- */

  const listStops = draft ? (shownLeg === "return" ? [...draft.stops].reverse() : draft.stops) : [];
  const locatedOrder = draft ? locatedStops(draft.stops, shownLeg) : [];
  const activeComputed = computed[shownLeg];
  const riderCount = (stop: StopDraft) => (stop.id ? (selectedRoute?.assignments ?? []).filter((item) => item.stopId === stop.id).length : 0);
  const offsets = useMemo(() => {
    const result = new Map<string, number>();
    let total = 0;
    locatedOrder.forEach((stop, index) => {
      if (index > 0) total += (activeComputed?.stopLegSeconds[index - 1] ?? NaN) + DWELL_SECONDS;
      result.set(stop.key, total);
    });
    return result;
  }, [locatedOrder, activeComputed]);

  return (
    <article className="guidance-data-card sre">
      <header className="guidance-data-card-head">
        <h2>Servis rotaları</h2>
        <span>Durakları haritada işaretleyin; güzergah yollardan otomatik çizilir</span>
      </header>

      {loading ? <p className="guidance-data-empty">Rotalar yükleniyor…</p> : null}
      {!draft && error ? <p className="form-error" role="alert">{error}</p> : null}

      {!loading ? (
        <div className="sre-top">
          <label className="sre-field sre-route-select">
            <span>Rota</span>
            <select disabled={routes.length === 0} value={routeId} onChange={(event) => switchRoute(event.target.value)}>
              {routes.length === 0 ? <option value="">Henüz rota yok</option> : null}
              {routes.map((route) => (
                <option key={route.id} value={route.id}>
                  {route.name} · {route.stops.length} durak · {route.assignments.length} öğrenci
                </option>
              ))}
            </select>
          </label>
          <form className="sre-new" onSubmit={createRoute}>
            <label className="sre-field">
              <span>Yeni rota</span>
              <input placeholder="Örn. Ataşehir Sabah Servisi" value={newName} onChange={(event) => setNewName(event.target.value)} />
            </label>
            <button className="ghost-action" disabled={creating || !newName.trim()} type="submit">
              <Plus size={16} /> {creating ? "Açılıyor…" : "Rota aç"}
            </button>
          </form>
        </div>
      ) : null}

      {!loading && draft ? (
        <div className="sre-body">
          <div className="sre-map-column">
            <form className="sre-search" role="search" onSubmit={runSearch}>
              <Search size={16} />
              <input
                aria-label="Adres yazarak durak ekle"
                autoComplete="off"
                placeholder="Adres, sokak, site ya da okul adı yazın"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Escape") setPlaces([]);
                }}
              />
              {query ? (
                <button
                  aria-label="Aramayı temizle"
                  className="sre-search-clear"
                  type="button"
                  onClick={() => {
                    setQuery("");
                    setPlaces([]);
                  }}
                >
                  <X size={15} />
                </button>
              ) : null}
              <button className="ghost-action" disabled={searching || query.trim().length < 3} type="submit">
                {searching ? "Aranıyor…" : "Ara"}
              </button>
              {places.length > 0 ? (
                <ul className="sre-search-results">
                  {places.map((place, index) => (
                    <li key={`${index}-${place.title}`}>
                      <button className="sre-result-main" title="Haritada göster" type="button" onClick={() => showPlace(place)}>
                        <MapPin size={15} />
                        <span>
                          <strong>{place.title}</strong>
                          {place.subtitle ? <small>{place.subtitle}</small> : null}
                        </span>
                      </button>
                      <button className="sre-result-add" type="button" onClick={() => addPlaceAsStop(place)}>
                        <Plus size={14} /> Durak ekle
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </form>

            {preview ? (
              <div className="sre-preview-bar">
                <span>
                  <strong>{preview.title}</strong> haritada gösteriliyor.
                </span>
                <button className="primary-action" type="button" onClick={() => addPlaceAsStop(preview)}>
                  <Plus size={15} /> Durak olarak ekle
                </button>
                <button className="ghost-action" type="button" onClick={() => setPreview(null)}>
                  Vazgeç
                </button>
              </div>
            ) : null}

            <div className={`sre-map${placingKey ? " is-placing" : ""}`} ref={mapNode} />

            <p className="sre-hint">
              {placingKey
                ? "Seçili durağın yerini belirlemek için haritaya tıklayın."
                : "Adres yazın ya da haritaya tıklayın: durak eklenir. Durağı sürükleyin: yeri değişir. Çizgiye tıklayın: yolu düzeltmek için ara nokta eklenir."}
            </p>
          </div>

          <div className="sre-side">
            <div className="sre-fields">
              <label className="sre-field">
                <span>Rota adı</span>
                <input value={draft.name} onChange={(event) => changeDraft((current) => ({ ...current, name: event.target.value }))} />
              </label>
              <label className="sre-field">
                <span>Yön</span>
                <select
                  value={draft.direction}
                  onChange={(event) => changeDraft((current) => ({ ...current, direction: event.target.value as ServiceDirection }))}
                >
                  {DIRECTION_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="sre-field">
                <span>Araç</span>
                <select value={draft.vehicleId} onChange={(event) => changeDraft((current) => ({ ...current, vehicleId: event.target.value }))}>
                  <option value="">Araç atanmadı</option>
                  {vehicles.map((vehicle) => (
                    <option key={vehicle.id} value={vehicle.id}>
                      {vehicle.plate} · {vehicle.capacity} kişilik
                    </option>
                  ))}
                </select>
              </label>
              <label className="sre-field">
                <span>Şoför</span>
                <select value={draft.driverId} onChange={(event) => changeDraft((current) => ({ ...current, driverId: event.target.value }))}>
                  <option value="">Şoför atanmadı</option>
                  {staff
                    .filter((person) => person.role === "driver")
                    .map((person) => (
                      <option key={person.id} value={person.id}>
                        {person.fullName}
                      </option>
                    ))}
                </select>
              </label>
            </div>

            <div aria-label="Güzergah yönü" className="sre-legs" role="tablist">
              {legs.map((leg) => (
                <button
                  aria-selected={shownLeg === leg}
                  className={`sre-leg${shownLeg === leg ? " is-active" : ""} sre-leg--${leg}`}
                  key={leg}
                  role="tab"
                  type="button"
                  onClick={() => setActiveLeg(leg)}
                >
                  <strong>{LEG_LABEL[leg]}</strong>
                  <span>
                    {computed[leg] ? `${formatDistance(computed[leg]!.distanceMeters)} · ${formatDuration(computed[leg]!.durationSeconds)}` : "Güzergah yok"}
                  </span>
                </button>
              ))}
            </div>

            <div className="sre-tools">
              <button className="ghost-action" disabled={routing || locatedOrder.length < 3} type="button" onClick={() => void autoOrder()}>
                <ListOrdered size={15} /> Otomatik sırala
              </button>
              <button className="ghost-action" disabled={routing || locatedOrder.length < 2} type="button" onClick={computeTimes}>
                <Clock size={15} /> Saatleri hesapla
              </button>
              {legs.length === 2 && shownLeg === "return" ? (
                <button className="ghost-action" disabled={locatedOrder.length < 2} type="button" onClick={copyOutboundToReturn}>
                  <RouteIcon size={15} /> Gidişten oluştur
                </button>
              ) : null}
              <button className="ghost-action" disabled={undoCount === 0} type="button" onClick={undo}>
                <Undo2 size={15} /> Geri al
              </button>
              <button className="ghost-action" disabled={locatedOrder.length === 0} type="button" onClick={fitRoute}>
                <LocateFixed size={15} /> Rotayı göster
              </button>
            </div>

            <label className="sre-check">
              <input checked={keepLastAsSchool} type="checkbox" onChange={(event) => setKeepLastAsSchool(event.target.checked)} />
              <span>Son durak okul; yeni duraklar güzergahta en uygun sıraya yerleşsin</span>
            </label>

            {draft.stops.length === 0 ? (
              <p className="guidance-data-empty">Bu rotada durak yok. Önce okulu, sonra öğrenci duraklarını haritaya tıklayarak ekleyin.</p>
            ) : (
              <ol className="sre-stops">
                {listStops.map((stop) => {
                  const order = locatedOrder.indexOf(stop);
                  const listIndex = draft.stops.indexOf(stop);
                  const riders = riderCount(stop);
                  const offset = offsets.get(stop.key);
                  return (
                    <li
                      className={`sre-stop-row${placingKey === stop.key ? " is-placing" : ""}${dragKey === stop.key ? " is-dragging" : ""}${overKey === stop.key && dragKey !== stop.key ? " is-over" : ""}`}
                      key={stop.key}
                      onDragOver={(event) => {
                        if (!dragKey) return;
                        event.preventDefault();
                        if (overKey !== stop.key) setOverKey(stop.key);
                      }}
                      onDrop={(event) => {
                        event.preventDefault();
                        dropStop(stop.key);
                      }}
                    >
                      {shownLeg === "outbound" ? (
                        <span
                          aria-hidden="true"
                          className="sre-grip"
                          draggable
                          title="Sıralamak için sürükleyin"
                          onDragEnd={() => {
                            setDragKey(null);
                            setOverKey(null);
                          }}
                          onDragStart={(event) => {
                            event.dataTransfer.effectAllowed = "move";
                            event.dataTransfer.setData("text/plain", stop.key);
                            setDragKey(stop.key);
                          }}
                        >
                          <GripVertical size={16} />
                        </span>
                      ) : null}
                      <button
                        aria-label={`${stop.name} durağını haritada göster`}
                        className={`sre-stop-number${order < 0 ? " is-missing" : ""}`}
                        disabled={order < 0}
                        title="Haritada göster"
                        type="button"
                        onClick={() => focusStop(stop)}
                      >
                        {order >= 0 ? order + 1 : "?"}
                      </button>
                      <div className="sre-stop-main">
                        <input
                          aria-label="Durak adı"
                          className="sre-stop-name"
                          value={stop.name}
                          onChange={(event) => patchStop(stop.key, { name: event.target.value })}
                        />
                        <div className="sre-stop-meta">
                          {shownLeg === "outbound" ? (
                            <input
                              aria-label="Planlanan saat"
                              className="sre-stop-time"
                              inputMode="numeric"
                              placeholder="07:30"
                              value={stop.plannedTime}
                              onChange={(event) => patchStop(stop.key, { plannedTime: event.target.value })}
                            />
                          ) : (
                            <span className="sre-stop-offset">
                              {order === 0 ? "Okuldan çıkış" : offset != null && Number.isFinite(offset) ? `Çıkıştan +${Math.round(offset / 60)} dk` : "Süre bekleniyor"}
                            </span>
                          )}
                          {riders > 0 ? <span className="sre-stop-riders">{riders} öğrenci</span> : null}
                          {order < 0 ? (
                            <button className="sre-link" type="button" onClick={() => setPlacingKey(placingKey === stop.key ? null : stop.key)}>
                              <MapPin size={13} /> {placingKey === stop.key ? "Vazgeç" : "Haritada işaretle"}
                            </button>
                          ) : null}
                        </div>
                      </div>
                      <div className="sre-stop-actions">
                        {shownLeg === "outbound" ? (
                          <>
                            <button aria-label={`${stop.name} yukarı taşı`} disabled={listIndex === 0} title="Yukarı taşı" type="button" onClick={() => moveStop(stop.key, -1)}>
                              <ArrowUp size={15} />
                            </button>
                            <button
                              aria-label={`${stop.name} aşağı taşı`}
                              disabled={listIndex === draft.stops.length - 1}
                              title="Aşağı taşı"
                              type="button"
                              onClick={() => moveStop(stop.key, 1)}
                            >
                              <ArrowDown size={15} />
                            </button>
                          </>
                        ) : null}
                        <button aria-label={`${stop.name} sil`} className="is-danger" title="Durağı sil" type="button" onClick={() => removeStop(stop.key)}>
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}

            {shownLeg === "return" ? <p className="sre-note">Dönüşte duraklar ters sırayla gezilir; sıra ve saatler Gidiş sekmesinden düzenlenir.</p> : null}
            {activeComputed?.straight ? <p className="sre-note is-warning">Bu güzergah yol tarifi alınamadığı için düz çizgidir.</p> : null}

            {/* Mesajlar haritanın altında/yanında durur; haritanın üstünde belirip kaybolsalar harita imlecin altından kayardı. */}
            <div aria-live="polite" className="sre-status">
              {error ? <p className="form-error" role="alert">{error}</p> : null}
              {message ? <p className="form-success">{message}</p> : null}
            </div>

            <div className="sre-save">
              <span>{routing ? "Güzergah hesaplanıyor…" : dirty ? "Kaydedilmemiş değişiklikler var" : "Tüm değişiklikler kayıtlı"}</span>
              <button className="primary-action" disabled={saving || routing || !dirty} type="button" onClick={() => void save()}>
                {saving ? "Kaydediliyor…" : "Rotayı kaydet"}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {!loading && !draft ? <p className="guidance-data-empty">Başlamak için yukarıdan yeni bir rota açın.</p> : null}
    </article>
  );
}
