# -*- coding: utf-8 -*-
"""Copy GPL polity/region snapshots and write the local catalog.

Source export defaults to /tmp/jin-export (produced by jiangshan-map
scripts/export_geojson.js WITHOUT --with-prefectures).

Prefecture polygons are never copied.
"""
from __future__ import annotations

import json
import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(Path(__file__).resolve().parent))
from catalog_data import BATTLES, EXTRAS, SEATS  # noqa: E402

EXPORT = Path(os.environ.get("JIN_EXPORT", "/tmp/jin-export"))
PUBLIC = ROOT / "public" / "data"
SNAP_OUT = PUBLIC / "snapshots"
CATALOG = ROOT / "src" / "catalog"

# India, Persia, Siberia, Japan and similar distant polities are omitted so the
# sheet stays on China and its immediate neighbors.
DROP_POLITIES = {
    "笈多帝国",
    "摩揭陀",
    "大和（日本）",
    "贵霜诸侯",
    "骨利干",
    "狮子国",
    "萨珊波斯",
    "波斯",
    "楚蒂亚王国",
    "阿伊努",
    "北亚林中诸部",
    "塞种诸国",
    "占城",
    "扶南",
    "罗涡",
    "悦般",
}
LON0, LON1 = 73.0, 134.0
LAT0, LAT1 = 18.0, 52.5


def keep_polity(props: dict) -> bool:
    if props.get("title") in DROP_POLITIES:
        return False
    anchor = props.get("anchor") or [0, 0]
    lon, lat = anchor
    return LON0 <= lon <= LON1 and LAT0 <= lat <= LAT1


def main() -> None:
    index_path = EXPORT / "index.json"
    if not index_path.exists():
        raise SystemExit(f"missing {index_path}; export jiangshan geojson first")
    index = json.loads(index_path.read_text())
    phases = []
    for dynasty in index["dynasties"]:
        for phase in dynasty["phases"]:
            if phase["to"] < 265 or phase["from"] > 420:
                continue
            phases.append(phase)
    phases.sort(key=lambda p: (p["from"], p["to"]))

    SNAP_OUT.mkdir(parents=True, exist_ok=True)
    CATALOG.mkdir(parents=True, exist_ok=True)
    written = []
    for phase in phases:
        src = EXPORT / phase["file"]
        data = json.loads(src.read_text())
        features = []
        for i, feature in enumerate(data["features"]):
            props = feature.get("properties") or {}
            layer = props.get("layer")
            if layer == "prefecture":
                raise SystemExit(f"refusing to copy prefecture layer in {src.name}")
            if layer == "polity" and not keep_polity(props):
                continue
            if layer not in ("polity", "region"):
                continue
            props = dict(props)
            props["fid"] = f"{phase['snapshot']}-{layer}-{i}"
            feature = dict(feature)
            feature["properties"] = props
            feature["id"] = props["fid"]
            features.append(feature)
        out = {
            "type": "FeatureCollection",
            "name": data.get("name"),
            "caption": data.get("caption"),
            "from": data.get("from"),
            "to": data.get("to"),
            "license": (
                "GPL-3.0. Polity and region polygons are schematic boundaries from "
                "江山时序 Jiangshan Atlas (https://github.com/DeanChensj/jiangshan-map), "
                "itself based on historical-basemaps and hand drawing. Not surveyed borders. "
                "Prefecture (郡) polygons derived from CHGIS are NOT included."
            ),
            "features": features,
        }
        dest = SNAP_OUT / f"{phase['snapshot']}.geojson"
        dest.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")))
        written.append(
            {
                "id": phase["snapshot"],
                "from": phase["from"],
                "to": phase["to"],
                "file": f"snapshots/{phase['snapshot']}.geojson",
                "caption": data.get("caption") or "",
                "dynasty": dynasty["title"],
            }
        )

    # Contiguity check for every year 265–420.
    for year in range(265, 421):
        hits = [p for p in written if p["from"] <= year <= p["to"]]
        if len(hits) != 1:
            raise SystemExit(f"year {year} matched {len(hits)} phases: {hits}")

    phases_doc = {
        "from": 265,
        "to": 420,
        "note": "One schematic snapshot at a time. Borders are approximate.",
        "phases": written,
    }
    (PUBLIC / "phases.json").write_text(json.dumps(phases_doc, ensure_ascii=False, indent=2))

    def copy_hydro(name: str) -> None:
        src = EXPORT / "modern" / name
        data = json.loads(src.read_text())
        # Keep features that touch the China frame.
        kept = []
        for feature in data["features"]:
            kept.append(feature)
        data["features"] = kept
        data["license"] = (
            "Hydrography packaged by 江山时序 Jiangshan Atlas from public-domain "
            "sources and redistributed here under GPL-3.0. Courses are modern or "
            "schematic, not a reconstructed 4th-century river."
        )
        (PUBLIC / name).write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")))

    copy_hydro("rivers.geojson")
    copy_hydro("lakes.geojson")

    # Settlements: GPL city points, filtered to this era.
    settlements = json.loads((EXPORT / "settlements.geojson").read_text())
    city_features = []
    for feature in settlements["features"]:
        props = feature["properties"]
        if props.get("dynasty") not in ("sanguo", "xijin", "dongjin", "nanbei"):
            continue
        start = props.get("from", 265)
        end = props.get("to", 420)
        if end < 265 or start > 420:
            continue
        appear = props.get("appear", start)
        vanish = props.get("vanish", end + 1)
        city_features.append(
            {
                "type": "Feature",
                "properties": {
                    "name": props.get("ancient"),
                    "modern": props.get("modern"),
                    "from": max(start, 265),
                    "to": min(end, 420),
                    "appear": appear,
                    "vanish": vanish,
                    "capital": bool(props.get("capital")),
                    "remark": props.get("remark") or "",
                    "level": "city",
                },
                "geometry": feature["geometry"],
            }
        )
    cities = {
        "type": "FeatureCollection",
        "license": "GPL-3.0 city points compiled by 江山时序 Jiangshan Atlas from historical texts.",
        "features": city_features,
    }
    (PUBLIC / "cities.geojson").write_text(json.dumps(cities, ensure_ascii=False, separators=(",", ":")))

    (CATALOG / "battles.json").write_text(json.dumps(BATTLES, ensure_ascii=False, indent=2))
    (CATALOG / "extras.json").write_text(json.dumps(EXTRAS, ensure_ascii=False, indent=2))

    seat_features = []
    for i, (name, level, zhou, lon, lat, y0, y1, modern, note) in enumerate(SEATS):
        seat_features.append(
            {
                "type": "Feature",
                "id": f"seat-{i}",
                "properties": {
                    "id": f"seat-{i}",
                    "name": name,
                    "level": level,
                    "zhou": zhou,
                    "from": y0,
                    "to": y1,
                    "modern": modern,
                    "note": note,
                },
                "geometry": {"type": "Point", "coordinates": [round(lon, 4), round(lat, 4)]},
            }
        )
    seats = {
        "type": "FeatureCollection",
        "license": (
            "Original v1 seat points for this atlas. Coordinates are modern "
            "identifications of ancient seats, typically within tens of kilometres. "
            "They are not county polygons and not CHGIS."
        ),
        "features": seat_features,
    }
    (CATALOG / "seats.json").write_text(json.dumps(seats, ensure_ascii=False))
    print(f"phases {len(written)} battles {len(BATTLES)} seats {len(seat_features)} cities {len(city_features)}")


if __name__ == "__main__":
    main()
