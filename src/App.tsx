import { useEffect, useMemo, useRef, useState } from "react";
import { battles, extras, seats } from "./catalog";
import { AtlasMap, type Camera } from "./components/MapView";
import { eraLabel } from "./era";
import { PEOPLE, personActive, type MapLink, type Person } from "./people";
import { GROUP_LABEL, REGIMES, isCore, regimeColor, type RegimeGroup } from "./regimes";
import type { FeatureCollection } from "geojson";
import type { LayerKey, Phase, PolyProps, Selection, WindowMode } from "./types";

const LAYER_ITEMS: { key: LayerKey; label: string; hint: string }[] = [
  { key: "polity", label: "政权", hint: "示意疆域" },
  { key: "region", label: "州", hint: "含侨州，示意界" },
  { key: "jun", label: "郡", hint: "治所，放大后见" },
  { key: "xian", label: "县", hint: "治所，无县界" },
  { key: "pass", label: "关隘", hint: "津要" },
  { key: "city", label: "城邑", hint: "都城与重镇" },
  { key: "battle", label: "战役", hint: "118 条编年" },
  { key: "people", label: "人物", hint: "本年在世" },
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

const MILESTONES = [
  { year: 280, label: "灭吴" },
  { year: 291, label: "八王" },
  { year: 311, label: "永嘉" },
  { year: 317, label: "东晋" },
  { year: 352, label: "廉台" },
  { year: 370, label: "灭燕" },
  { year: 376, label: "前秦" },
  { year: 383, label: "淝水" },
  { year: 395, label: "参合陂" },
  { year: 410, label: "广固" },
  { year: 417, label: "入长安" },
  { year: 420, label: "刘宋" },
];

function windowSpan(mode: WindowMode) {
  if (mode === "year") return 0;
  if (mode === "pm2") return 2;
  if (mode === "pm5") return 5;
  return 999;
}

export function App() {
  const [phases, setPhases] = useState<Phase[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [year, setYear] = useState(383);
  const [playing, setPlaying] = useState(false);
  const [layers, setLayers] = useState<Record<LayerKey, boolean>>({
    polity: true,
    region: true,
    jun: true,
    xian: true,
    pass: true,
    city: false,
    battle: true,
    people: true,
  });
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
  const [drawer, setDrawer] = useState<"legend" | "list" | "people" | null>(null);
  const [personRegime, setPersonRegime] = useState("全部");
  const [nonce, setNonce] = useState(1);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const y = Number(params.get("year"));
    if (y >= 265 && y <= 420) setYear(y);
    const battleId = params.get("battle");
    if (battleId && battles.some((b) => b.id === battleId)) {
      setSelection({ kind: "battle", id: battleId });
      setDrawer("list");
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
    const timer = window.setInterval(() => {
      setYear((current) => (current >= 420 ? 420 : current + 1));
    }, 520);
    return () => window.clearInterval(timer);
  }, [playing]);

  useEffect(() => {
    if (year >= 420) setPlaying(false);
  }, [year]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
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

  function fly(lat: number, lon: number) {
    setNonce((n) => n + 1);
    setCamera({ type: "fly", lat, lon, nonce: nonce + 1 });
  }

  function openRegime(title: string, marker = false) {
    setSelection({ kind: "regime", title, marker });
    setDrawer("legend");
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
    setDrawer("list");
    fly(battle.lat, battle.lon);
  }

  function openPerson(id: string) {
    const person = PEOPLE.find((item) => item.id === id);
    if (!person) return;
    setYear(person.year);
    setSelection({ kind: "person", id });
    setDrawer("people");
    fly(person.lat, person.lon);
  }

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
            setSelection({ kind: "seat", id: feature.properties.id });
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

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <h1>晋纪舆图</h1>
          <p className="year-chip">
            <strong>公元{year}年</strong>
            <span>{eraLabel(year)}</span>
          </p>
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
        <div className="layer-row" role="group" aria-label="图层">
          {LAYER_ITEMS.map((item) => (
            <button
              key={item.key}
              className={layers[item.key] ? "on" : ""}
              aria-pressed={layers[item.key]}
              title={item.hint}
              onClick={() => setLayers((current) => ({ ...current, [item.key]: !current[item.key] }))}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div className="top-actions">
          <button className="textish" onClick={() => setDrawer(drawer === "legend" ? null : "legend")}>
            图例
          </button>
          <button className="textish" onClick={() => setDrawer(drawer === "list" ? null : "list")}>
            战役
          </button>
          <button className="textish" onClick={() => setDrawer(drawer === "people" ? null : "people")}>
            人物
          </button>
          <button className="textish" onClick={() => setCamera({ type: "home", nonce: nonce + 1 })}>
            全图
          </button>
          <button className="textish" onClick={() => setAbout(true)}>
            出处
          </button>
        </div>
      </header>

      <div className="workspace">
        <aside className={`panel legend-panel ${drawer === "legend" ? "show" : ""}`}>
          <div className="panel-head">
            <h2>这一年的政权</h2>
            <span>{polityTitles.length}</span>
          </div>
          <Legend titles={polityTitles} hover={hoverTitle} onHover={setHoverTitle} onOpen={openRegime} />
          <p className="fine">
            州界是示意线。郡、县只标治所。西燕、仇池、翟魏没有单独的疆域多边形，只标都城。
            {zoom < 6 ? " 再放大，郡名和县治才会铺开。" : ""}
          </p>
        </aside>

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
            onHover={setHoverTitle}
            onZoom={setZoom}
            ghost={ghost}
            onSelect={(next) => {
              setSelection(next);
              if (next.kind === "battle") openBattle(next.id);
              else if (next.kind === "person") openPerson(next.id);
              else if (next.kind === "regime") openRegime(next.title, next.marker);
              else if (next.kind === "seat") {
                const feature = seats.features.find((item) => item.properties.id === next.id);
                if (feature) {
                  const [lon, lat] = feature.geometry.coordinates;
                  fly(lat, lon);
                }
                setDrawer("list");
              } else setDrawer("list");
            }}
          />
          <div className="legend-dock">
            {polityTitles.filter((title) => isCore(title)).map((title) => (
              <button key={title} onClick={() => openRegime(title)}>
                <i style={{ background: regimeColor(title) }} />
                {title}
              </button>
            ))}
          </div>
          {loadError && <p className="map-error">{loadError}</p>}
        </div>

        <aside className={`panel list-panel ${drawer === "list" ? "show" : ""}`}>
          {selection && (
            <Inspector
              selection={selection}
              battle={selectedBattle}
              seat={selectedSeat}
              onClose={() => setSelection(null)}
            />
          )}
          <div className="panel-head">
            <h2>战役</h2>
            <span>
              {visibleBattles.length}/{battles.length}
            </span>
          </div>
          <div className="window-row">
            {WINDOWS.map((item) => (
              <button key={item.id} className={windowMode === item.id ? "on" : ""} onClick={() => setWindowMode(item.id)}>
                {item.label}
              </button>
            ))}
          </div>
          <ul className="battle-list">
            {visibleBattles.length === 0 && <li className="empty">这几年没有编入的战役。可以改成「全部上图」。</li>}
            {visibleBattles.map((battle) => (
              <li key={battle.id}>
                <button className={selection?.kind === "battle" && selection.id === battle.id ? "current" : ""} onClick={() => openBattle(battle.id)}>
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
        </aside>
        <PeoplePanel
          year={year}
          open={drawer === "people"}
          regime={personRegime}
          onRegime={setPersonRegime}
          selectedId={selection?.kind === "person" ? selection.id : null}
          onOpen={openPerson}
          onJump={(link) => {
            setYear(link.year);
            fly(link.lat, link.lon);
          }}
        />
      </div>

      <footer className="timeline">
        <div className="stories" role="group" aria-label="纪事">
          {STORIES.map((item) => (
            <button
              key={item.id}
              className={story === item.id ? "on" : ""}
              onClick={() => {
                setPlaying(false);
                setStory(item.id);
                setStoryStep(0);
                setDrawer("list");
              }}
            >
              {item.title}
            </button>
          ))}
        </div>
        <div className="transport">
          <button onClick={() => setYear((current) => Math.max(265, current - 1))} aria-label="上一年">
            ‹
          </button>
          <button className={playing ? "on" : ""} onClick={() => setPlaying((value) => !value)}>
            {playing ? "暂停" : "播放"}
          </button>
          <button onClick={() => setYear((current) => Math.min(420, current + 1))} aria-label="下一年">
            ›
          </button>
        </div>
        <div className="slider-block">
          <input
            type="range"
            min={265}
            max={420}
            value={year}
            aria-label="年份"
            onChange={(event) => setYear(Number(event.target.value))}
          />
          <div className="milestones">
            {MILESTONES.map((item) => (
              <button key={item.year} style={{ left: `${((item.year - 265) / (420 - 265)) * 100}%` }} onClick={() => setYear(item.year)}>
                {item.label}
              </button>
            ))}
          </div>
        </div>
        <p className="phase-line">{phase.caption}</p>
        <p className="credit">
          第三方案，不是江山时序官方站点。疆域和州界来自
          <a href="https://github.com/DeanChensj/jiangshan-map" target="_blank" rel="noreferrer">
            江山时序 Jiangshan Atlas
          </a>
          （GPL-3.0），示意而非测绘。郡、县只标治所。没有县界。
        </p>
      </footer>
      {about && <About onClose={() => setAbout(false)} />}
    </div>
  );
}

function PeoplePanel({
  year,
  open,
  regime,
  onRegime,
  selectedId,
  onOpen,
  onJump,
}: {
  year: number;
  open: boolean;
  regime: string;
  onRegime: (value: string) => void;
  selectedId: string | null;
  onOpen: (id: string) => void;
  onJump: (link: MapLink) => void;
}) {
  const active = PEOPLE.filter((person) => personActive(person, year));
  const regimes = ["全部", ...Array.from(new Set(active.map((person) => person.regime)))];
  const shown = active.filter((person) => regime === "全部" || person.regime === regime);
  const selected = PEOPLE.find((person) => person.id === selectedId) ?? null;
  return (
    <aside className={`panel list-panel people-panel ${open ? "show" : ""} ${selected ? "with-card" : ""}`}>
      <div className="panel-head">
        <h2>人物</h2>
        <span>
          {shown.length}/{PEOPLE.length}
        </span>
      </div>
      <div className="window-row">
        {regimes.map((item) => (
          <button key={item} className={regime === item ? "on" : ""} onClick={() => onRegime(item)}>
            {item}
          </button>
        ))}
      </div>
      {selected && <PersonCard person={selected} onJump={onJump} />}
      <ul className="battle-list people-index">
        {shown.length === 0 && <li className="empty">这一年没有收录中的在世人物。可改年份，或看 265 年的禅代诸人。</li>}
        {shown.map((person) => (
          <li key={person.id}>
            <button className={person.id === selectedId ? "current" : ""} onClick={() => onOpen(person.id)}>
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
    </aside>
  );
}

function PersonCard({ person, onJump }: { person: Person; onJump: (link: MapLink) => void }) {
  const names = [person.courtesy ? `字${person.courtesy}` : "", person.childhood ? `小字${person.childhood}` : ""]
    .filter(Boolean)
    .join("，");
  return (
    <article className="person-card">
      <header className="card-sticky">
        {person.portrait ? (
          <img src={person.portrait} alt="" />
        ) : (
          <div className="no-portrait mini">无像</div>
        )}
        <div>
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
        </div>
      </header>
      {person.portrait && <p className="portrait-note">后世想象像，非当时写生。{person.credit}</p>}
      {!person.portrait && <p className="no-portrait">无许可画像，不以想象面孔充数。</p>}
      <h3>生平</h3>
      <p>{person.life}</p>
      {person.offices.length > 0 && (
        <>
          <h3>仕历</h3>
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
        </>
      )}
      {person.stories.length > 0 && (
        <>
          <h3>事迹</h3>
          {person.stories.map((item) => (
            <div className="story-bit" key={item.title}>
              <b>{item.title}</b>
              <q>{item.quote}</q>
              <p>{item.gloss}</p>
              <span className="cite">{item.path}</span>
            </div>
          ))}
        </>
      )}
      {person.links.length > 0 && (
        <>
          <h3>相关战役或地点</h3>
          <div className="link-row">
            {person.links.map((link) => (
              <button key={link.label} type="button" onClick={() => onJump(link)}>
                {link.label}
              </button>
            ))}
          </div>
        </>
      )}
      <h3>出处</h3>
      <p className="cite">{person.sources}</p>
    </article>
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
  const groups: RegimeGroup[] = ["jin", "sixteen", "related", "neighbor"];
  return (
    <div className="legend-scroll">
      {groups.map((group) => {
        const items = titles.filter((title) => (REGIMES[title]?.group ?? "neighbor") === group);
        if (!items.length) return null;
        return (
          <section key={group}>
            <h3>{GROUP_LABEL[group]}</h3>
            <ul>
              {items.map((title) => (
                <li key={title}>
                  <button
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
    </div>
  );
}

function Inspector({
  selection,
  battle,
  seat,
  onClose,
}: {
  selection: Selection;
  battle: (typeof battles)[number] | undefined;
  seat: (typeof seats.features)[number] | undefined;
  onClose: () => void;
}) {
  return (
    <article className="inspector">
      <button className="close" onClick={onClose} aria-label="关闭">
        关闭
      </button>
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
          <p>{battle.summary}</p>
          {battle.uncertain && <p className="warn">地望未定或有异说，图上不作精确会战点。{battle.locusNote}</p>}
          {battle.arrows && battle.arrows.length > 0 && <p className="fine">箭头只标编年能够支持的进军方向。</p>}
          {battle.image && (
            <figure className="battle-fig">
              <img src={battle.image} alt={`${battle.name}形势图`} />
              <figcaption>
                {battle.imageKind === "source" ? "来源图" : "示意图，非当时原图"}
                {battle.imageCredit
                  ? ` · ${battle.imageCredit.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")}`
                  : ""}
              </figcaption>
            </figure>
          )}
          <p className="cite">{battle.citation}</p>
        </>
      )}
      {selection.kind === "regime" && (
        <RegimeCard title={selection.title} marker={selection.marker} />
      )}
      {selection.kind === "region" && (
        <>
          <p className="kicker">{selection.category}</p>
          <h2>{selection.title}</h2>
          <p>
            {selection.category === "侨州"
              ? "这是侨州：东晋把北方州名寄治在江南，界线用蓝色点线，和南方土著的州分开。仍是示意，不是勘界。"
              : "这是州一级的示意范围，实线是土著州，不是郡界或县界。"}
          </p>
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
          <p>
            {(seat.properties.note || "").includes("侨")
              ? "侨置单位，用空心点表示，不是南方原有的郡或县。"
              : seat.properties.note || "治所点，依据今地对照，误差通常在数十里以内。"}
          </p>
          <p className="cite">本条是晋纪舆图自编的治所点，不是县界，也不是 CHGIS 多边形。</p>
        </>
      )}
      {selection.kind === "city" && (
        <>
          <p className="kicker">{selection.capital ? "都城" : "城邑"}</p>
          <h2>{selection.name}</h2>
          <p className="place">
            今{selection.modern}
          </p>
          <p>{selection.remark}</p>
          <p className="cite">城邑点引自江山时序整理的历史城址，GPL-3.0。</p>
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
        <i className="swatch" style={{ background: profile.color }} />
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
      <p>{profile.summary}</p>
      <p className="cite">
        {marker
          ? "江山时序这一时段没有单列它的疆域多边形，所以这里只标都城，不另画边界。"
          : "色块是示意控制区，改自江山时序的政权轮廓，不能当作勘界。"}
      </p>
    </>
  );
}

function About({ onClose }: { onClose: () => void }) {
  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="about-title">
      <div className="modal-card">
        <button className="close" onClick={onClose}>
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
