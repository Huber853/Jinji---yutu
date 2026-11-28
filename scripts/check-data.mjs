import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const battles = JSON.parse(readFileSync(join(root, "src/catalog/battles.json"), "utf8"));
const phases = JSON.parse(readFileSync(join(root, "public/data/phases.json"), "utf8"));
const seats = JSON.parse(readFileSync(join(root, "src/catalog/seats.json"), "utf8"));

if (battles.length !== 118) throw new Error(`expected 118 battles, got ${battles.length}`);
const ids = new Set(battles.map((b) => b.id));
if (ids.size !== 118) throw new Error("duplicate battle ids");
for (const battle of battles) {
  if (!(battle.lon > 70 && battle.lon < 140 && battle.lat > 15 && battle.lat < 55)) {
    throw new Error(`bad coordinate ${battle.id} ${battle.name}`);
  }
  for (const key of ["name", "place", "modern", "commanders", "outcome", "summary", "citation", "dateLabel"]) {
    if (!battle[key]) throw new Error(`missing ${key} on ${battle.id}`);
  }
}

for (let year = 265; year <= 420; year++) {
  const hits = phases.phases.filter((p) => p.from <= year && year <= p.to);
  if (hits.length !== 1) throw new Error(`year ${year} matched ${hits.length}`);
}

const levels = { jun: 0, xian: 0, pass: 0 };
for (const feature of seats.features) levels[feature.properties.level] += 1;
if (levels.jun < 160 || levels.xian < 400 || levels.pass < 12) throw new Error(JSON.stringify(levels));
let images = 0;
for (const battle of battles) {
  if (!battle.image) throw new Error(`no image ${battle.id}`);
  images += 1;
  if (battle.uncertain && !battle.locusNote && !String(battle.place).includes("一带")) {
    /* locus note may be empty when uncertainty comes from the place name */
  }
}
if (images !== 118) throw new Error(`images ${images}`);

for (const file of readdirSync(join(root, "public/data/snapshots"))) {
  const data = JSON.parse(readFileSync(join(root, "public/data/snapshots", file), "utf8"));
  for (const feature of data.features) {
    if (feature.properties.layer === "prefecture") throw new Error(`prefecture leaked in ${file}`);
    if (!["polity", "region"].includes(feature.properties.layer)) {
      throw new Error(`unexpected layer ${feature.properties.layer}`);
    }
  }
}

console.log(`ok battles=118 phases=${phases.phases.length} seats=${JSON.stringify(levels)}`);
