import {
  AttributionControl, LngLatBounds, Map as MapLibre, NavigationControl, setWorkerUrl,
  type ExpressionSpecification, type GeoJSONSource, type StyleSpecification,
} from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import "maplibre-gl/dist/maplibre-gl.css";
import type { Feature, FeatureCollection, LineString } from "geojson";
import { ANGLED_DEPTH, type Settings, type StreetProps } from "./model.ts";

setWorkerUrl(workerUrl);

export type Street = Feature<LineString, StreetProps>;

const STYLE = "https://tiles.openfreemap.org/styles/positron";
const BLANK: StyleSpecification = {
  version: 8,
  sources: {},
  layers: [{ id: "background", type: "background", paint: { "background-color": "#f5f5f2" } }],
};
const CITY: [[number, number], [number, number]] = [[-122.515, 37.708], [-122.357, 37.812]];

function shortExpression(s: Settings): ExpressionSpecification {
  const depth = (side: "L" | "R"): ExpressionSpecification =>
    ["match", ["get", side], 1, s.depth, [2, 3], ANGLED_DEPTH, 0];
  const w: ExpressionSpecification = ["coalesce", ["get", "w"], 0];
  const clear: ExpressionSpecification =
    s.mode === "curb" ? w
    : s.mode === "parked" ? ["-", w, ["+", depth("L"), depth("R")]]
    : ["-", w, ["*", 2, ["max", depth("L"), depth("R")]]];
  // Matches the 0.1 ft rounding in clearWidth().
  return ["<", ["max", 0, clear], s.need - 0.05];
}

const width = (scale: number): ExpressionSpecification =>
  ["interpolate", ["exponential", 1.5], ["zoom"], 11, 1 * scale, 14, 2.5 * scale, 17, 9 * scale];

export async function createMap(container: string, onSelect: (id: string | null) => void) {
  // Fall back to a plain background if the basemap service is unavailable.
  const style = await fetch(STYLE, { signal: AbortSignal.timeout(8000) })
    .then((r) => (r.ok ? (r.json() as Promise<StyleSpecification>) : BLANK))
    .catch(() => BLANK);
  const map = new MapLibre({
    container, style, bounds: CITY, fitBoundsOptions: { padding: 20 },
    attributionControl: false, dragRotate: false, pitchWithRotate: false,
  });
  map.addControl(new NavigationControl({ showCompass: false }), "top-right");
  map.addControl(new AttributionControl({ compact: true, customAttribution: "Street data: DataSF, OpenStreetMap" }));
  await new Promise<void>((resolve) => map.once("load", () => resolve()));

  let streets: Street[] = [];

  function show(data: FeatureCollection<LineString, StreetProps>) {
    streets = data.features;
    map.addSource("streets", { type: "geojson", data });
    map.addSource("selected", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
    const round = { "line-cap": "round", "line-join": "round" } as const;
    map.addLayer({ id: "selected", type: "line", source: "selected", layout: round, paint: { "line-color": "#17181a", "line-width": width(3.2) } });
    map.addLayer({ id: "na", type: "line", source: "streets", filter: ["has", "x"], paint: { "line-color": "#a4a6a9", "line-width": width(0.7), "line-dasharray": [2, 1.5] } });
    map.addLayer({ id: "assessed", type: "line", source: "streets", filter: ["!", ["has", "x"]], layout: round, paint: { "line-color": "#2a78d6", "line-width": width(1) } });

    const box = (x: number, y: number): [[number, number], [number, number]] => [[x - 6, y - 6], [x + 6, y + 6]];
    const at = (x: number, y: number) => map.queryRenderedFeatures(box(x, y), { layers: ["assessed", "na"] })[0];
    map.on("click", (e) => onSelect((at(e.point.x, e.point.y)?.properties.id as string) ?? null));
    map.on("mousemove", (e) => (map.getCanvas().style.cursor = at(e.point.x, e.point.y) ? "pointer" : ""));
  }

  function recolor(s: Settings) {
    map.setPaintProperty("assessed", "line-color", ["case", shortExpression(s), "#eb6834", "#2a78d6"]);
  }

  function select(id: string | null) {
    (map.getSource("selected") as GeoJSONSource).setData({
      type: "FeatureCollection",
      features: streets.filter((f) => f.properties.id === id),
    });
  }

  function fit(features: Street[], maxZoom = 16.5) {
    const bounds = new LngLatBounds();
    for (const f of features) for (const c of f.geometry.coordinates) bounds.extend(c as [number, number]);
    if (!bounds.isEmpty()) map.fitBounds(bounds, { padding: 70, maxZoom });
  }

  return { show, recolor, select, fit, wholeCity: () => map.fitBounds(CITY, { padding: 20 }) };
}
