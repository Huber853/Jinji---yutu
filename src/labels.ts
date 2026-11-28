import type L from "leaflet";

export type LabelCandidate = {
  id: string;
  lat: number;
  lon: number;
  text: string;
  priority: number;
  className: string;
  anchor: "center" | "right";
  force?: boolean;
  /** Occupies space so other labels move aside, but is not drawn here. */
  block?: boolean;
};

function hits(
  a: { x: number; y: number; w: number; h: number },
  b: { x: number; y: number; w: number; h: number },
) {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

/** Greedy screen-space declutter. Lower priority is kept first; forced labels always stay. */
export function placeLabels(map: L.Map, candidates: LabelCandidate[], padding = 5): LabelCandidate[] {
  const size = map.getSize();
  const sorted = [...candidates].sort((a, b) => {
    if (a.force && !b.force) return -1;
    if (!a.force && b.force) return 1;
    return a.priority - b.priority || a.text.length - b.text.length;
  });
  const placed: { x: number; y: number; w: number; h: number }[] = [];
  const kept: LabelCandidate[] = [];
  for (const candidate of sorted) {
    const pt = map.latLngToContainerPoint([candidate.lat, candidate.lon]);
    if (pt.x < -48 || pt.y < -24 || pt.x > size.x + 48 || pt.y > size.y + 24) continue;
    const person = candidate.className.includes("person");
    const font = person ? 14 : candidate.priority <= 0 ? 15 : 12;
    const w = Math.max(16, candidate.text.length * font + (person ? 18 : 4));
    const h = person ? 22 : candidate.priority <= 0 ? 20 : 16;
    const x = candidate.anchor === "right" ? pt.x + 8 : pt.x - w / 2;
    const y = pt.y - h / 2;
    const box = { x: x - padding, y: y - padding, w: w + padding * 2, h: h + padding * 2 };
    const blocked = placed.some((other) => hits(other, box));
    if (blocked && !candidate.force) continue;
    placed.push(box);
    if (!candidate.block) kept.push(candidate);
  }
  return kept;
}
