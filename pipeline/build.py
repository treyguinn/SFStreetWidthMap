"""Turn data/raw/ into public/data/streets.geojson and streets.csv.

    python pipeline/build.py
"""
import csv, json, re
from collections import Counter, defaultdict
from pathlib import Path

import numpy as np
import shapely
from pyproj import Transformer
from shapely.geometry import LineString, shape
from shapely.strtree import STRtree

ROOT = Path(__file__).resolve().parent.parent
RAW, OUT = ROOT / "data" / "raw", ROOT / "public" / "data"

# California State Plane zone 3, US survey feet
TO_FT = Transformer.from_crs(4326, 2227, always_xy=True)
TO_LL = Transformer.from_crs(2227, 4326, always_xy=True)

SAMPLES = np.linspace(0.2, 0.8, 13)  # stay away from intersections
MIN_SAMPLES = 5
MEDIAN_HITS = 4          # samples touching an island/median before we set a block aside
MIN_WIDTH, MAX_WIDTH = 8, 100
MIN_PARKING_FT = 18      # one car length of parking curb makes a side "parked"
PARKING = {"General Parking", "Residential Permit Parking", "General/Passenger Loading",
           "Accessible Parking", "Commercial Loading"}
NONE, PARALLEL, DIAGONAL, PERPENDICULAR, UNKNOWN = 0, 1, 2, 3, 4


def load(name):
    return json.loads((RAW / f"{name}.json").read_text())


def reproject(g, tf):
    return shapely.transform(g, lambda c: np.column_stack(tf.transform(c[:, 0], c[:, 1])))


def to_ft(geojson):
    return reproject(shape(geojson), TO_FT)


def parts(g):
    return list(g.geoms) if hasattr(g, "geoms") else [g]


class Lines:
    def __init__(self, geoms):
        self.geoms = geoms
        self.tree = STRtree(geoms)

    def ray(self, p, d, reach=100):
        """Distance from p along unit vector d to the first line crossed, or None."""
        r = LineString([p + d * 0.5, p + d * reach])
        best = None
        for i in self.tree.query(r, predicate="intersects"):
            for hit in parts(r.intersection(self.geoms[i])):
                dist = float(np.linalg.norm(np.array(hit.coords[0]) - p))
                if best is None or dist < best:
                    best = dist
        return best


def frame(line, s):
    """Point at distance s along line, and the unit tangent there."""
    p = np.array(line.interpolate(s).coords[0])
    a = np.array(line.interpolate(max(s - 3, 0)).coords[0])
    b = np.array(line.interpolate(min(s + 3, line.length)).coords[0])
    t = b - a
    return p, t / np.linalg.norm(t)


def side_of(line, point):
    """+1 if point is left of the line's direction of travel, -1 if right."""
    p, t = frame(line, line.project(point))
    v = np.array(point.coords[0]) - p
    return 1 if t[0] * v[1] - t[1] * v[0] > 0 else -1


def measure(line, curbs, islands, row):
    curb, rows, medians = [], [], 0
    for f in SAMPLES:
        p, t = frame(line, f * line.length)
        n = np.array([-t[1], t[0]])
        for lines, acc in ((curbs, curb), (row, rows)):
            a, b = lines.ray(p, n), lines.ray(p, -n)
            if a is not None and b is not None:
                acc.append(a + b)
        if islands.ray(p, n, 30) is not None or islands.ray(p, -n, 30) is not None:
            medians += 1
    return curb, rows, medians


def choose_width(curb, rows, sidewalk):
    """Return (width_ft, source, confidence) or None. confidence 1 = two methods agree."""
    cw = float(np.median(curb)) if len(curb) >= MIN_SAMPLES else None
    sw = None
    if sidewalk and len(rows) >= MIN_SAMPLES:
        derived = float(np.median(rows)) - 2 * sidewalk
        if derived > 0:
            sw = derived
    if cw is not None:
        return cw, "curb", int(sw is not None and abs(cw - sw) <= 2)
    if sw is not None:
        return sw, "row-sidewalk", 0
    return None


def sidewalk_widths():
    """cnn -> sidewalk width, only where one positive value covers both sides."""
    by = defaultdict(list)
    for r in load("sidewalk"):
        by[r["cnn"]].append(r)
    out = {}
    for cnn, rs in by.items():
        if len(rs) == 1 and rs[0].get("side") == "Both" and float(rs[0].get("sidewalk_f") or 0) > 0:
            out[cnn] = float(rs[0]["sidewalk_f"])
    return out


def curb_parking(lines):
    """cnn -> {side (+1|-1): parking feet}. A side with no curb records at all has no entry."""
    out = {}
    for r in load("curbzones"):
        cnn = str(r.get("street_cnn", "")).split(".")[0]
        line = lines.get(cnn)
        if line is None or "shape" not in r:
            continue
        zone = to_ft(r["shape"])
        mid = max(parts(zone), key=lambda g: g.length).interpolate(0.5, normalized=True)
        if line.distance(mid) > 100:
            continue
        sides, side = out.setdefault(cnn, {}), side_of(line, mid)
        feet = float(r.get("length_ft") or 0) if r.get("cz_primary_curb_policy") in PARKING else 0.0
        sides[side] = sides.get(side, 0.0) + feet
    return out


def osm_orientations(tags):
    """{'left'|'right': DIAGONAL|PERPENDICULAR} from either OSM parking tag scheme."""
    out = {}
    for key, value in tags.items():
        m = re.fullmatch(r"parking:(?:lane:)?(left|right|both)(?::orientation)?", key)
        kind = {"diagonal": DIAGONAL, "perpendicular": PERPENDICULAR}.get(value)
        if m and kind:
            for s in (["left", "right"] if m[1] == "both" else [m[1]]):
                out[s] = kind
    return out


def norm_name(name):
    words = re.sub(r"[^A-Z0-9 ]", "", (name or "").upper()).split()
    if len(words) > 1:
        words = words[:-1]  # drop street type
    return " ".join(w.lstrip("0") for w in words)


def angled_parking(blocks):
    """cnn -> {+1|-1: DIAGONAL|PERPENDICULAR}, matched from OSM by name and proximity."""
    ways = []
    for e in load("osm_parking"):
        sides = osm_orientations(e.get("tags", {}))
        if sides and len(e.get("geometry", [])) > 1:
            g = LineString([TO_FT.transform(p["lon"], p["lat"]) for p in e["geometry"]])
            ways.append((norm_name(e["tags"].get("name")), g, sides))
    tree = STRtree([w[1] for w in ways])
    out = {}
    for cnn, (name, line) in blocks.items():
        pts = [line.interpolate(f, normalized=True) for f in SAMPLES]
        for i in tree.query(line.buffer(45)):
            wname, way, sides = ways[i]
            if wname != norm_name(name):
                continue
            if sum(way.distance(p) <= 45 for p in pts) < len(pts) * 0.6:
                continue
            mid = line.length / 2
            p, t = frame(line, mid)
            _, wt = frame(way, way.project(line.interpolate(mid)))
            same = 1 if float(t @ wt) >= 0 else -1
            for s, kind in sides.items():
                side = (1 if s == "left" else -1) * same
                out.setdefault(cnn, {})[side] = max(kind, out.get(cnn, {}).get(side, 0))
    return out


def main():
    curb_rows = [r for r in load("curbs") if "the_geom" in r]
    curbs = Lines([p for r in curb_rows if r.get("layer") != "ISLANDS" for p in parts(to_ft(r["the_geom"]))])
    islands = Lines([p for r in curb_rows if r.get("layer") == "ISLANDS" for p in parts(to_ft(r["the_geom"]))])
    row = Lines([p for r in load("row") for p in parts(to_ft(r["the_geom"]).boundary)])

    streets = [r for r in load("streets") if "line" in r]
    lines = {r["cnn"]: to_ft(r["line"]) for r in streets}
    sidewalks = sidewalk_widths()
    parking = curb_parking(lines)
    angled = angled_parking({r["cnn"]: (r.get("streetname"), lines[r["cnn"]]) for r in streets})

    features, stats = [], Counter()
    for r in streets:
        cnn, line = r["cnn"], lines[r["cnn"]]
        curb, rows, medians = measure(line, curbs, islands, row)
        chosen = choose_width(curb, rows, sidewalks.get(cnn))
        props = {"id": cnn, "n": r.get("streetname", ""), "f": r.get("f_st", ""), "t": r.get("t_st", ""),
                 "h": r.get("analysis_neighborhood", ""), "len": round(line.length)}
        reason = None
        if chosen is None:
            reason = "nowidth"
        elif medians >= MEDIAN_HITS:
            reason = "median"
        elif not MIN_WIDTH <= chosen[0] <= MAX_WIDTH:
            reason = "irregular"
        elif cnn not in parking:
            reason = "noparking"
        if chosen:
            width, source, conf = chosen
            if source == "curb" and np.percentile(curb, 85) - np.percentile(curb, 15) > 8:
                conf = 0
            props.update(w=round(width, 1), src=source, q=conf)
        if reason:
            props["x"] = reason
        else:
            for key, side in (("L", 1), ("R", -1)):
                feet = parking[cnn].get(side)
                if feet is None:
                    kind = UNKNOWN
                elif feet < MIN_PARKING_FT:
                    kind = NONE
                else:
                    kind = angled.get(cnn, {}).get(side, PARALLEL)
                props[key] = kind
        stats[reason or "assessed"] += 1
        geom = reproject(line.simplify(3), TO_LL)
        features.append({"type": "Feature", "properties": props,
                         "geometry": {"type": "LineString",
                                      "coordinates": [[round(x, 6), round(y, 6)] for x, y in geom.coords]}})

    OUT.mkdir(parents=True, exist_ok=True)
    manifest = json.loads((RAW / "manifest.json").read_text())
    (OUT / "streets.geojson").write_text(json.dumps(
        {"type": "FeatureCollection", "downloaded": max(v["downloaded"] for v in manifest.values()),
         "features": features}, separators=(",", ":")))
    cols = ["id", "n", "f", "t", "h", "len", "w", "src", "q", "L", "R", "x"]
    header = ["cnn", "street", "from", "to", "neighborhood", "length_ft", "curb_to_curb_ft", "width_source",
              "methods_agree", "parking_left", "parking_right", "not_assessed_reason"]
    with open(OUT / "streets.csv", "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(header)
        for ft in features:
            w.writerow([ft["properties"].get(c, "") for c in cols])
    print(dict(stats))
    print("blocks with angled/perpendicular parking matched:", len(angled))


if __name__ == "__main__":
    main()
