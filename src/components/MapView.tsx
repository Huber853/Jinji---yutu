import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import {
  CircleMarker,
  GeoJSON,
  MapContainer,
  Marker,
  Pane,
  Polyline,
  Tooltip,
  ZoomControl,
  useMap,
  useMapEvents,
} from "react-leaflet";
import L from "leaflet";
import type { Feature, FeatureCollection, GeoJsonObject } from "geojson";
import { battles, extras, seats } from "../catalog";
import { placeLabels, type LabelCandidate } from "../labels";
import { LABEL_LOD, LABEL_PRIORITY } from "../lod";
import { PEOPLE, personActive } from "../people";
import { REGIMES, isCore, regimeColor } from "../regimes";
import type { Battle, CityProps, LayerKey, PolyProps, Selection, WindowMode } from "../types";

export type Camera =
  | { type: "fly"; lat: number; lon: number; nonce: number }
  | { type: "home"; nonce: number };

type Props = {
  snap: FeatureCollection | null;
  year: number;
  layers: Record<LayerKey, boolean>;
  windowMode: WindowMode;
  hoverTitle: string | null;
  selection: Selection | null;
  camera: Camera | null;
  phaseId: string;
  showHydro: boolean;
  layoutKey: string;
  onHover: (title: string | null) => void;
  onSelect: (selection: Selection) => void;
  onZoom: (zoom: number) => void;
  ghost?: FeatureCollection | null;
};

const CHINA: L.LatLngBoundsExpression = [
  [18.2, 92],
  [46.8, 131],
];

function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function AtlasMap(props: Props) {
  return (
    <MapContainer
      bounds={CHINA}
      zoomSnap={0.25}
      minZoom={3.5}
      maxZoom={10}
      attributionControl={false}
      zoomControl={false}
    >
      <ZoomControl position="topright" />
      <SizeWatch token={props.layoutKey} />
      <Hydro year={props.year} enabled={props.showHydro} />
      <CameraRig camera={props.camera} />
      <ZoomWatch onZoom={props.onZoom} />
      <GhostLayer ghost={props.ghost ?? null} phaseId={props.phaseId} />
      <SnapshotLayers {...props} />
      <SeatLayer year={props.year} layers={props.layers} onSelect={props.onSelect} selection={props.selection} />
      <CityLayer year={props.year} enabled={props.layers.city} onSelect={props.onSelect} selection={props.selection} />
      <ExtraLayer year={props.year} enabled={props.layers.polity} onSelect={props.onSelect} selection={props.selection} />
      <PeopleLayer year={props.year} enabled={props.layers.people} onSelect={props.onSelect} selection={props.selection} />
      <BattleLayer
        year={props.year}
        enabled={props.layers.battle}
        windowMode={props.windowMode}
        selection={props.selection}
        onSelect={props.onSelect}
      />
      <LabelDeck {...props} />
    </MapContainer>
  );
}

function SizeWatch({ token }: { token: string }) {
  const map = useMap();
  useEffect(() => {
    const timer = window.setTimeout(() => map.invalidateSize(), 60);
    return () => window.clearTimeout(timer);
  }, [map, token]);
  return null;
}

function ZoomWatch({ onZoom }: { onZoom: (zoom: number) => void }) {
  const map = useMap();
  const onZoomRef = useRef(onZoom);
  onZoomRef.current = onZoom;
  useMapEvents({
    zoomend: () => {
      onZoomRef.current(map.getZoom());
      map.getContainer().dataset.zoom = map.getZoom().toFixed(2);
    },
  });
  useEffect(() => {
    onZoomRef.current(map.getZoom());
    map.getContainer().dataset.zoom = map.getZoom().toFixed(2);
  }, [map]);
  return null;
}

function CameraRig({ camera }: { camera: Camera | null }) {
  const map = useMap();
  useEffect(() => {
    if (!camera) return;
    const reduce = prefersReducedMotion();
    if (camera.type === "home") {
      map.fitBounds(CHINA, { padding: [24, 24], animate: !reduce });
      return;
    }
    const zoom = Math.max(map.getZoom(), 6.7);
    if (reduce) map.setView([camera.lat, camera.lon], zoom, { animate: false });
    else map.flyTo([camera.lat, camera.lon], zoom, { duration: 0.55 });
  }, [camera, map]);
  return null;
}

function PaneEnter({ name, token }: { name: string; token: string }) {
  const map = useMap();
  useEffect(() => {
    const pane = map.getPane(name);
    if (!pane || prefersReducedMotion()) return;
    pane.classList.remove("is-entering");
    void pane.offsetWidth;
    pane.classList.add("is-entering");
    const timer = window.setTimeout(() => pane.classList.remove("is-entering"), 340);
    return () => window.clearTimeout(timer);
  }, [map, name, token]);
  return null;
}

function hydroVisible(props: { appear?: number; vanish?: number } | null, year: number) {
  if (!props) return true;
  if (typeof props.appear === "number" && year < props.appear) return false;
  if (typeof props.vanish === "number" && year >= props.vanish) return false;
  return true;
}

function filterHydro(data: FeatureCollection, year: number): FeatureCollection {
  return {
    type: "FeatureCollection",
    features: data.features.filter((feature) => hydroVisible(feature.properties as { appear?: number; vanish?: number }, year)),
  };
}

function Hydro({ year, enabled }: { year: number; enabled: boolean }) {
  const [rivers, setRivers] = useState<FeatureCollection | null>(null);
  const [lakes, setLakes] = useState<FeatureCollection | null>(null);
  useEffect(() => {
    let cancel = false;
    const load = (url: string, set: (data: FeatureCollection) => void) => {
      fetch(url)
        .then((r) => r.json())
        .then((d) => {
          if (!cancel) set(d);
        })
        .catch(() => undefined);
    };
    load("/data/rivers.geojson", setRivers);
    load("/data/lakes.geojson", setLakes);
    return () => {
      cancel = true;
    };
  }, []);
  if (!enabled) return null;
  const riverData = rivers ? filterHydro(rivers, year) : null;
  const lakeData = lakes ? filterHydro(lakes, year) : null;
  return (
    <Pane name="hydro" style={{ zIndex: 210 }}>
      {lakeData && (
        <GeoJSON
          key={`lakes-${year < 317 ? "yunmeng" : "dry"}`}
          data={lakeData}
          interactive={false}
          style={() => ({ color: "#a9bfb6", weight: 0.5, fillColor: "#d7e4da", fillOpacity: 0.45 })}
        />
      )}
      {riverData && (
        <GeoJSON
          key={`rivers-wash-${year < 317}`}
          data={riverData}
          interactive={false}
          style={(feature) => {
            const rank = Number((feature?.properties as { rank?: number } | null)?.rank ?? 4);
            return { color: "#e7f2ec", weight: rank <= 1 ? 3 : 1.1, opacity: 0.7 };
          }}
        />
      )}
      {riverData && (
        <GeoJSON
          key={`rivers-ink-${year < 317}`}
          data={riverData}
          interactive={false}
          style={(feature) => {
            const rank = Number((feature?.properties as { rank?: number } | null)?.rank ?? 4);
            return { color: "#3e4c54", weight: rank <= 1 ? 1.1 : 0.45, opacity: 0.5 };
          }}
        />
      )}
    </Pane>
  );
}

function GhostLayer({ ghost, phaseId }: { ghost: FeatureCollection | null; phaseId: string }) {
  const data = useMemo(() => {
    if (!ghost) return null;
    const features = ghost.features.filter((feature) => {
      const props = feature.properties as PolyProps | null;
      return props?.layer === "polity" && props.title && isCore(props.title);
    });
    return features.length ? { type: "FeatureCollection" as const, features } : null;
  }, [ghost]);
  return (
    <>
      {data && (
        <Pane name="ghost" style={{ zIndex: 248 }}>
          <GeoJSON
            key={phaseId}
            data={data}
            interactive={false}
            style={() => ({
              color: "#9d2a22",
              weight: 1.35,
              opacity: 0.8,
              dashArray: "7 5",
              fillOpacity: 0,
            })}
          />
        </Pane>
      )}
      <PaneEnter name="ghost" token={`${phaseId}:${data ? "on" : "off"}`} />
    </>
  );
}

function featuresOf(snap: FeatureCollection | null): Feature[] {
  if (!snap) return [];
  return snap.features;
}

function SnapshotLayers({ snap, layers, hoverTitle, selection, onHover, onSelect, phaseId }: Props) {
  const polities = useMemo(() => {
    const features = featuresOf(snap)
      .filter((f) => (f.properties as PolyProps | null)?.layer === "polity")
      .sort((a, b) => {
        const ac = isCore(String((a.properties as PolyProps).title)) ? 1 : 0;
        const bc = isCore(String((b.properties as PolyProps).title)) ? 1 : 0;
        return ac - bc;
      });
    return { type: "FeatureCollection" as const, features };
  }, [snap]);
  const regions = useMemo(() => {
    const features = featuresOf(snap).filter((f) => (f.properties as PolyProps | null)?.layer === "region");
    return { type: "FeatureCollection" as const, features };
  }, [snap]);
  const active = hoverTitle ?? (selection?.kind === "regime" ? selection.title : null);
  const something = selection !== null || hoverTitle !== null;

  return (
    <>
      {layers.polity && polities.features.length > 0 && (
        <Pane name="polity" style={{ zIndex: 230 }}>
          <InteractivePolys
            key={phaseId}
            data={polities}
            styleFor={(props) => {
              const hot = active === props.title;
              const core = isCore(props.title);
              const dim = something && !hot;
              return {
                color: hot ? "#1c140e" : core ? "#3a3228" : "#6a6258",
                weight: hot ? 2.2 : core ? 0.9 : 0.45,
                fillColor: regimeColor(props.title),
                fillOpacity: hot ? 0.74 : dim ? 0.34 : core ? 0.62 : 0.22,
              };
            }}
            onHover={onHover}
            onClick={(props) => onSelect({ kind: "regime", title: props.title })}
          />
        </Pane>
      )}
      <PaneEnter name="polity" token={phaseId} />
      {layers.region && regions.features.length > 0 && (
        <Pane name="region" style={{ zIndex: 250 }}>
          <InteractivePolys
            key={`${phaseId}-region`}
            data={regions}
            styleFor={(props) => {
              const qiao = props.category === "侨州";
              const hot = selection?.kind === "region" && selection.title === props.title;
              const dim = something && !hot;
              return {
                color: hot ? "#24180f" : qiao ? "#4d6d86" : "#3a3128",
                weight: hot ? 2 : qiao ? 1.1 : 0.7,
                opacity: dim ? 0.4 : 0.75,
                fillColor: qiao ? "#d7e3ee" : "#c4a574",
                fillOpacity: hot ? 0.14 : 0,
                dashArray: qiao ? "1.5 2.2" : undefined,
              };
            }}
            onHover={onHover}
            onClick={(props) =>
              onSelect({
                kind: "region",
                title: props.title,
                category: props.category || "州",
              })
            }
          />
        </Pane>
      )}
    </>
  );
}

function InteractivePolys({
  data,
  styleFor,
  onHover,
  onClick,
}: {
  data: GeoJsonObject;
  styleFor: (props: PolyProps) => L.PathOptions;
  onHover: (title: string | null) => void;
  onClick: (props: PolyProps) => void;
}) {
  const ref = useRef<L.GeoJSON | null>(null);
  const hoverRef = useRef(onHover);
  const clickRef = useRef(onClick);
  hoverRef.current = onHover;
  clickRef.current = onClick;

  const style = (feature?: Feature) => {
    const props = (feature?.properties || {}) as PolyProps;
    return styleFor(props);
  };

  useEffect(() => {
    ref.current?.eachLayer((layer) => {
      const path = layer as L.Path & { feature?: Feature };
      if (path.feature && path.setStyle) path.setStyle(style(path.feature));
    });
  });

  return (
    <GeoJSON
      ref={ref}
      data={data}
      style={style}
      onEachFeature={(feature, layer) => {
        const props = feature.properties as PolyProps;
        layer.on({
          mouseover: () => hoverRef.current(props.title),
          mouseout: () => hoverRef.current(null),
          click: (event) => {
            L.DomEvent.stopPropagation(event);
            clickRef.current(props);
          },
        });
      }}
    />
  );
}

function divLabel(text: string, className: string) {
  return L.divIcon({
    className,
    html: `<span>${text}</span>`,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

function useViewTick() {
  const map = useMap();
  const [tick, setTick] = useState(0);
  useMapEvents({
    zoomend: () => setTick((n) => n + 1),
    moveend: () => setTick((n) => n + 1),
  });
  return { map, tick, zoom: map.getZoom() };
}

function cityInYear(feature: Feature, year: number) {
  const p = feature.properties as CityProps;
  if (year < p.from || year > p.to) return false;
  if (typeof p.appear === "number" && year < p.appear) return false;
  if (typeof p.vanish === "number" && year >= p.vanish) return false;
  return true;
}

function LabelDeck({ snap, year, layers, selection, showHydro }: Props) {
  const { map, tick, zoom } = useViewTick();
  const [hydroLabels, setHydroLabels] = useState<FeatureCollection | null>(null);
  const [cities, setCities] = useState<Feature[] | null>(null);
  useEffect(() => {
    let cancel = false;
    if (showHydro) {
      fetch("/data/hydro_labels.geojson")
        .then((r) => r.json())
        .then((d) => {
          if (!cancel) setHydroLabels(d);
        })
        .catch(() => undefined);
    }
    if (layers.city) {
      fetch("/data/cities.geojson")
        .then((r) => r.json())
        .then((d) => {
          if (!cancel) setCities(d.features);
        })
        .catch(() => undefined);
    }
    return () => {
      cancel = true;
    };
  }, [showHydro, layers.city]);

  const placed = useMemo(() => {
    const candidates: LabelCandidate[] = [];
    const focus = selection?.kind === "battle" ? battles.find((item) => item.id === selection.id) : undefined;

    if (layers.polity && snap) {
      for (const feature of snap.features) {
        const props = feature.properties as PolyProps | null;
        if (!props || props.layer !== "polity" || !props.anchor || !isCore(props.title)) continue;
        const [lon, lat] = props.anchor;
        candidates.push({
          id: `regime-${props.fid}`,
          lat,
          lon,
          text: props.title,
          priority: LABEL_PRIORITY.capital,
          className: "map-label regime",
          anchor: "center",
          force: selection?.kind === "regime" && selection.title === props.title,
        });
      }
    }

    if (layers.polity) {
      for (const item of extras) {
        if (year < item.from || year > item.to) continue;
        candidates.push({
          id: `extra-${item.id}`,
          lat: item.lat,
          lon: item.lon,
          text: item.title,
          priority: LABEL_PRIORITY.capital,
          className: "map-label extra",
          anchor: "right",
          force: selection?.kind === "regime" && selection.title === item.title,
        });
      }
    }

    if (layers.region && snap && zoom >= LABEL_LOD.zhouName) {
      for (const feature of snap.features) {
        const props = feature.properties as PolyProps | null;
        if (!props || props.layer !== "region" || !props.anchor) continue;
        const qiao = props.category === "侨州";
        const [lon, lat] = props.anchor;
        candidates.push({
          id: `zhou-${props.fid}`,
          lat,
          lon,
          text: (qiao ? "侨 " : "") + props.title,
          priority: LABEL_PRIORITY.zhou,
          className: qiao ? "map-label zhou qiao" : "map-label zhou",
          anchor: "center",
          force: selection?.kind === "region" && selection.title === props.title,
        });
      }
    }

    const bounds = map.getBounds();
    for (const feature of seats.features) {
      const p = feature.properties;
      if (year < p.from || year > p.to) continue;
      const [lon, lat] = feature.geometry.coordinates;
      const near = focus ? Math.hypot(lon - focus.lon, lat - focus.lat) < 1.15 : false;
      if (!near && !bounds.contains([lat, lon])) continue;
      const qiao = (p.note || "").includes("侨");
      let show = false;
      let priority: number = LABEL_PRIORITY.other;
      if (p.level === "jun") {
        show = layers.jun && zoom >= LABEL_LOD.junName;
        priority = LABEL_PRIORITY.jun;
      } else if (p.level === "xian") {
        show = layers.xian && zoom >= LABEL_LOD.xianName;
        priority = LABEL_PRIORITY.xian;
      } else {
        show = layers.pass && zoom >= LABEL_LOD.passName;
        priority = LABEL_PRIORITY.other;
      }
      const forced = selection?.kind === "seat" && selection.id === p.id;
      if (!show && !forced) continue;
      candidates.push({
        id: `seat-${p.id}`,
        lat,
        lon,
        text: (qiao ? "侨" : "") + p.name,
        priority,
        className: `map-label seat ${p.level}${qiao ? " qiao" : ""}`,
        anchor: "right",
        force: forced,
      });
    }

    if (layers.city && cities && zoom >= LABEL_LOD.cityName) {
      for (const feature of cities) {
        if (!cityInYear(feature, year) || feature.geometry.type !== "Point") continue;
        const p = feature.properties as CityProps;
        const [lon, lat] = feature.geometry.coordinates;
        if (!bounds.contains([lat, lon])) continue;
        const forced = selection?.kind === "city" && selection.name === p.name;
        if (!p.capital && zoom < LABEL_LOD.xianName && !forced) continue;
        candidates.push({
          id: `city-${p.name}-${lon}`,
          lat,
          lon,
          text: p.name,
          priority: p.capital ? LABEL_PRIORITY.capital : LABEL_PRIORITY.other,
          className: p.capital ? "map-label capital" : "map-label seat city",
          anchor: "right",
          force: forced,
        });
      }
    }

    if (layers.people) {
      const list = PEOPLE.filter((person) => personActive(person, year));
      for (const person of list) {
        const { lat, lon } = personScreenPoint(map, person, list);
        candidates.push({
          id: `person-block-${person.id}`,
          lat,
          lon,
          text: person.name.slice(-1),
          priority: LABEL_PRIORITY.capital,
          className: "map-label person",
          anchor: "center",
          force: true,
          block: true,
        });
      }
    }

    if (showHydro && hydroLabels && zoom >= 4.6) {
      const seenHydro = new Set<string>();
      for (const [index, feature] of hydroLabels.features.entries()) {
        const props = feature.properties as { title?: string; kind?: string; appear?: number; vanish?: number };
        if (!hydroVisible(props, year)) continue;
        if (!props.title || (props.kind !== "trunk" && props.kind !== "lake")) continue;
        const plain = props.title.replace(/\s/g, "");
        if (!/王景|淮水|长江|云梦|巨野|济水|蒲昌/.test(plain)) continue;
        if (seenHydro.has(plain)) continue;
        seenHydro.add(plain);
        if (feature.geometry.type !== "Point") continue;
        const [lon, lat] = feature.geometry.coordinates;
        candidates.push({
          id: `hydro-${plain}-${index}`,
          lat,
          lon,
          text: plain,
          priority: LABEL_PRIORITY.other,
          className: "map-label river",
          anchor: "center",
        });
      }
    }

    return placeLabels(map, candidates);
    // tick refreshes boxes after pan/zoom; map identity is stable.
  }, [snap, year, layers, selection, showHydro, zoom, tick, map, cities, hydroLabels]);

  return (
    <Pane name="labels" style={{ zIndex: 620 }}>
      {placed.map((candidate) => (
        <Marker
          key={candidate.id}
          position={[candidate.lat, candidate.lon]}
          icon={divLabel(candidate.text, candidate.className)}
          interactive={false}
        />
      ))}
    </Pane>
  );
}

function markerDim(selection: Selection | null, mine: boolean) {
  return Boolean(selection) && !mine;
}

function SeatLayer({
  year,
  layers,
  onSelect,
  selection,
}: {
  year: number;
  layers: Record<LayerKey, boolean>;
  onSelect: (selection: Selection) => void;
  selection: Selection | null;
}) {
  const map = useMap();
  const [view, setView] = useState({ zoom: map.getZoom(), bounds: map.getBounds() });
  useMapEvents({
    zoomend: () => setView({ zoom: map.getZoom(), bounds: map.getBounds() }),
    moveend: () => setView({ zoom: map.getZoom(), bounds: map.getBounds() }),
  });
  const zoom = view.zoom;
  const focus = selection?.kind === "battle" ? battles.find((item) => item.id === selection.id) : undefined;
  const visible = seats.features.filter((feature) => {
    const p = feature.properties;
    if (year < p.from || year > p.to) return false;
    const [lon, lat] = feature.geometry.coordinates;
    const near = focus ? Math.hypot(lon - focus.lon, lat - focus.lat) < 1.15 : false;
    if (!near && !view.bounds.contains([lat, lon])) return false;
    if (p.level === "jun") return layers.jun && (zoom >= LABEL_LOD.junPoint || near);
    if (p.level === "xian") return layers.xian && (zoom >= LABEL_LOD.xianPoint || (near && zoom >= 5.6));
    return layers.pass && (zoom >= LABEL_LOD.passPoint || near);
  });
  return (
    <Pane name="seats" style={{ zIndex: 420 }}>
      {visible.map((feature) => {
        const [lon, lat] = feature.geometry.coordinates;
        const p = feature.properties;
        const qiao = (p.note || "").includes("侨");
        const mine = selection?.kind === "seat" && selection.id === p.id;
        const dim = markerDim(selection, mine);
        return (
          <CircleMarker
            key={p.id}
            center={[lat, lon]}
            radius={p.level === "pass" ? 4.5 : p.level === "jun" ? 3.4 : 2.6}
            pathOptions={{
              color: qiao ? "#4d6d86" : p.level === "pass" ? "#6b3a22" : "#3d3428",
              weight: mine ? 2 : 1,
              dashArray: qiao ? "2 1.4" : undefined,
              fillColor: qiao ? "#f4f7fb" : p.level === "pass" ? "#e6d2a8" : p.level === "jun" ? "#2c241c" : "#f7f1e4",
              fillOpacity: dim ? 0.25 : 0.95,
              opacity: dim ? 0.3 : 1,
            }}
            eventHandlers={{
              click: (event) => {
                L.DomEvent.stopPropagation(event);
                onSelect({ kind: "seat", id: p.id });
              },
            }}
          >
            <Tooltip direction="top" opacity={0.95}>
              {p.level === "jun" ? "郡" : p.level === "xian" ? "县" : "关"} · {p.name}
            </Tooltip>
          </CircleMarker>
        );
      })}
    </Pane>
  );
}

function useCityFeatures(enabled: boolean) {
  const [data, setData] = useState<Feature[] | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let cancel = false;
    fetch("/data/cities.geojson")
      .then((r) => r.json())
      .then((d) => {
        if (!cancel) setData(d.features);
      })
      .catch(() => undefined);
    return () => {
      cancel = true;
    };
  }, [enabled]);
  return enabled ? data : null;
}

function CityLayer({
  year,
  enabled,
  onSelect,
  selection,
}: {
  year: number;
  enabled: boolean;
  onSelect: (selection: Selection) => void;
  selection: Selection | null;
}) {
  const data = useCityFeatures(enabled);
  if (!enabled || !data) return null;
  const features = data.filter((feature) => cityInYear(feature, year));
  return (
    <Pane name="cities" style={{ zIndex: 410 }}>
      {features.map((feature, index) => {
        const p = feature.properties as CityProps;
        if (feature.geometry.type !== "Point") return null;
        const [lon, lat] = feature.geometry.coordinates;
        const mine = selection?.kind === "city" && selection.name === p.name;
        const dim = markerDim(selection, mine);
        return (
          <CircleMarker
            key={`${p.name}-${index}`}
            center={[lat, lon]}
            radius={p.capital ? 4 : 2.5}
            pathOptions={{
              color: "#214e3d",
              weight: mine ? 2 : 1,
              fillColor: "#d8b15a",
              fillOpacity: dim ? 0.25 : 0.9,
              opacity: dim ? 0.35 : 1,
            }}
            eventHandlers={{
              click: () =>
                onSelect({
                  kind: "city",
                  name: p.name,
                  modern: p.modern,
                  remark: p.remark,
                  capital: Boolean(p.capital),
                }),
            }}
          >
            <Tooltip>{p.name}</Tooltip>
          </CircleMarker>
        );
      })}
    </Pane>
  );
}

function ExtraLayer({
  year,
  enabled,
  onSelect,
  selection,
}: {
  year: number;
  enabled: boolean;
  onSelect: (selection: Selection) => void;
  selection: Selection | null;
}) {
  if (!enabled) return null;
  const active = extras.filter((item) => year >= item.from && year <= item.to);
  return (
    <Pane name="extras" style={{ zIndex: 460 }}>
      {active.map((item) => {
        const mine = selection?.kind === "regime" && selection.title === item.title;
        const dim = markerDim(selection, mine);
        return (
          <CircleMarker
            key={item.id}
            center={[item.lat, item.lon]}
            radius={7}
            pathOptions={{
              color: "#3a2a55",
              weight: 1.4,
              fillColor: regimeColor(item.title),
              fillOpacity: dim ? 0.25 : 0.95,
              opacity: dim ? 0.35 : 1,
            }}
            eventHandlers={{
              click: (event) => {
                L.DomEvent.stopPropagation(event);
                onSelect({ kind: "regime", title: item.title, marker: true });
              },
            }}
          >
            <Tooltip>仅标都城，不绘疆界</Tooltip>
          </CircleMarker>
        );
      })}
    </Pane>
  );
}

function personScreenPoint(
  map: L.Map,
  person: { id: string; lat: number; lon: number },
  list: { id: string; lat: number; lon: number }[],
) {
  const pile = list
    .filter((other) => Math.abs(other.lon - person.lon) < 0.45 && Math.abs(other.lat - person.lat) < 0.45)
    .slice()
    .sort((a, b) => a.id.localeCompare(b.id));
  const index = Math.max(0, pile.findIndex((other) => other.id === person.id));
  const origin = map.latLngToContainerPoint([person.lat, person.lon]);
  const col = index % 2;
  const row = Math.floor(index / 2);
  const rows = Math.ceil(pile.length / 2);
  const point = L.point(origin.x + (col === 0 ? -22 : 22), origin.y + (row - (rows - 1) / 2) * 26);
  const ll = map.containerPointToLatLng(point);
  return { lat: ll.lat, lon: ll.lng };
}

function PeopleLayer({
  year,
  enabled,
  onSelect,
  selection,
}: {
  year: number;
  enabled: boolean;
  onSelect: (selection: Selection) => void;
  selection: Selection | null;
}) {
  const { map, tick } = useViewTick();
  if (!enabled) return null;
  const list = PEOPLE.filter((person) => personActive(person, year));
  return (
    <Pane name="people" style={{ zIndex: 510 }}>
      {list.map((person) => {
        const { lat, lon } = personScreenPoint(map, person, list);
        void tick;
        const mine = selection?.kind === "person" && selection.id === person.id;
        const dim = markerDim(selection, mine);
        return (
          <Marker
            key={person.id}
            position={[lat, lon]}
            icon={divLabel(person.name.slice(-1), `map-label person${dim ? " is-dim" : ""}${mine ? " is-on" : ""}`)}
            eventHandlers={{
              click: (event) => {
                L.DomEvent.stopPropagation(event);
                onSelect({ kind: "person", id: person.id });
              },
            }}
          >
            <Tooltip>
              {person.name} · {person.role}
            </Tooltip>
          </Marker>
        );
      })}
    </Pane>
  );
}

function inWindow(battle: Battle, year: number, mode: WindowMode) {
  if (mode === "all") return true;
  const span = mode === "year" ? 0 : mode === "pm2" ? 2 : 5;
  return Math.abs(battle.year - year) <= span;
}

/**
 * Battle grid. 「全部上图」keeps the old coarse cells (2.6° under zoom 4.8,
 * 1.35° under zoom 6). Finer cells continue through the 郡/县 name zooms
 * so a count badge can sit beside those names; past zoom 8.25, battles are drawn one by one.
 * Other time windows only use the coarse grid.
 */
function clusterCell(zoom: number, mode: WindowMode) {
  if (zoom < 4.8) return 2.6;
  if (zoom < 6) return 1.35;
  if (mode === "all" && zoom < 7) return 0.55;
  if (mode === "all" && zoom < 8.25) return 0.28;
  return 0;
}

function sideColor(name: string, index: number) {
  const keys = Object.keys(REGIMES).sort((a, b) => b.length - a.length);
  for (const key of keys) {
    if (name.includes(key)) return regimeColor(key);
  }
  return index === 0 ? "#1f5c45" : "#8e2f2f";
}

function bearing(lat1: number, lon1: number, lat2: number, lon2: number) {
  const φ1 = (lat1 * Math.PI) / 180;
  const φ2 = (lat2 * Math.PI) / 180;
  const Δλ = ((lon2 - lon1) * Math.PI) / 180;
  const y = Math.sin(Δλ) * Math.cos(φ2);
  const x = Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(Δλ);
  return (Math.atan2(y, x) * 180) / Math.PI;
}

function BattleLayer({
  year,
  enabled,
  windowMode,
  selection,
  onSelect,
}: {
  year: number;
  enabled: boolean;
  windowMode: WindowMode;
  selection: Selection | null;
  onSelect: (selection: Selection) => void;
}) {
  const map = useMap();
  const [zoom, setZoom] = useState(map.getZoom());
  useMapEvents({ zoomend: () => setZoom(map.getZoom()) });
  if (!enabled) return null;
  const visible = battles.filter((battle) => inWindow(battle, year, windowMode));
  const selected = selection?.kind === "battle" ? battles.find((item) => item.id === selection.id) : undefined;
  const rest = visible.filter((battle) => battle.id !== selected?.id);
  const cell = clusterCell(zoom, windowMode);
  const clusters = new Map<string, Battle[]>();
  if (cell > 0) {
    for (const battle of rest) {
      const key = `${Math.round(battle.lon / cell)}:${Math.round(battle.lat / cell)}`;
      const list = clusters.get(key) ?? [];
      list.push(battle);
      clusters.set(key, list);
    }
  }
  const dimAll = Boolean(selection) && selection?.kind !== "battle";
  return (
    <Pane name="battles" style={{ zIndex: 480 }}>
      {cell === 0 &&
        rest.map((battle) => (
          <CircleMarker
            key={battle.id}
            center={[battle.lat, battle.lon]}
            radius={battle.uncertain ? 5 : 4.4}
            pathOptions={{
              color: battle.uncertain ? "#6b5436" : "#6a241c",
              weight: 1,
              dashArray: battle.uncertain ? "2 2" : undefined,
              fillColor: battle.kind === "battle" ? "#9c2b2b" : "#a15c28",
              fillOpacity: dimAll ? 0.2 : 0.55,
              opacity: dimAll ? 0.35 : 1,
            }}
            eventHandlers={{
              click: (event) => {
                L.DomEvent.stopPropagation(event);
                onSelect({ kind: "battle", id: battle.id });
              },
            }}
          >
            <Tooltip>
              {battle.year} · {battle.name}
              {battle.uncertain ? " · 地望未定" : ""}
            </Tooltip>
          </CircleMarker>
        ))}
      {cell > 0 &&
        [...clusters.entries()].map(([key, group]) => {
          const lat = group.reduce((sum, item) => sum + item.lat, 0) / group.length;
          const lon = group.reduce((sum, item) => sum + item.lon, 0) / group.length;
          if (group.length === 1) {
            const battle = group[0];
            return (
              <CircleMarker
                key={battle.id}
                center={[battle.lat, battle.lon]}
                radius={battle.uncertain ? 5 : 4.4}
                pathOptions={{
                  color: battle.uncertain ? "#6b5436" : "#6a241c",
                  weight: 1,
                  dashArray: battle.uncertain ? "2 2" : undefined,
                  fillColor: battle.kind === "battle" ? "#9c2b2b" : "#a15c28",
                  fillOpacity: dimAll ? 0.2 : 0.55,
                  opacity: dimAll ? 0.35 : 1,
                }}
                eventHandlers={{
                  click: (event) => {
                    L.DomEvent.stopPropagation(event);
                    onSelect({ kind: "battle", id: battle.id });
                  },
                }}
              >
                <Tooltip>
                  {battle.year} · {battle.name}
                  {battle.uncertain ? " · 地望未定" : ""}
                </Tooltip>
              </CircleMarker>
            );
          }
          return (
            <Marker
              key={key}
              position={[lat, lon]}
              icon={L.divIcon({
                className: `battle-cluster${dimAll ? " is-dim" : ""}`,
                html: `<span class="cluster-badge" title="${group.length} 场">${group.length}</span>`,
                iconSize: [28, 28],
                iconAnchor: [14, 14],
              })}
              eventHandlers={{
                click: (event) => {
                  L.DomEvent.stopPropagation(event);
                  const next = group.slice().sort((a, b) => Math.abs(a.year - year) - Math.abs(b.year - year))[0];
                  const reduce = prefersReducedMotion();
                  const nextZoom = Math.max(zoom + 1.2, 6.2);
                  if (reduce) map.setView([lat, lon], nextZoom, { animate: false });
                  else map.flyTo([lat, lon], nextZoom, { duration: 0.45 });
                  onSelect({ kind: "battle", id: next.id });
                },
              }}
            >
              <Tooltip>
                {group.length} 场 · {group[0].year}–{group[group.length - 1].year}
              </Tooltip>
            </Marker>
          );
        })}
      {selected && <Situation battle={selected} />}
    </Pane>
  );
}

function Situation({ battle }: { battle: Battle }) {
  const a = sideColor(battle.belligerents[0], 0);
  const b = sideColor(battle.belligerents[1], 1);
  return (
    <>
      {(battle.arrows ?? []).map((arrow, index) => {
        const color = arrow.side === 0 ? a : b;
        const from: [number, number] = [arrow.from[1], arrow.from[0]];
        const to: [number, number] = [arrow.to[1], arrow.to[0]];
        const angle = bearing(from[0], from[1], to[0], to[1]);
        return (
          <Fragment key={index}>
            <Polyline positions={[from, to]} pathOptions={{ color, weight: 2.4, opacity: 0.9 }} />
            <Marker
              position={to}
              interactive={false}
              icon={L.divIcon({
                className: "arrow-head",
                html: `<span style="transform:rotate(${angle}deg);border-bottom-color:${color}"></span>`,
                iconSize: [0, 0],
                iconAnchor: [0, 0],
              })}
            />
          </Fragment>
        );
      })}
      {(battle.pins ?? []).map((pin) => (
        <Fragment key={pin.name}>
          <CircleMarker
            center={[pin.lat, pin.lon]}
            radius={pin.uncertain ? 7 : 5.5}
            pathOptions={{
              color: pin.side === 0 ? a : b,
              weight: 2,
              dashArray: pin.uncertain ? "3 2" : undefined,
              fillColor: "#fbf6ea",
              fillOpacity: 0.95,
            }}
          >
            <Tooltip permanent direction="top" className="pin-tip">
              {pin.uncertain ? "地望未定 · " : ""}
              {pin.name}
            </Tooltip>
          </CircleMarker>
        </Fragment>
      ))}
      <CircleMarker
        center={[battle.lat, battle.lon]}
        radius={8}
        pathOptions={{
          color: "#3a140f",
          weight: 2,
          dashArray: battle.uncertain ? "3 2" : undefined,
          fillColor: "#9c2b2b",
          fillOpacity: 0.95,
        }}
      >
        <Tooltip permanent direction="bottom">
          {battle.name}
        </Tooltip>
      </CircleMarker>
      <Marker
        position={[battle.lat + 0.18, battle.lon - 0.22]}
        interactive={false}
        icon={divLabel(battle.belligerents[0], "map-label side a")}
      />
      <Marker
        position={[battle.lat - 0.18, battle.lon + 0.22]}
        interactive={false}
        icon={divLabel(battle.belligerents[1], "map-label side b")}
      />
    </>
  );
}
