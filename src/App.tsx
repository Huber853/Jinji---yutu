import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { battles, extras, seats } from "./catalog";
import { AtlasMap, type Camera } from "./components/MapView";
import { ERA_BANDS, eraLabel } from "./era";
import { PEOPLE, personActive, type MapLink, type Person } from "./people";
import { GROUP_LABEL, REGIMES, isCore, regimeColor, type RegimeGroup } from "./regimes";
import type { FeatureCollection } from "geojson";
import type { LayerKey, Phase, PolyProps, Selection, WindowMode } from "./types";

const SPEEDS = [
  { id: "slow", label: "慢", ms: 900 },
  { id: "mid", label: "中", ms: 520 },
  { id: "fast", label: "快", ms: 280 },
] as const;

type SpeedId = (typeof SPEEDS)[number]["id"];

const LAYER_ITEMS: { key: LayerKey; label: string; hint: string; group: "regime" | "admin" | "event" }[] = [
  { key: "polity", label: "政权", hint: "示意疆域", group: "regime" },
  { key: "region", label: "州", hint: "含侨州，示意界", group: "admin" },
  { key: "jun", label: "郡", hint: "治所，中等比例后见名", group: "admin" },
  { key: "xian", label: "县", hint: "治所，再近才见名", group: "admin" },
  { key: "pass", label: "关隘", hint: "津要", group: "admin" },
  { key: "city", label: "城邑", hint: "都城与重镇", group: "admin" },
  { key: "battle", label: "战役", hint: "118 条编年", group: "event" },
  { key: "people", label: "人物", hint: "本年在世", group: "event" },
];

const WINDOWS: { id: WindowMode; label: string }[] = [
  { id: "year", label: "当年" },
  { id: "pm2", label: "前后两年" },
  { id: "pm5", label: "前后五年" },
  { id: "all", label: "全部上图" },
];

const STORIES: { id: string; title: string; ids: string[] }[] = [
  { id: "miewu", title: "灭吴", ids: ["b005", "b006", "b007", "b008"] },
  { id: "bawang", title: "八王之乱", ids: ["b009", "b015", "b018", "b020", "b021", "b024"] },
  { id: "yongjia", title: "永嘉之祸", ids: ["b030", "b031", "b034", "b036"] },
  { id: "feishui", title: "淝水之战", ids: ["b075", "b076", "b077"] },
  { id: "liuyu", title: "刘裕北伐", ids: ["b101", "b108", "b109"] },
];

const NARROW = "(max-width: 859px)";

function windowSpan(mode: WindowMode) {
  if (mode === "year") return 0;
  if (mode === "pm2") return 2;
  if (mode === "pm5") return 5;
  return 999;
}

function useNarrow() {
  const [narrow, setNarrow] = useState(() => window.matchMedia(NARROW).matches);
  useEffect(() => {
    const mq = window.matchMedia(NARROW);
    const onChange = () => setNarrow(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  return narrow;
}

export function App() {
  const narrow = useNarrow();
  const [phases, setPhases] = useState<Phase[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [year, setYear] = useState(383);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<SpeedId>("mid");
  const [layers, setLayers] = useState<Record<LayerKey, boolean>>({
    polity: true,
    region: true,
    jun: false,
    xian: false,
    pass: false,
    city: false,
    battle: false,
    people: false,
  });
  const [showHydro, setShowHydro] = useState(true);
  const [windowMode, setWindowMode] = useState<WindowMode>("pm2");
  const [hoverTitle, setHoverTitle] = useState<string | null>(null);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [camera, setCamera] = useState<Camera | null>(null);
  const [zoom, setZoom] = useState(4);
  const [snap, setSnap] = useState<FeatureCollection | null>(null);
  const [ghost, setGhost] = useState<FeatureCollection | null>(null);
  const prevSnap = useRef<FeatureCollection | null>(null);
  const prevPhase = useRef<string | null>(null);
  const [story, setStory] = useState<string | null>(null);
  const [storyStep, setStoryStep] = useState(0);
  const [query, setQuery] = useState("");
  const [about, setAbout] = useState(false);
  const [railOpen, setRailOpen] = useState(false);
  const [legendOpen, setLegendOpen] = useState(false);
  const [groups, setGroups] = useState({ base: false, regime: false, admin: false, event: false });
  const [drawer, setDrawer] = useState<null | "battles" | "people" | "detail">(null);
  const [returnTo, setReturnTo] = useState<null | "battles" | "people">(null);
  const [personRegime, setPersonRegime] = useState("全部");
  const nonce = useRef(1);
  const [hydrated, setHydrated] = useState(false);

  function fly(lat: number, lon: number) {
    nonce.current += 1;
    setCamera({ type: "fly", lat, lon, nonce: nonce.current });
  }

  function goHome() {
    nonce.current += 1;
    setCamera({ type: "home", nonce: nonce.current });
  }

  function showDetail(back: null | "battles" | "people") {
    setReturnTo(back);
    setDrawer("detail");
    if (narrow) setRailOpen(false);
  }

  function openRegime(title: string, marker = false) {
    setSelection({ kind: "regime", title, marker });
    showDetail(null);
    const extra = extras.find((item) => item.title === title && year >= item.from && year <= item.to);
    if (extra) {
      fly(extra.lat, extra.lon);
      return;
    }
    if (snap) {
      const feature = snap.features.find((item) => {
        const props = item.properties as PolyProps | null;
        return props?.layer === "polity" && props.title === title && props.anchor;
      });
      const anchor = (feature?.properties as PolyProps | undefined)?.anchor;
      if (anchor) fly(anchor[1], anchor[0]);
    }
  }

  function openBattle(id: string) {
    const battle = battles.find((item) => item.id === id);
    if (!battle) return;
    setYear(battle.year);
    setSelection({ kind: "battle", id });
    setLayers((current) => ({ ...current, battle: true }));
    showDetail("battles");
    fly(battle.lat, battle.lon);
  }

  function openPerson(id: string) {
    const person = PEOPLE.find((item) => item.id === id);
    if (!person) return;
    setYear(person.year);
    setSelection({ kind: "person", id });
    setLayers((current) => ({ ...current, people: true }));
    showDetail("people");
    fly(person.lat, person.lon);
  }

  function toggleLayer(key: LayerKey) {
    setLayers((current) => ({ ...current, [key]: !current[key] }));
  }

  function toggleRail() {
    setRailOpen((open) => !open);
    if (narrow) setDrawer(null);
  }

  function openList(which: "battles" | "people") {
    setDrawer((current) => (current === which ? null : which));
    setSelection(null);
    if (which === "battles") setLayers((current) => ({ ...current, battle: true }));
    if (which === "people") setLayers((current) => ({ ...current, people: true }));
    if (narrow) setRailOpen(false);
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const y = Number(params.get("year"));
    if (y >= 265 && y <= 420) setYear(y);
    const battleId = params.get("battle");
    if (battleId && battles.some((b) => b.id === battleId)) {
      setSelection({ kind: "battle", id: battleId });
      setLayers((current) => ({ ...current, battle: true }));
      setDrawer("detail");
      setReturnTo("battles");
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    const params = new URLSearchParams();
    params.set("year", String(year));
    if (selection?.kind === "battle") params.set("battle", selection.id);
    window.history.replaceState(null, "", `?${params.toString()}`);
  }, [hydrated, year, selection]);

  useEffect(() => {
    fetch("/data/phases.json")
      .then((r) => {
        if (!r.ok) throw new Error("图幅索引没有载入");
        return r.json();
      })
      .then((data) => setPhases(data.phases))
      .catch((error: Error) => setLoadError(error.message));
  }, []);

  const phase = phases?.find((item) => year >= item.from && year <= item.to) ?? null;

  useEffect(() => {
    if (!phase) return;
    let cancel = false;
    fetch(`/data/${phase.file}`)
      .then((r) => {
        if (!r.ok) throw new Error("这一幅地图没有载入");
        return r.json();
      })
      .then((data) => {
        if (!cancel) setSnap(data);
      })
      .catch((error: Error) => {
        if (!cancel) setLoadError(error.message);
      });
    return () => {
      cancel = true;
    };
  }, [phase]);

  useEffect(() => {
    if (!snap || !phase) return;
    if (prevPhase.current && prevPhase.current !== phase.id && prevSnap.current) {
      setGhost(prevSnap.current);
    }
    prevSnap.current = snap;
    prevPhase.current = phase.id;
  }, [snap, phase]);

  useEffect(() => {
    if (!story) return;
    const spec = STORIES.find((item) => item.id === story);
    if (!spec) return;
    const id = spec.ids[storyStep];
    if (!id) {
      setStory(null);
      return;
    }
    openBattle(id);
    if (storyStep >= spec.ids.length - 1) return;
    const timer = window.setTimeout(() => setStoryStep((step) => step + 1), 1700);
    return () => window.clearTimeout(timer);
  }, [story, storyStep]);

  useEffect(() => {
    if (!playing) return;
    const ms = SPEEDS.find((item) => item.id === speed)?.ms ?? 520;
    const timer = window.setInterval(() => {
      setYear((current) => (current >= 420 ? 420 : current + 1));
    }, ms);
    return () => window.clearInterval(timer);
  }, [playing, speed]);

  useEffect(() => {
    if (year >= 420) setPlaying(false);
  }, [year]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT")) return;
      if (event.key === "ArrowRight") {
        event.preventDefault();
        setYear((current) => Math.min(420, current + (event.shiftKey ? 10 : 1)));
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        setYear((current) => Math.max(265, current - (event.shiftKey ? 10 : 1)));
      } else if (event.key === " ") {
        event.preventDefault();
        setPlaying((value) => !value);
      } else if (event.key === "Escape") {
        setSelection(null);
        setAbout(false);
        setDrawer(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const polityTitles = useMemo(() => {
    if (!snap) return [];
    const titles = new Set<string>();
    for (const feature of snap.features) {
      const props = feature.properties as PolyProps | null;
      if (props?.layer === "polity") titles.add(props.title);
    }
    for (const extra of extras) {
      if (year >= extra.from && year <= extra.to) titles.add(extra.title);
    }
    return [...titles];
  }, [snap, year]);

  const visibleBattles = useMemo(() => {
    const span = windowSpan(windowMode);
    return battles
      .filter((battle) => Math.abs(battle.year - year) <= span)
      .sort((a, b) => Math.abs(a.year - year) - Math.abs(b.year - year) || a.year - b.year);
  }, [year, windowMode]);

  const searchHits = useMemo(() => {
    const q = query.trim();
    if (!q) return [];
    const hits: { label: string; detail: string; run: () => void }[] = [];
    for (const battle of battles) {
      if (battle.name.includes(q) || battle.place.includes(q) || String(battle.year).includes(q)) {
        hits.push({
          label: `${battle.year} ${battle.name}`,
          detail: battle.place,
          run: () => openBattle(battle.id),
        });
      }
      if (hits.length >= 6) break;
    }
    for (const person of PEOPLE) {
      if (hits.length >= 8) break;
      if (person.name.includes(q)) {
        hits.push({ label: person.name, detail: person.role, run: () => openPerson(person.id) });
      }
    }
    for (const title of Object.keys(REGIMES)) {
      if (title.includes(q) && hits.length < 8) {
        hits.push({ label: title, detail: REGIMES[title].years, run: () => openRegime(title) });
      }
    }
    for (const feature of seats.features) {
      if (hits.length >= 10) break;
      if (feature.properties.name.includes(q)) {
        const [lon, lat] = feature.geometry.coordinates;
        hits.push({
          label: feature.properties.name,
          detail: feature.properties.level === "jun" ? "郡治" : feature.properties.level === "xian" ? "县治" : "关隘",
          run: () => {
            setYear((current) => Math.min(feature.properties.to, Math.max(feature.properties.from, current)));
            setLayers((current) => ({
              ...current,
              jun: feature.properties.level === "jun" ? true : current.jun,
              xian: feature.properties.level === "xian" ? true : current.xian,
              pass: feature.properties.level === "pass" ? true : current.pass,
            }));
            setSelection({ kind: "seat", id: feature.properties.id });
            showDetail(null);
            fly(lat, lon);
          },
        });
      }
    }
    return hits.slice(0, 8);
  }, [query, year]);

  if (loadError && !phases) {
    return <div className="boot error">图没有打开。{loadError}</div>;
  }
  if (!phases || !phase) {
    return <div className="boot">正在展开公元 265–420 年的图幅…</div>;
  }

  const selectedBattle = selection?.kind === "battle" ? battles.find((b) => b.id === selection.id) : undefined;
  const selectedSeat = selection?.kind === "seat" ? seats.features.find((f) => f.properties.id === selection.id) : undefined;
  const onSummary = [
    layers.polity ? "政权" : null,
    layers.region ? "州界" : null,
    layers.jun ? "郡" : null,
    layers.xian ? "县" : null,
    layers.pass ? "关隘" : null,
    layers.city ? "城邑" : null,
    layers.battle ? "战役" : null,
    layers.people ? "人物" : null,
  ].filter(Boolean);

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <h1>晋纪舆图</h1>
          <p className="eyebrow">265–420</p>
        </div>
        <div className="search">
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="搜战役、政权、郡、县"
            aria-label="搜索"
          />
          {query && searchHits.length > 0 && (
            <ul className="search-hits">
              {searchHits.map((hit) => (
                <li key={hit.label + hit.detail}>
                  <button
                    type="button"
                    onClick={() => {
                      hit.run();
                      setQuery("");
                    }}
                  >
                    <strong>{hit.label}</strong>
                    <span>{hit.detail}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </header>

      <div className={`stage${drawer ? " with-drawer" : ""}`}>
        <div className="rail-slot">
          <nav className="slim" aria-label="图面工具">
            <button type="button" aria-pressed={railOpen} onClick={toggleRail}>
              图层
            </button>
            <button
              type="button"
              aria-pressed={railOpen && legendOpen}
              onClick={() => {
                setRailOpen(true);
                setLegendOpen(true);
                if (narrow) setDrawer(null);
              }}
            >
              图例
            </button>
            <button type="button" aria-pressed={drawer === "battles"} onClick={() => openList("battles")}>
              战役
            </button>
            <button type="button" aria-pressed={drawer === "people"} onClick={() => openList("people")}>
              人物
            </button>
            <div className="spacer" />
            <button type="button" onClick={goHome}>
              全图
            </button>
            <button type="button" onClick={() => setAbout(true)}>
              出处
            </button>
          </nav>
          <aside className="colophon" aria-label="年份">
            <div className="year-block">
              <p className="year-figure">
                <span className="year-prefix">公元</span>
                <span className="year-num">{year}</span>
                <span className="year-unit">年</span>
              </p>
              <p className="era-name">{eraLabel(year)}</p>
            </div>
            <p className="situation">{phase.caption}</p>
            <div className="play-group" role="group" aria-label="播放">
              <button type="button" onClick={() => setYear((current) => Math.max(265, current - 1))} aria-label="上一年">
                上一年
              </button>
              <button type="button" className={playing ? "on" : ""} aria-pressed={playing} onClick={() => setPlaying((value) => !value)}>
                {playing ? "暂停" : "播放"}
              </button>
              <button type="button" onClick={() => setYear((current) => Math.min(420, current + 1))} aria-label="下一年">
                下一年
              </button>
              {SPEEDS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={speed === item.id ? "on" : ""}
                  aria-pressed={speed === item.id}
                  onClick={() => setSpeed(item.id)}
                >
                  {item.label}
                </button>
              ))}
              <details className="stories">
                <summary>纪事</summary>
                <div className="stories-pop">
                  {STORIES.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className={story === item.id ? "on" : ""}
                      onClick={() => {
                        setPlaying(false);
                        setStory(item.id);
                        setStoryStep(0);
                      }}
                    >
                      {item.title}
                    </button>
                  ))}
                </div>
              </details>
            </div>
            <div className="band-wrap">
              <div className="era-bands" role="listbox" aria-label="时期">
                {ERA_BANDS.map((band) => {
                  const current = year >= band.from && year <= band.to;
                  return (
                    <button
                      key={band.short}
                      type="button"
                      role="option"
                      aria-selected={current}
                      className={current ? "is-now" : ""}
                      style={{ flexGrow: band.to - band.from + 1, ["--band" as string]: band.band }}
                      title={`${band.from}–${band.to} ${band.label}`}
                      onClick={() => setYear(band.from)}
                    >
                      <span>{band.short}</span>
                    </button>
                  );
                })}
              </div>
              <p className="era-current">
                {ERA_BANDS.find((band) => year >= band.from && year <= band.to)?.label}
              </p>
              <input
                type="range"
                min={265}
                max={420}
                value={year}
                aria-label="年份"
                aria-valuetext={`公元${year}年 ${eraLabel(year)}`}
                onChange={(event) => setYear(Number(event.target.value))}
              />
            </div>
            <p className="sr-only" aria-live="polite">
              公元{year}年。{eraLabel(year)}。{phase.caption}
            </p>
          </aside>
          {railOpen && (
            <aside className="rail-panel" aria-label="图层">
              <div className="panel-head">
                <h2>图层</h2>
                <button type="button" className="close" onClick={() => setRailOpen(false)}>
                  关闭
                </button>
              </div>
              <p className="status-line">当前：{onSummary.length ? onSummary.join("、") : "无"}</p>
              <div className="panel-scroll">
                <Disclosure title="底图" open={groups.base} onToggle={() => setGroups((g) => ({ ...g, base: !g.base }))}>
                  <LayerToggle label="水系" hint="墨线河流与湖泽" on={showHydro} onClick={() => setShowHydro((v) => !v)} />
                </Disclosure>
                <Disclosure title="政权" open={groups.regime} onToggle={() => setGroups((g) => ({ ...g, regime: !g.regime }))}>
                  {LAYER_ITEMS.filter((item) => item.group === "regime").map((item) => (
                    <LayerToggle
                      key={item.key}
                      label={item.label}
                      hint={item.hint}
                      on={layers[item.key]}
                      onClick={() => toggleLayer(item.key)}
                    />
                  ))}
                </Disclosure>
                <Disclosure title="行政" open={groups.admin} onToggle={() => setGroups((g) => ({ ...g, admin: !g.admin }))}>
                  {LAYER_ITEMS.filter((item) => item.group === "admin").map((item) => (
                    <LayerToggle
                      key={item.key}
                      label={item.label}
                      hint={item.hint}
                      on={layers[item.key]}
                      onClick={() => toggleLayer(item.key)}
                    />
                  ))}
                </Disclosure>
                <Disclosure title="事件" open={groups.event} onToggle={() => setGroups((g) => ({ ...g, event: !g.event }))}>
                  {LAYER_ITEMS.filter((item) => item.group === "event").map((item) => (
                    <LayerToggle
                      key={item.key}
                      label={item.label}
                      hint={item.hint}
                      on={layers[item.key]}
                      onClick={() => toggleLayer(item.key)}
                    />
                  ))}
                </Disclosure>
                <Disclosure title="图例" open={legendOpen} onToggle={() => setLegendOpen((v) => !v)}>
                  <Legend titles={polityTitles} hover={hoverTitle} onHover={setHoverTitle} onOpen={openRegime} />
                  <LineKeys />
                  <p className="fine">
                    州界是示意线。郡、县只标治所。西燕、仇池、翟魏没有单独的疆域多边形，只标都城。
                    {zoom < LABEL_HINT ? " 再放大，郡名才出现；县名要更近。" : ""}
                  </p>
                </Disclosure>
              </div>
            </aside>
          )}
        </div>

        <div className="map-wrap">
          <AtlasMap
            snap={snap}
            phaseId={phase.id}
            year={year}
            layers={layers}
            windowMode={windowMode}
            hoverTitle={hoverTitle}
            selection={selection}
            camera={camera}
            showHydro={showHydro}
            layoutKey={`${railOpen}-${drawer ?? "none"}-${narrow ? "n" : "w"}`}
            onHover={setHoverTitle}
            onZoom={setZoom}
            ghost={ghost}
            onSelect={(next) => {
              if (next.kind === "battle") openBattle(next.id);
              else if (next.kind === "person") openPerson(next.id);
              else if (next.kind === "regime") openRegime(next.title, next.marker);
              else if (next.kind === "seat") {
                const feature = seats.features.find((item) => item.properties.id === next.id);
                setSelection(next);
                showDetail(null);
                if (feature) {
                  const [lon, lat] = feature.geometry.coordinates;
                  fly(lat, lon);
                }
              } else {
                setSelection(next);
                showDetail(null);
              }
            }}
          />
          {loadError && <p className="map-error">{loadError}</p>}
        </div>

        {drawer && (
          <aside className="drawer" aria-label={drawer === "detail" ? "详情" : drawer === "people" ? "人物" : "战役"}>
            {drawer === "battles" && (
              <BattleList
                battles={visibleBattles}
                total={battles.length}
                mode={windowMode}
                onMode={setWindowMode}
                selectedId={selection?.kind === "battle" ? selection.id : null}
                onOpen={openBattle}
                onClose={() => setDrawer(null)}
              />
            )}
            {drawer === "people" && (
              <PeopleList
                year={year}
                regime={personRegime}
                onRegime={setPersonRegime}
                selectedId={selection?.kind === "person" ? selection.id : null}
                onOpen={openPerson}
                onClose={() => setDrawer(null)}
              />
            )}
            {drawer === "detail" && selection && (
              <div className="drawer-body detail">
                <div className="drawer-head">
                  {returnTo ? (
                    <button type="button" className="back" onClick={() => { setSelection(null); setDrawer(returnTo); }}>
                      返回列表
                    </button>
                  ) : (
                    <span />
                  )}
                  <button type="button" className="close" onClick={() => { setSelection(null); setDrawer(null); }}>
                    关闭
                  </button>
                </div>
                {selection.kind === "person" ? (
                  <PersonCard
                    person={PEOPLE.find((person) => person.id === selection.id)!}
                    onJump={(link) => {
                      setYear(link.year);
                      fly(link.lat, link.lon);
                    }}
                  />
                ) : (
                  <Inspector selection={selection} battle={selectedBattle} seat={selectedSeat} />
                )}
              </div>
            )}
          </aside>
        )}

        <div className="sheet-bar" role="toolbar" aria-label="面板">
          <button type="button" aria-pressed={railOpen} onClick={toggleRail}>
            图层
          </button>
          <button type="button" aria-pressed={drawer === "battles"} onClick={() => openList("battles")}>
            战役
          </button>
          <button type="button" aria-pressed={drawer === "people"} onClick={() => openList("people")}>
            人物
          </button>
          <button type="button" aria-pressed={Boolean(selection) && drawer === "detail"} onClick={() => selection && showDetail(returnTo)}>
            详情
          </button>
        </div>
      </div>
      {about && <About onClose={() => setAbout(false)} />}
    </div>
  );
}

const LABEL_HINT = 5.5;

function Disclosure({ title, open, onToggle, children }: { title: string; open: boolean; onToggle: () => void; children: ReactNode }) {
  return (
    <section className="disclosure">
      <h2>
        <button type="button" aria-expanded={open} onClick={onToggle}>
          <span aria-hidden="true">{open ? "▾" : "▸"}</span>
          {title}
        </button>
      </h2>
      {open ? <div className="disclosure-body">{children}</div> : null}
    </section>
  );
}

function LayerToggle({ label, hint, on, onClick }: { label: string; hint: string; on: boolean; onClick: () => void }) {
  return (
    <button type="button" className={`layer-toggle${on ? " on" : ""}`} aria-pressed={on} onClick={onClick}>
      <span className="toggle-mark">{on ? "开" : "关"}</span>
      <span>
        <b>{label}</b>
        <small>{hint}</small>
      </span>
    </button>
  );
}

function Accordion({ title, children }: { title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <section className="accordion">
      <h3>
        <button type="button" className="accordion-toggle" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
          <span aria-hidden="true">{open ? "▾" : "▸"}</span>
          {title}
        </button>
      </h3>
      {open ? <div className="accordion-body">{children}</div> : null}
    </section>
  );
}

function LineKeys() {
  return (
    <div className="line-keys" aria-label="线划">
      <div className="line-key"><i className="line-sample ghost" /> 朱红虚线 · 上一幅政权界</div>
      <div className="line-key"><i className="line-sample" /> 墨线 · 土著州界</div>
      <div className="line-key"><i className="line-sample qiao" /> 蓝灰点线 · 侨州</div>
      <div className="line-key"><i className="line-sample river" /> 墨线 · 河流</div>
      <div className="line-key"><i className="dot-sample" /> 郡治</div>
      <div className="line-key"><i className="dot-sample hollow" /> 侨置空心点</div>
    </div>
  );
}

function Legend({
  titles,
  hover,
  onHover,
  onOpen,
}: {
  titles: string[];
  hover: string | null;
  onHover: (title: string | null) => void;
  onOpen: (title: string) => void;
}) {
  const groups: RegimeGroup[] = ["jin", "sixteen", "related"];
  const neighbors = titles.filter((title) => (REGIMES[title]?.group ?? "neighbor") === "neighbor");
  return (
    <div className="legend-scroll">
      {groups.map((group) => {
        const items = titles.filter((title) => (REGIMES[title]?.group ?? "neighbor") === group);
        if (!items.length) return null;
        return (
          <section key={group}>
            <h3 className="kicker">{GROUP_LABEL[group]}</h3>
            <ul className="legend-list">
              {items.map((title) => (
                <li key={title}>
                  <button
                    type="button"
                    className={hover === title ? "hot" : ""}
                    onMouseEnter={() => onHover(title)}
                    onMouseLeave={() => onHover(null)}
                    onClick={() => onOpen(title)}
                  >
                    <i style={{ background: regimeColor(title) }} />
                    <span>{title}</span>
                    {!isCore(title) && <em>邻</em>}
                    {REGIMES[title]?.group === "related" && ["西燕", "仇池", "翟魏"].includes(title) && <em>都</em>}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      {neighbors.length > 0 && (
        <Accordion title={`周边（${neighbors.length}）`}>
          <ul className="legend-list">
            {neighbors.map((title) => (
              <li key={title}>
                <button type="button" onMouseEnter={() => onHover(title)} onMouseLeave={() => onHover(null)} onClick={() => onOpen(title)}>
                  <i style={{ background: regimeColor(title) }} />
                  <span>{title}</span>
                </button>
              </li>
            ))}
          </ul>
        </Accordion>
      )}
    </div>
  );
}

function BattleList({
  battles: rows,
  total,
  mode,
  onMode,
  selectedId,
  onOpen,
  onClose,
}: {
  battles: typeof battles;
  total: number;
  mode: WindowMode;
  onMode: (mode: WindowMode) => void;
  selectedId: string | null;
  onOpen: (id: string) => void;
  onClose: () => void;
}) {
  return (
    <>
      <div className="drawer-head">
        <h2>战役</h2>
        <span className="fine">
          {rows.length}/{total}
        </span>
        <button type="button" className="close" onClick={onClose}>
          关闭
        </button>
      </div>
      <div className="drawer-body">
        <div className="window-row" role="group" aria-label="战役时间窗">
          {WINDOWS.map((item) => (
            <button key={item.id} type="button" className={mode === item.id ? "on" : ""} aria-pressed={mode === item.id} onClick={() => onMode(item.id)}>
              {item.label}
            </button>
          ))}
        </div>
        <ul className="battle-list">
          {rows.length === 0 && <li className="empty">这几年没有编入的战役。可以改成「全部上图」。</li>}
          {rows.map((battle) => (
            <li key={battle.id}>
              <button type="button" className={selectedId === battle.id ? "current" : ""} onClick={() => onOpen(battle.id)}>
                <b>
                  {battle.year} {battle.name}
                </b>
                <span>
                  {battle.place}
                  {battle.uncertain ? " · 地望未定" : ""}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}

function PeopleList({
  year,
  regime,
  onRegime,
  selectedId,
  onOpen,
  onClose,
}: {
  year: number;
  regime: string;
  onRegime: (value: string) => void;
  selectedId: string | null;
  onOpen: (id: string) => void;
  onClose: () => void;
}) {
  const active = PEOPLE.filter((person) => personActive(person, year));
  const regimes = ["全部", ...Array.from(new Set(active.map((person) => person.regime)))];
  const shown = active.filter((person) => regime === "全部" || person.regime === regime);
  return (
    <>
      <div className="drawer-head">
        <h2>人物</h2>
        <span className="fine">
          {shown.length}/{PEOPLE.length}
        </span>
        <button type="button" className="close" onClick={onClose}>
          关闭
        </button>
      </div>
      <div className="drawer-body">
        <div className="chip-row">
          {regimes.map((item) => (
            <button key={item} type="button" className={regime === item ? "on" : ""} aria-pressed={regime === item} onClick={() => onRegime(item)}>
              {item}
            </button>
          ))}
        </div>
        <ul className="battle-list">
          {shown.length === 0 && <li className="empty">这一年没有收录中的在世人物。可改年份，或看 265 年的禅代诸人。</li>}
          {shown.map((person) => (
            <li key={person.id}>
              <button type="button" className={person.id === selectedId ? "current" : ""} onClick={() => onOpen(person.id)}>
                <b>
                  {person.name}
                  {person.portrait ? "" : " · 无像"}
                </b>
                <span>
                  {person.dates} · {person.regime} · {person.role}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}

function PersonCard({ person, onJump }: { person: Person; onJump: (link: MapLink) => void }) {
  const names = [person.courtesy ? `字${person.courtesy}` : "", person.childhood ? `小字${person.childhood}` : ""].filter(Boolean).join("，");
  return (
    <article className="person-card">
      <p className="kicker">
        {person.regime} · {person.role}
      </p>
      <h2>{person.name}</h2>
      <p className="place">
        {person.dates}
        {names ? ` · ${names}` : ""}
        <span>{person.origin}</span>
      </p>
      <button type="button" className="textish" onClick={() => onJump({ year: person.year, label: person.place, lon: person.lon, lat: person.lat })}>
        落到 {person.year} 年 · {person.place}
      </button>
      <Accordion title="生平">
        <p>{person.life}</p>
      </Accordion>
      {person.offices.length > 0 && (
        <Accordion title="仕历">
          <table className="office">
            <tbody>
              {person.offices.map((row) => (
                <tr key={row.when + row.post}>
                  <td>{row.when}</td>
                  <td>{row.post}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Accordion>
      )}
      {person.stories.length > 0 && (
        <Accordion title="事迹与题解">
          {person.stories.map((item) => (
            <div className="story-bit" key={item.title}>
              <b>{item.title}</b>
              <q>{item.quote}</q>
              <p>{item.gloss}</p>
              <span className="cite">{item.path}</span>
            </div>
          ))}
        </Accordion>
      )}
      <Accordion title="画像与许可">
        {person.portrait ? (
          <figure className="portrait">
            <img src={person.portrait} alt={`${person.name}像`} />
            <figcaption className="portrait-note">后世想象像，非当时写生。{person.credit}</figcaption>
          </figure>
        ) : (
          <p className="no-portrait">无许可画像，不以想象面孔充数。</p>
        )}
      </Accordion>
      {person.links.length > 0 && (
        <Accordion title="相关战役或地点">
          <div className="link-row">
            {person.links.map((link) => (
              <button key={link.label} type="button" onClick={() => onJump(link)}>
                {link.label}
              </button>
            ))}
          </div>
        </Accordion>
      )}
      <Accordion title="史源">
        <p className="cite">{person.sources}</p>
      </Accordion>
    </article>
  );
}

function Inspector({
  selection,
  battle,
  seat,
}: {
  selection: Selection;
  battle: (typeof battles)[number] | undefined;
  seat: (typeof seats.features)[number] | undefined;
}) {
  return (
    <article>
      {selection.kind === "battle" && battle && (
        <>
          <p className="kicker">{battle.kind === "battle" ? "战役" : "事变"} · {battle.dateLabel}</p>
          <h2>{battle.name}</h2>
          <p className="place">
            {battle.place}
            <span>今 {battle.modern}</span>
          </p>
          <dl>
            <div>
              <dt>交战</dt>
              <dd>
                {battle.belligerents[0]} 对 {battle.belligerents[1]}
              </dd>
            </div>
            <div>
              <dt>将领</dt>
              <dd>{battle.commanders}</dd>
            </div>
            <div>
              <dt>结果</dt>
              <dd>{battle.outcome}</dd>
            </div>
          </dl>
          <Accordion title="经过">
            <p>{battle.summary}</p>
            {battle.arrows && battle.arrows.length > 0 && <p className="fine">箭头只标编年能够支持的进军方向。</p>}
          </Accordion>
          {(battle.uncertain || battle.locusNote) && (
            <Accordion title="题解">
              <p className="warn">地望未定或有异说，图上不作精确会战点。{battle.locusNote}</p>
            </Accordion>
          )}
          {battle.image && (
            <Accordion title="配图与许可">
              <figure className="battle-fig">
                <img src={battle.image} alt={`${battle.name}形势图`} />
                <figcaption>
                  {battle.imageKind === "source" ? "来源图" : "示意图，非当时原图"}
                  {battle.imageCredit ? ` · ${battle.imageCredit.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")}` : ""}
                </figcaption>
              </figure>
            </Accordion>
          )}
          <Accordion title="史源">
            <p className="cite">{battle.citation}</p>
          </Accordion>
        </>
      )}
      {selection.kind === "regime" && <RegimeCard title={selection.title} marker={selection.marker} />}
      {selection.kind === "region" && (
        <>
          <p className="kicker">{selection.category}</p>
          <h2>{selection.title}</h2>
          <Accordion title="说明">
            <p>
              {selection.category === "侨州"
                ? "这是侨州：东晋把北方州名寄治在江南，界线用蓝色点线，和南方土著的州分开。仍是示意，不是勘界。"
                : "这是州一级的示意范围，实线是土著州，不是郡界或县界。"}
            </p>
          </Accordion>
        </>
      )}
      {selection.kind === "seat" && seat && (
        <>
          <p className="kicker">
            {seat.properties.level === "jun" ? "郡治" : seat.properties.level === "xian" ? "县治" : "关隘"} · {seat.properties.zhou}
          </p>
          <h2>{seat.properties.name}</h2>
          <p className="place">
            约在今{seat.properties.modern}
            <span>
              {seat.properties.from}–{seat.properties.to}
            </span>
          </p>
          <Accordion title="说明">
            <p>
              {(seat.properties.note || "").includes("侨")
                ? "侨置单位，用空心点表示，不是南方原有的郡或县。"
                : seat.properties.note || "治所点，依据今地对照，误差通常在数十里以内。"}
            </p>
            <p className="cite">本条是晋纪舆图自编的治所点，不是县界，也不是 CHGIS 多边形。</p>
          </Accordion>
        </>
      )}
      {selection.kind === "city" && (
        <>
          <p className="kicker">{selection.capital ? "都城" : "城邑"}</p>
          <h2>{selection.name}</h2>
          <p className="place">今{selection.modern}</p>
          <Accordion title="说明">
            <p>{selection.remark}</p>
            <p className="cite">城邑点引自江山时序整理的历史城址，GPL-3.0。</p>
          </Accordion>
        </>
      )}
    </article>
  );
}

function RegimeCard({ title, marker }: { title: string; marker?: boolean }) {
  const profile = REGIMES[title];
  if (!profile) {
    return (
      <>
        <h2>{title}</h2>
        <p>这一块是邻邦或集合名称，边界只作方位参考。</p>
      </>
    );
  }
  return (
    <>
      <p className="kicker">
        {GROUP_LABEL[profile.group]}
        {marker ? " · 只标都城" : ""}
      </p>
      <h2>
        <i className="swatch" style={{ background: regimeColor(profile.title) }} />
        {profile.title}
      </h2>
      <dl>
        <div>
          <dt>年代</dt>
          <dd>{profile.years}</dd>
        </div>
        <div>
          <dt>都城</dt>
          <dd>{profile.capital}</dd>
        </div>
      </dl>
      <Accordion title="简述">
        <p>{profile.summary}</p>
      </Accordion>
      <Accordion title="许可说明">
        <p className="cite">
          {marker
            ? "江山时序这一时段没有单列它的疆域多边形，所以这里只标都城，不另画边界。"
            : "色块是示意控制区，改自江山时序的政权轮廓，不能当作勘界。"}
        </p>
      </Accordion>
    </>
  );
}

function About({ onClose }: { onClose: () => void }) {
  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="about-title">
      <div className="modal-card">
        <button type="button" className="close" onClick={onClose}>
          关闭
        </button>
        <p className="kicker">说明</p>
        <h2 id="about-title">这不是江山时序官方站点</h2>
        <p>
          晋纪舆图是一部只覆盖两晋与十六国的第三方案。交互想法参考了公开项目
          <a href="https://github.com/DeanChensj/jiangshan-map" target="_blank" rel="noreferrer">
            江山时序 Jiangshan Atlas
          </a>
          ，但没有使用它的站名，也不是 deanchen.me 上的官方地图。
        </p>
        <h3>图上有什么</h3>
        <p>
          公元 265 到 420 年共 28 幅政权与州的示意快照。换图时，上一幅政权界留作朱红虚线。州层里，土著州是墨线，侨州是蓝灰点线。郡、县、关隘是治所点：郡 176、县 740、关隘 28。侨郡侨县用空心点。没有郡界和县界。战役 118 条与所附编年、配图一致。底栏五个纪事会按灭吴、八王、永嘉、淝水、刘裕北伐逐步跳转。
        </p>
        <h3>许可</h3>
        <ul>
          <li>政权轮廓与州界：江山时序，GPL-3.0。上游包括 historical-basemaps，并经手工改绘。示意边界，不是测绘成果。</li>
          <li>
            河流湖泊：公共领域水系，经由江山时序整理。两晋显示王景故道（公元 11–1048 年入渤海的黄河）、未夺淮的淮水和泗水、巨野泽，以及 317 年以前的云梦泽。洪泽湖和 1194 年以后的黄河夺淮故道不在本图年代里。
          </li>
          <li>
            地形晕渲：Natural Earth 1:1000 万阴影晕渲，叠在 1:5000 万分层设色上，公有领域。用来看现代山河大势。不是两晋海岸线，也不是政权勘界。
          </li>
          <li>城邑点：江山时序据史籍整理，GPL-3.0。</li>
          <li>郡界、县界：没有收录。CHGIS 与 Hartwell 的郡州府边界只许学术、非商业使用，并且不得再分发，所以本图不转载。</li>
          <li>治所点：据《晋书·地理志》郡县名与今地对照自编，GPL-3.0。不是 CHGIS。</li>
          <li>战役编年与配图：采用所附《两晋战役编年》118 条及配图。6 幅来源图为 Wikimedia Commons 的 CC BY 或 CC BY-SA，其余为编年所附示意图，图上自标「示意图，非当时原图」。</li>
          <li>
            人物画像：只用所附画像包里已有许可的 JPEG。几乎全部是唐以后绣像、圣贤像或故事画，卡片上写明「后世想象像，非当时写生」。司马懿所用为清《历代君臣图像》公有领域木刻；画像目录另记台北故宫《历代圣贤半身像》中司马懿、王羲之的数字化为 CC BY 4.0，本图没有改用那两幅高清册页。无像者不配图，不另画面孔。生平、仕历据《晋书》《资治通鉴》《宋书》《魏书》概述，不录现代白话译本。事迹从所附《两晋人物故事》选篇里摘标题、短句和题解，路径写在卡片上；选篇没有的人，不另编故事。
          </li>
        </ul>
        <h3>粗在哪里</h3>
        <p>
          县数仍少于太康全志，也没有郡界、县界。谭图和中研院 CCTS 只作核对，没有收进仓库。黄河是王景故道，云梦泽到 317 年为止；没有单独的两晋海岸线。西燕、仇池、翟魏仍然只标都城。参合陂、棘城等地用虚线。年号按晋廷，年内改元从简。
        </p>
      </div>
    </div>
  );
}
