"""Download raw inputs into data/raw/. Standard library only. No account needed.

    python pipeline/download.py [--force]
"""
import json, sys, time, urllib.parse, urllib.request
from datetime import datetime, timezone
from pathlib import Path

RAW = Path(__file__).resolve().parent.parent / "data" / "raw"
UA = {"User-Agent": "sf-street-width-map"}
PAGE = 50000

SOCRATA = {
    "streets": ("3psu-pn9h", {"$where": "active=true AND classcode=5"}),
    "curbs": ("emxt-b6yg", {}),
    "row": ("h8n7-e4ns", {}),
    "sidewalk": ("4g86-grxu", {}),
    "curbzones": ("atn5-adnf", {"$select": "objectid,street_cnn,cz_primary_curb_policy,length_ft,shape"}),
}
OVERPASS = "https://overpass-api.de/api/interpreter"
OSM_QUERY = ('[out:json][timeout:90];way["highway"]'
             '[~"^parking:"~"diagonal|perpendicular"](37.70,-122.53,37.84,-122.35);out tags geom;')


def fetch(url, data=None, tries=5):
    for n in range(tries):
        try:
            req = urllib.request.Request(url, data=data, headers=UA)
            with urllib.request.urlopen(req, timeout=300) as r:
                return json.load(r)
        except Exception as e:
            if n == tries - 1:
                raise
            print(f"  retry after error: {e}")
            time.sleep(10 * 2 ** n)


def socrata(dataset, params):
    rows = []
    while True:
        q = {**params, "$limit": PAGE, "$offset": len(rows), "$order": ":id"}
        page = fetch(f"https://data.sf.gov/resource/{dataset}.json?{urllib.parse.urlencode(q)}")
        rows += page
        print(f"  {dataset}: {len(rows)} rows")
        if len(page) < PAGE:
            return rows


def main():
    RAW.mkdir(parents=True, exist_ok=True)
    manifest_path = RAW / "manifest.json"
    manifest = json.loads(manifest_path.read_text()) if manifest_path.exists() else {}
    force = "--force" in sys.argv
    for name in [*SOCRATA, "osm_parking"]:
        out = RAW / f"{name}.json"
        if out.exists() and not force:
            print(f"{name}: already downloaded")
            continue
        print(f"{name}: downloading")
        if name == "osm_parking":
            rows = fetch(OVERPASS, urllib.parse.urlencode({"data": OSM_QUERY}).encode())["elements"]
        else:
            rows = socrata(*SOCRATA[name])
        if not rows:
            raise SystemExit(f"{name}: no rows returned, not saving")
        tmp = out.with_suffix(".tmp")
        tmp.write_text(json.dumps(rows))
        tmp.replace(out)
        manifest[name] = {"rows": len(rows), "downloaded": datetime.now(timezone.utc).date().isoformat()}
        manifest_path.write_text(json.dumps(manifest, indent=2))


if __name__ == "__main__":
    main()
