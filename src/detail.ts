import { ANGLED_DEPTH, assessed, clearWidth, sideDepth, UNKNOWN, type Settings, type StreetProps } from "./model.ts";
import { escapeHtml, titleCase } from "./text.ts";

const PARKING_NAMES = ["no parking", "parallel parking", "diagonal parking", "perpendicular parking", "no curb data (counted as no parking)"];
const REASONS = {
  nowidth: "The city data used here doesn’t give a width for this block.",
  median: "This block has a median or island, so one curb-to-curb width would be misleading.",
  irregular: "The measured width is implausible for a simple street, often because of a plaza or odd intersection.",
  noparking: "There is no curb parking data for this block.",
};

const num = (v: number) => `${Math.round(v * 10) / 10}`;

/** Cross-section of the block, drawn to scale. */
function crossSection(p: StreetProps, s: Settings): string {
  const W = 350, pad = 6, w = p.w!;
  const scale = (W - 2 * pad) / Math.max(w, s.need);
  const left = (W - w * scale) / 2, right = left + w * scale;
  const park = s.mode === "curb" ? [0, 0] : [sideDepth(p.L ?? 0, s.depth), sideDepth(p.R ?? 0, s.depth)];
  const lw = Math.min(park[0], w) * scale, rw = Math.min(park[1], w) * scale;
  const needW = s.need * scale;
  // "parked" mode: put the required lane in the middle of the gap between parked cars.
  const centre = s.mode === "parked" ? (left + lw + right - rw) / 2 : W / 2;
  const short = clearWidth(p, s.mode, s.depth) < s.need;
  const car = (x0: number, width: number, depth: number) =>
    width ? `<rect x="${x0 + 1}" y="26" width="${Math.max(width - 2, 0)}" height="34" rx="4" fill="#c9cacc"/><text x="${x0 + width / 2}" y="47" text-anchor="middle">${num(depth)}′</text>` : "";
  return `<svg viewBox="0 0 ${W} 116" role="img" aria-label="Street cross-section to scale">
    <text class="strong" x="${W / 2}" y="12" text-anchor="middle">${num(w)} ft curb to curb</text>
    <rect x="${left}" y="22" width="${w * scale}" height="42" fill="#fff" stroke="#85888d"/>
    <rect x="${left - 3}" y="18" width="3" height="50" fill="#55585e"/><rect x="${right}" y="18" width="3" height="50" fill="#55585e"/>
    ${car(left, lw, park[0])}${car(right - rw, rw, park[1])}
    <line x1="${W / 2}" x2="${W / 2}" y1="20" y2="68" stroke="#85888d" stroke-dasharray="3 3"/>
    <rect x="${centre - needW / 2}" y="74" width="${needW}" height="14" rx="2" fill="${short ? "#eb6834" : "#2a78d6"}"/>
    <text class="strong" x="${W / 2}" y="104" text-anchor="middle">Required ${s.need} ft ${s.mode === "centered" ? "(centered)" : ""}</text>
  </svg>`;
}

export function detailHtml(p: StreetProps, s: Settings): string {
  const head = `<div class="head"><div><h2>${escapeHtml(titleCase(p.n))}</h2>
    <p class="hint">${escapeHtml(titleCase(p.f))} to ${escapeHtml(titleCase(p.t))}${p.h ? ` · ${escapeHtml(p.h)}` : ""}</p></div>
    <button type="button" data-close aria-label="Close block details">Close</button></div>`;
  if (!assessed(p)) return `${head}<p><strong>Not assessed.</strong> ${REASONS[p.x ?? "nowidth"]}</p>`;

  const clear = clearWidth(p, s.mode, s.depth);
  const short = clear < s.need;
  const verdict = short
    ? `${num(clear)} ft clear: ${num(s.need - clear)} ft short of ${s.need} ft`
    : `${num(clear)} ft clear: meets ${s.need} ft`;
  const unknown = p.L === UNKNOWN || p.R === UNKNOWN;
  const sides = p.L === p.R ? `Both sides: ${PARKING_NAMES[p.L!]}` : `One side: ${PARKING_NAMES[p.L!]}. Other side: ${PARKING_NAMES[p.R!]}`;
  const confidence = p.q
    ? "Two width methods agree within 2 ft."
    : "Width not confirmed by a second method. Worth measuring on site.";
  return `${head}
    <p class="verdict ${short ? "short" : "meets"}">${verdict}</p>
    ${crossSection(p, s)}
    <p class="hint">${sides}.${p.L! > 1 && p.L !== UNKNOWN || p.R! > 1 && p.R !== UNKNOWN ? ` Angled depth assumed ${ANGLED_DEPTH} ft.` : ""}</p>
    <p class="hint">${confidence}${unknown ? " Check parking on site." : ""} Block ID ${escapeHtml(p.id)}.</p>`;
}
