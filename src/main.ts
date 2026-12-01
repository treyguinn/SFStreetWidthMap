import "./style.css";
import type { FeatureCollection, LineString } from "geojson";
import { drawChart, MODE_LABELS } from "./chart.ts";
import { detailHtml } from "./detail.ts";
import { createMap, type Street } from "./map.ts";
import { methodHtml } from "./method.ts";
import { summarize, type Mode, type Settings, type StreetProps } from "./model.ts";
import { titleCase } from "./text.ts";

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const MODES: Mode[] = ["centered", "parked", "curb"];
const PRESETS = [20, 25, 26, 30];
const DEFAULTS: Settings = { need: 30, mode: "centered", depth: 8 };

function readUrl() {
  const q = new URLSearchParams(location.search);
  const inRange = (key: string, min: number, max: number, step: number, fallback: number) => {
    const v = Number(q.get(key));
    return q.has(key) && v >= min && v <= max ? Math.round(v / step) * step : fallback;
  };
  const mode = q.get("mode") as Mode;
  return {
    settings: {
      need: inRange("need", 15, 40, 1, DEFAULTS.need),
      mode: MODES.includes(mode) ? mode : DEFAULTS.mode,
      depth: inRange("depth", 7, 9, 0.5, DEFAULTS.depth),
    } satisfies Settings,
    block: q.get("block"),
  };
}

const HOME_TITLE = document.title;
const initial = readUrl();
const settings: Settings = initial.settings;
let selected: string | null = initial.block;
let features: Street[] = [];
let streets: StreetProps[] = [];
let downloaded = "";
let map: Awaited<ReturnType<typeof createMap>> | undefined;

const need = $<HTMLInputElement>("need");
const depth = $<HTMLInputElement>("depth");

function writeUrl() {
  const q = new URLSearchParams({ need: String(settings.need), mode: settings.mode, depth: String(settings.depth) });
  if (selected) q.set("block", selected);
  history.replaceState(null, "", `${location.pathname}?${q}`);
}

function renderDetail() {
  const el = $("detail");
  const p = streets.find((s) => s.id === selected);
  el.hidden = !p;
  el.innerHTML = p ? detailHtml(p, settings) : "";
}

function render() {
  need.value = String(settings.need);
  depth.value = String(settings.depth);
  depth.disabled = settings.mode === "curb";
  $("need-out").textContent = `${settings.need} ft`;
  $("depth-out").textContent = `${settings.depth} ft`;
  document.querySelector<HTMLInputElement>(`input[name="mode"][value="${settings.mode}"]`)!.checked = true;
  for (const b of $("presets").querySelectorAll("button"))
    b.setAttribute("aria-pressed", String(Number(b.dataset.need) === settings.need));
  $("legend-short").textContent = `Less than ${settings.need} ft clear`;
  $("legend-meets").textContent = `${settings.need} ft or more`;
  writeUrl();
  if (!streets.length) return;

  const total = summarize(streets, settings);
  const how = {
    centered: "for a lane centered between parked cars",
    parked: "between parked cars",
    curb: "even with no cars parked",
  }[settings.mode];
  $("hero").textContent = `${total.shortPct.toFixed(0)}%`;
  $("hero-text").innerHTML = `of measured residential street miles have <strong>less than ${settings.need} ft</strong> ${how}:
    ${total.shortMiles.toFixed(0)} of ${total.miles.toFixed(0)} miles, or ${total.shortBlocks.toLocaleString()} blocks.`;

  const rows = [...new Set([20, 25, 30, settings.need])].sort((a, b) => a - b);
  $("compare").innerHTML = `<tr><th>Width</th>${MODES.map((m) => `<th>${MODE_LABELS[m]}</th>`).join("")}</tr>${rows
    .map((w) => `<tr><th>${w} ft</th>${MODES.map((m) => {
      const on = w === settings.need && m === settings.mode;
      return `<td class="${on ? "on" : ""}">${summarize(streets, { ...settings, need: w, mode: m }).shortPct.toFixed(0)}%</td>`;
    }).join("")}</tr>`)
    .join("")}`;

  drawChart($("chart"), streets, settings, (w) => update({ need: w }));
  renderDetail();
  map?.recolor(settings);
}

function update(change: Partial<Settings>) {
  Object.assign(settings, change);
  render();
}

function select(id: string | null) {
  selected = id;
  map?.select(id);
  renderDetail();
  writeUrl();
  if (id) $("detail").scrollIntoView({ block: "nearest" });
}

function route() {
  const onMethod = location.pathname === "/method";
  // Each page gets its own title and canonical address for search engines.
  document.title = onMethod ? `Method & sources · ${HOME_TITLE}` : HOME_TITLE;
  document.querySelector<HTMLLinkElement>('link[rel="canonical"]')!.href =
    `https://sfstreetwidthmap.strey.us${onMethod ? "/method" : "/"}`;
  document.body.classList.toggle("on-method", onMethod);
  $("method").hidden = !onMethod;
  if (onMethod && streets.length) $("method").innerHTML = methodHtml(streets, downloaded);
  for (const a of document.querySelectorAll<HTMLAnchorElement>("nav a")) {
    if (a.pathname === location.pathname) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  }
}

$("presets").innerHTML = PRESETS.map((w) => `<button type="button" data-need="${w}">${w} ft</button>`).join("");
$("presets").addEventListener("click", (e) => {
  const w = (e.target as HTMLElement).dataset.need;
  if (w) update({ need: Number(w) });
});
need.addEventListener("input", () => update({ need: Number(need.value) }));
depth.addEventListener("input", () => update({ depth: Number(depth.value) }));
for (const radio of document.querySelectorAll<HTMLInputElement>('input[name="mode"]'))
  radio.addEventListener("change", () => update({ mode: radio.value as Mode }));
$("detail").addEventListener("click", (e) => {
  if ((e.target as HTMLElement).closest("[data-close]")) select(null);
});
document.addEventListener("click", (e) => {
  const a = (e.target as HTMLElement).closest<HTMLAnchorElement>("a[data-nav]");
  if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;
  e.preventDefault();
  history.pushState(null, "", a.pathname + location.search);
  route();
});
addEventListener("popstate", route);

const byName = (name: string) => features.filter((f) => titleCase(f.properties.n).toLowerCase() === name.trim().toLowerCase());
$<HTMLInputElement>("search").addEventListener("change", (e) => map?.fit(byName((e.target as HTMLInputElement).value)));
$("sanchez").addEventListener("click", () => map?.fit(byName("Sanchez St"), 15));
$("citywide").addEventListener("click", () => map?.wholeCity());

render();
route();

async function load() {
  const response = await fetch("/data/streets.geojson");
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const data = (await response.json()) as FeatureCollection<LineString, StreetProps> & { downloaded: string };
  features = data.features;
  streets = features.map((f) => f.properties);
  downloaded = data.downloaded;
  $("street-names").replaceChildren(
    ...[...new Set(streets.map((p) => titleCase(p.n)))].sort().map((name) => new Option(name)),
  );
  // The numbers don't depend on the map, so show them first.
  render();
  route();

  try {
    map = await createMap("map", select);
    map.show(data);
    map.recolor(settings);
    $("load-status").textContent = "";
    const block = features.filter((f) => f.properties.id === selected);
    if (block.length) {
      map.select(selected);
      map.fit(block);
    }
  } catch (error) {
    console.error(error);
    $("load-status").textContent = "The map couldn’t start in this browser. The figures still work.";
  }
}

load().catch((error) => {
  console.error(error);
  $("load-status").textContent = "Couldn’t load the street data. Reload to try again.";
});
