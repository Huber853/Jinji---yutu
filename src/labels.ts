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
  /** Pixel shift applied when a forced label must move to stay whole. */
  offsetY?: number;
};

function hits(
  a: { x: number; y: number; w: number; h: number },
  b: { x: number; y: number; w: number; h: number },
) {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

/** Shared with the map icon so the collision box matches the painted label. */
export function labelBox(candidate: { text: string; className: string }) {
  const person = candidate.className.includes("person");
  const prominent = person || /regime|capital|extra/.test(candidate.className);
  const font = prominent ? 15 : 12;
  const w = Math.ceil(Math.max(18, candidate.text.length * font + (person ? 16 : 4)));
  const h = person ? 22 : prominent ? 20 : 16;
  return { w, h };
}

function boxAt(map: L.Map, candidate: LabelCandidate, dy: number, padding: number) {
  const { w, h } = labelBox(candidate);
  const pt = map.latLngToContainerPoint([candidate.lat, candidate.lon]);
  const x = (candidate.anchor === "right" ? pt.x + 8 : pt.x - w / 2) - padding;
  const y = pt.y - h / 2 + dy - padding;
  return { x, y, w: w + padding * 2, h: h + padding * 2, pt };
}

/**
 * Greedy screen-space declutter. Lower priority is kept first
 * (capitals, 州, 郡, 县, then other sites and people).
 * A label is kept whole or not at all — never shortened to a character.
 * A forced label that would cover a higher-priority name is nudged, then dropped if it still collides.
 */
export function placeLabels(map: L.Map, candidates: LabelCandidate[], padding = 5): LabelCandidate[] {
  const size = map.getSize();
  const sorted = [...candidates].sort((a, b) => a.priority - b.priority || a.text.length - b.text.length);
  const placed: { x: number; y: number; w: number; h: number }[] = [];
  const kept: LabelCandidate[] = [];
  const deferred: LabelCandidate[] = [];
  for (const candidate of sorted) {
    const box = boxAt(map, candidate, 0, padding);
    const inside =
      box.x >= 2 && box.y >= 2 && box.x + box.w <= size.x - 2 && box.y + box.h <= size.y - 2;
    if (!inside) continue;
    if (placed.some((other) => hits(other, box))) {
      if (candidate.force) deferred.push(candidate);
      continue;
    }
    placed.push(box);
    if (!candidate.block) kept.push(candidate);
  }
  for (const candidate of deferred) {
    let placedBox: { x: number; y: number; w: number; h: number } | null = null;
    let offsetY = 0;
    for (const dy of [28, -28, 56, -56, 84]) {
      const box = boxAt(map, candidate, dy, padding);
      const inside =
        box.x >= 2 && box.y >= 2 && box.x + box.w <= size.x - 2 && box.y + box.h <= size.y - 2;
      if (inside && !placed.some((other) => hits(other, box))) {
        placedBox = box;
        offsetY = dy;
        break;
      }
    }
    if (!placedBox) continue;
    placed.push(placedBox);
    kept.push({ ...candidate, offsetY });
  }
  return kept;
}
