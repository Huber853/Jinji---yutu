import type { Diagram } from "../types";

const INK = "#3a2c22";
const PAPER = "#f3e6cf";
const RED = "#8e2f2f";
const GREEN = "#1f5c45";

export function SituationDiagram({ diagram }: { diagram: Diagram }) {
  return (
    <figure className="diagram">
      <svg viewBox="0 0 320 168" role="img" aria-label={diagram.note}>
        <rect x="0" y="0" width="320" height="168" fill={PAPER} />
        <rect x="6" y="6" width="308" height="156" fill="none" stroke={INK} strokeWidth="1" />
        {diagram.kind === "river" && <River a={diagram.a} b={diagram.b} />}
        {diagram.kind === "siege" && <Siege a={diagram.a} b={diagram.b} />}
        {diagram.kind === "naval" && <Naval a={diagram.a} b={diagram.b} />}
        {diagram.kind === "field" && <Field a={diagram.a} b={diagram.b} />}
        {diagram.kind === "ambush" && <Ambush a={diagram.a} b={diagram.b} />}
        {diagram.kind === "campaign" && <Campaign a={diagram.a} b={diagram.b} />}
      </svg>
      <figcaption>
        形势示意图（本版自绘，不是测图）：{diagram.note}
      </figcaption>
    </figure>
  );
}

function Label({ x, y, text, fill = INK }: { x: number | string; y: number | string; text: string; fill?: string }) {
  return (
    <text x={x} y={y} textAnchor="middle" fill={fill} fontSize="13" fontFamily="WenQuanYi Micro Hei, sans-serif">
      {text}
    </text>
  );
}

function River({ a, b }: { a: string; b: string }) {
  return (
    <>
      <path d="M20 78 C80 60 120 100 160 78 C210 54 250 102 300 74" fill="none" stroke="#6d8ea3" strokeWidth="8" />
      <Label x="80" y="48" text={b} fill={RED} />
      <Label x="230" y="128" text={a} fill={GREEN} />
      <path d="M230 112 L170 86" stroke={GREEN} strokeWidth="1.6" markerEnd="url(#arrowG)" />
      <defs>
        <marker id="arrowG" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto">
          <path d="M0 0 L6 3 L0 6 Z" fill={GREEN} />
        </marker>
      </defs>
    </>
  );
}

function Siege({ a, b }: { a: string; b: string }) {
  return (
    <>
      <rect x="124" y="58" width="72" height="52" fill="#efe2c8" stroke={INK} />
      <Label x="160" y="88" text={b} />
      <path d="M40 40 Q160 20 280 40" fill="none" stroke={RED} strokeWidth="1.4" />
      <path d="M40 128 Q160 148 280 128" fill="none" stroke={RED} strokeWidth="1.4" />
      <Label x="160" y="36" text={a} fill={RED} />
    </>
  );
}

function Naval({ a, b }: { a: string; b: string }) {
  return (
    <>
      <path d="M16 100 C90 80 140 120 200 96 C240 84 270 90 304 86" fill="none" stroke="#6d8ea3" strokeWidth="10" />
      <polygon points="48,78 78,70 78,90" fill={GREEN} />
      <polygon points="70,74 100,66 100,86" fill={GREEN} />
      <rect x="214" y="58" width="46" height="36" fill="#efe2c8" stroke={INK} />
      <Label x="78" y="54" text={a} fill={GREEN} />
      <Label x="237" y="48" text={b} />
    </>
  );
}

function Field({ a, b }: { a: string; b: string }) {
  return (
    <>
      <rect x="36" y="64" width="78" height="36" fill={GREEN} opacity="0.85" />
      <rect x="206" y="64" width="78" height="36" fill={RED} opacity="0.85" />
      <Label x="75" y="86" text={a} fill="#f6edd9" />
      <Label x="245" y="86" text={b} fill="#f6edd9" />
      <path d="M118 82 L198 82" stroke={INK} strokeWidth="1.4" />
      <path d="M190 76 L202 82 L190 88" fill="none" stroke={INK} />
    </>
  );
}

function Ambush({ a, b }: { a: string; b: string }) {
  return (
    <>
      <path d="M40 120 L150 84 L250 70" fill="none" stroke={RED} strokeWidth="2" />
      <Label x="250" y="58" text={b} fill={RED} />
      <path d="M120 40 L150 78" stroke={GREEN} strokeWidth="1.6" />
      <path d="M190 130 L160 92" stroke={GREEN} strokeWidth="1.6" />
      <Label x="100" y="36" text={a} fill={GREEN} />
    </>
  );
}

function Campaign({ a, b }: { a: string; b: string }) {
  const pts = [
    [48, 120],
    [110, 96],
    [180, 78],
    [250, 58],
  ];
  const d = pts.map((p, i) => `${i === 0 ? "M" : "L"}${p[0]} ${p[1]}`).join(" ");
  return (
    <>
      <path d={d} fill="none" stroke={GREEN} strokeWidth="1.8" />
      {pts.map((p, i) => (
        <circle key={i} cx={p[0]} cy={p[1]} r="5" fill={i === pts.length - 1 ? RED : GREEN} />
      ))}
      <Label x="48" y="142" text={a} fill={GREEN} />
      <Label x="250" y="44" text={b} fill={RED} />
    </>
  );
}
