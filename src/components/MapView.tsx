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
  onHover: (title: string | null) => void;
  onSelect: (selection: Selection) => void;
  onZoom: (zoom: number) => void;
  ghost?: FeatureCollection | null;
};

const CHINA: L.LatLngBoundsExpression = [
  [18.2, 92],
  [46.8, 131],
];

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
      <Hydro year={props.year} />
      <CameraRig camera={props.camera} />
      <ZoomWatch onZoom={props.onZoom} />
      <GhostLayer ghost={props.ghost ?? null} />
      <SnapshotLayers {...props} />
      <SeatLayer year={props.year} layers={props.layers} onSelect={props.onSelect} selection={props.selection} />
      <CityLayer year={props.year} enabled={props.layers.city} onSelect={props.onSelect} />
      <ExtraLayer year={props.year} enabled={props.layers.polity} onSelect={props.onSelect} />
      <PeopleLayer year={props.year} enabled={props.layers.people} onSelect={props.onSelect} />
      <BattleLayer
        year={props.year}
        enabled={props.layers.battle}
        windowMode={props.windowMode}
        selection={props.selection}
        onSelect={props.onSelect}
      />
    </MapContainer>
  );
}

function ZoomWatch({ onZoom }: { onZoom: (zoom: number) => void }) {
  const map = useMap();
  const onZoomRef = useRef(onZoom);
  onZoomRef.current = onZoom;
  useMapEvents({
    zoomend: () => onZoomRef.current(map.getZoom()),
  });
  useEffect(() => {
    onZoomRef.current(map.getZoom());
  }, [map]);
  return null;
}

function CameraRig({ camera }: { camera: Camera | null }) {
  const map = useMap();
  useEffect(() => {
    if (!camera) return;
    if (camera.type === "home") {
      map.fitBounds(CHINA, { padding: [16, 16] });
      return;
    }
    map.flyTo([camera.lat, camera.lon], Math.max(map.getZoom(), 6.7), { duration: 0.6 });
  }, [camera, map]);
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

function Hydro({ year }: { year: number }) {
  const [rivers, setRivers] = useState<FeatureCollection | null>(null);
  const [lakes, setLakes] = useState<FeatureCollection | null>(null);
  const [labels, setLabels] = useState<FeatureCollection | null>(null);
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
    load("/data/hydro_labels.geojson", setLabels);
    return () => {
      cancel = true;
    };
  }, []);
  const riverData = rivers ? filterHydro(rivers, year) : null;
  const lakeData = lakes ? filterHydro(lakes, year) : null;
  const labelData = labels ? filterHydro(labels, year) : null;
  return (
    <Pane name="hydro" style={{ zIndex: 210 }}>
      {lakeData && (
        <GeoJSON
          key={`lakes-${year < 317 ? "yunmeng" : "dry"}`}
          data={lakeData}
          interactive={false}
          style={() => ({ color: "#6e8c8a", weight: 0.5, fillColor: "#8fafa8", fillOpacity: 0.42 })}
        />
      )}
      {riverData && (
        <GeoJSON
          key={`rivers-wash-${year < 317}`}
          data={riverData}
          interactive={false}
          style={(feature) => {
            const rank = Number((feature?.properties as { rank?: number } | null)?.rank ?? 4);
            return { color: "#e7f1f4", weight: rank <= 1 ? 4.2 : 1.6, opacity: 0.95 };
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
            return { color: "#1e3d4c", weight: rank <= 1 ? 1.65 : 0.65, opacity: 0.9 };
          }}
        />
      )}
      {labelData?.features.map((feature, index) => {
        const props = feature.properties as { title?: string; kind?: string };
        if (!props.title || (props.kind !== "trunk" && props.kind !== "lake")) return null;
        const plain = props.title.replace(/\s/g, "");
        if (!/王景|淮水|长江|云梦|巨野|济水|蒲昌/.test(plain)) return null;
        if (feature.geometry.type !== "Point") return null;
        const [lon, lat] = feature.geometry.coordinates;
        return (
          <Marker
            key={`${props.title}-${index}`}
            position={[lat, lon]}
            interactive={false}
            icon={divLabel(props.title.replace(/\s/g, ""), "map-label river")}
          />
        );
      })}
    </Pane>
  );
}

function GhostLayer({ ghost }: { ghost: FeatureCollection | null }) {
  const data = useMemo(() => {
    if (!ghost) return null;
    const features = ghost.features.filter((feature) => {
      const props = feature.properties as PolyProps | null;
      return props?.layer === "polity" && props.title && isCore(props.title);
    });
    return features.length ? { type: "FeatureCollection" as const, features } : null;
  }, [ghost]);
  if (!data) return null;
  return (
    <Pane name="ghost" style={{ zIndex: 248 }}>
      <GeoJSON
        data={data}
        interactive={false}
        style={() => ({
          color: "#9d2a22",
          weight: 1.35,
          opacity: 0.9,
          dashArray: "7 5",
          fillOpacity: 0,
        })}
      />
    </Pane>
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
  const active =
    hoverTitle ?? (selection?.kind === "regime" ? selection.title : null);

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
              const dim = Boolean(active) && !hot;
              return {
                color: hot ? "#1c140e" : "#4a3828",
                weight: hot ? 2.4 : core ? 1.05 : 0.55,
                fillColor: regimeColor(props.title),
                fillOpacity: hot ? 0.72 : dim ? 0.16 : core ? 0.4 : 0.16,
              };
            }}
            onHover={onHover}
            onClick={(props) => onSelect({ kind: "regime", title: props.title })}
          />
          <RegimeLabels features={polities.features} />
        </Pane>
      )}
      {layers.region && regions.features.length > 0 && (
        <Pane name="region" style={{ zIndex: 250 }}>
          <InteractivePolys
            key={`${phaseId}-region`}
            data={regions}
            styleFor={(props) => {
              const qiao = props.category === "侨州";
              return {
                color: active === props.title ? "#24180f" : qiao ? "#3c6284" : "#4e3b2a",
                weight: active === props.title ? 2 : qiao ? 1.15 : 0.85,
                fillColor: qiao ? "#d7e3ee" : "#c4a574",
                fillOpacity: active === props.title ? 0.16 : qiao ? 0.12 : 0,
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
          <RegionLabels features={regions.features} />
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

function RegimeLabels({ features }: { features: Feature[] }) {
  return (
    <>
      {features.map((feature) => {
        const props = feature.properties as PolyProps;
        if (!props.anchor || !isCore(props.title)) return null;
        const [lon, lat] = props.anchor;
        return (
          <Marker
            key={props.fid}
            position={[lat, lon]}
            icon={divLabel(props.title, "map-label regime")}
            interactive={false}
          />
        );
      })}
    </>
  );
}

function RegionLabels({ features }: { features: Feature[] }) {
  const map = useMap();
  const [zoom, setZoom] = useState(map.getZoom());
  useMapEvents({ zoomend: () => setZoom(map.getZoom()) });
  if (zoom < 5.6) return null;
  return (
    <>
      {features.map((feature) => {
        const props = feature.properties as PolyProps;
        if (!props.anchor) return null;
        const [lon, lat] = props.anchor;
        const qiao = props.category === "侨州";
        return (
          <Marker
            key={props.fid}
            position={[lat, lon]}
            icon={divLabel((qiao ? "侨 " : "") + props.title, qiao ? "map-label zhou qiao" : "map-label zhou")}
            interactive={false}
          />
        );
      })}
    </>
  );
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
    if (p.level === "jun") return layers.jun && (zoom >= 5.1 || near);
    if (p.level === "xian") return layers.xian && (zoom >= 6.15 || (near && zoom >= 5.6));
    return layers.pass && (zoom >= 5.4 || near);
  });
  return (
    <Pane name="seats" style={{ zIndex: 420 }}>
      {visible.map((feature) => {
        const [lon, lat] = feature.geometry.coordinates;
        const p = feature.properties;
        const qiao = (p.note || "").includes("侨");
        const labelZoom = p.level === "xian" ? 7.3 : 5.6;
        return (
          <Fragment key={p.id}>
            <CircleMarker
              center={[lat, lon]}
              radius={p.level === "pass" ? 4.5 : p.level === "jun" ? 3.4 : 2.6}
              pathOptions={{
                color: qiao ? "#3c6284" : p.level === "pass" ? "#6b3a22" : "#3d3428",
                weight: 1,
                dashArray: qiao ? "2 1.4" : undefined,
                fillColor: qiao ? "#f4f7fb" : p.level === "pass" ? "#e6d2a8" : p.level === "jun" ? "#2c241c" : "#f7f1e4",
                fillOpacity: 0.95,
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
            {zoom >= labelZoom && (
              <Marker
                position={[lat, lon]}
                icon={divLabel((qiao ? "侨" : "") + p.name, `map-label seat ${p.level}${qiao ? " qiao" : ""}`)}
                interactive={false}
              />
            )}
          </Fragment>
        );
      })}
    </Pane>
  );
}

function CityLayer({
  year,
  enabled,
  onSelect,
}: {
  year: number;
  enabled: boolean;
  onSelect: (selection: Selection) => void;
}) {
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
  if (!enabled || !data) return null;
  const features = data.filter((feature) => {
    const p = feature.properties as CityProps;
    if (year < p.from || year > p.to) return false;
    if (typeof p.appear === "number" && year < p.appear) return false;
    if (typeof p.vanish === "number" && year >= p.vanish) return false;
    return true;
  });
  return (
    <Pane name="cities" style={{ zIndex: 410 }}>
      {features.map((feature, index) => {
        const p = feature.properties as CityProps;
        if (feature.geometry.type !== "Point") return null;
        const [lon, lat] = feature.geometry.coordinates;
        return (
          <CircleMarker
            key={`${p.name}-${index}`}
            center={[lat, lon]}
            radius={p.capital ? 4 : 2.5}
            pathOptions={{ color: "#214e3d", weight: 1, fillColor: "#d8b15a", fillOpacity: 0.9 }}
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
}: {
  year: number;
  enabled: boolean;
  onSelect: (selection: Selection) => void;
}) {
  if (!enabled) return null;
  const active = extras.filter((item) => year >= item.from && year <= item.to);
  return (
    <Pane name="extras" style={{ zIndex: 460 }}>
      {active.map((item) => (
        <Fragment key={item.id}>
          <CircleMarker
            center={[item.lat, item.lon]}
            radius={7}
            pathOptions={{ color: "#3a2a55", weight: 1.4, fillColor: regimeColor(item.title), fillOpacity: 0.95 }}
            eventHandlers={{
              click: (event) => {
                L.DomEvent.stopPropagation(event);
                onSelect({ kind: "regime", title: item.title, marker: true });
              },
            }}
          >
            <Tooltip>仅标都城，不绘疆界</Tooltip>
          </CircleMarker>
          <Marker position={[item.lat, item.lon]} icon={divLabel(item.title, "map-label extra")} interactive={false} />
        </Fragment>
      ))}
    </Pane>
  );
}

function PeopleLayer({
  year,
  enabled,
  onSelect,
}: {
  year: number;
  enabled: boolean;
  onSelect: (selection: Selection) => void;
}) {
  if (!enabled) return null;
  const list = PEOPLE.filter((person) => personActive(person, year));
  return (
    <Pane name="people" style={{ zIndex: 510 }}>
      {list.map((person) => {
        const pile = list.filter(
          (other) => Math.abs(other.lon - person.lon) < 0.08 && Math.abs(other.lat - person.lat) < 0.08,
        );
        const index = pile.findIndex((other) => other.id === person.id);
        const lat = person.lat + (index - (pile.length - 1) / 2) * 0.16;
        const lon = person.lon + (index % 2 === 0 ? 0.1 : -0.1);
        return (
          <Marker
            key={person.id}
            position={[lat, lon]}
            icon={divLabel(person.name.slice(-1), "map-label person")}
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
  const cell = windowMode === "all" && zoom < 6 ? (zoom < 4.8 ? 2.6 : 1.35) : 0;
  const clusters = new Map<string, Battle[]>();
  if (cell > 0) {
    for (const battle of rest) {
      const key = `${Math.round(battle.lon / cell)}:${Math.round(battle.lat / cell)}`;
      const list = clusters.get(key) ?? [];
      list.push(battle);
      clusters.set(key, list);
    }
  }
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
              fillOpacity: 0.55,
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
          return (
            <CircleMarker
              key={key}
              center={[lat, lon]}
              radius={group.length > 4 ? 9 : 6}
              pathOptions={{ color: "#6a241c", weight: 1, fillColor: "#9c2b2b", fillOpacity: 0.72 }}
              eventHandlers={{
                click: () => {
                  const next = group.slice().sort((a, b) => Math.abs(a.year - year) - Math.abs(b.year - year))[0];
                  map.flyTo([lat, lon], Math.max(zoom + 1.2, 6.2), { duration: 0.45 });
                  onSelect({ kind: "battle", id: next.id });
                },
              }}
            >
              <Tooltip>
                {group.length} 场 · {group[0].year}–{group[group.length - 1].year}
              </Tooltip>
            </CircleMarker>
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
              fillColor: "#f6edd9",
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
