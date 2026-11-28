export type DiagramKind = "siege" | "naval" | "field" | "river" | "ambush" | "campaign";

export type Diagram = {
  kind: DiagramKind;
  a: string;
  b: string;
  note: string;
};

export type MapPin = {
  name: string;
  lon: number;
  lat: number;
  side: number;
  uncertain?: boolean;
};

export type MapArrow = {
  from: [number, number];
  to: [number, number];
  side: number;
};

export type Battle = {
  id: string;
  year: number;
  dateLabel: string;
  name: string;
  place: string;
  modern: string;
  lon: number;
  lat: number;
  uncertain?: boolean;
  locusNote?: string;
  belligerents: [string, string];
  commanders: string;
  outcome: string;
  summary: string;
  citation: string;
  note?: string;
  kind: "battle" | "event";
  image?: string;
  imageKind?: "source" | "schematic";
  imageCredit?: string;
  pins?: MapPin[];
  arrows?: MapArrow[];
  diagram?: Diagram;
};

export type Phase = {
  id: string;
  from: number;
  to: number;
  file: string;
  caption: string;
  dynasty: string;
};

export type PolyProps = {
  fid: string;
  layer: "polity" | "region";
  title: string;
  title_en?: string;
  category?: string;
  anchor?: [number, number];
};

export type SeatProps = {
  id: string;
  name: string;
  level: "jun" | "xian" | "pass";
  zhou: string;
  from: number;
  to: number;
  modern: string;
  note: string;
};

export type CityProps = {
  name: string;
  modern: string;
  from: number;
  to: number;
  appear?: number;
  vanish?: number;
  capital?: boolean;
  remark: string;
  level: "city";
};

export type ExtraRegime = {
  id: string;
  title: string;
  from: number;
  to: number;
  lon: number;
  lat: number;
  capital: string;
  note: string;
};

export type Selection =
  | { kind: "battle"; id: string }
  | { kind: "regime"; title: string; marker?: boolean }
  | { kind: "region"; title: string; category: string }
  | { kind: "seat"; id: string }
  | { kind: "city"; name: string; modern: string; remark: string; capital: boolean }
  | { kind: "person"; id: string };

export type LayerKey = "polity" | "region" | "jun" | "xian" | "pass" | "city" | "battle" | "people";

export type WindowMode = "year" | "pm2" | "pm5" | "all";
