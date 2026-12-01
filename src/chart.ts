import { summarize, type Mode, type Settings, type StreetProps } from "./model.ts";

export const MODE_LABELS: Record<Mode, string> = {
  centered: "Parked, centered",
  parked: "Parked, anywhere",
  curb: "No parked cars",
};
const DASH: Record<Mode, string> = { centered: "", parked: "6 4", curb: "2 3" };
const MIN = 15, MAX = 40;
const W = 350, H = 210, L = 40, R = 10, T = 10, B = 30;

const x = (ft: number) => L + ((ft - MIN) / (MAX - MIN)) * (W - L - R);
const y = (pct: number) => T + (1 - pct / 100) * (H - T - B);

/** Percent of miles falling short, for each required width. Selected mode is emphasized. */
export function drawChart(el: HTMLElement, streets: StreetProps[], s: Settings, onPick: (need: number) => void) {
  const modes: Mode[] = ["curb", "parked", "centered"];
  const widths = Array.from({ length: MAX - MIN + 1 }, (_, i) => MIN + i);
  const series = Object.fromEntries(
    modes.map((mode) => [mode, widths.map((need) => summarize(streets, { ...s, mode, need }).shortPct)]),
  ) as Record<Mode, number[]>;

  const order = [...modes.filter((m) => m !== s.mode), s.mode];
  const grid = [0, 25, 50, 75, 100].map((v) =>
    `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#e2e2df"/><text x="${L - 5}" y="${y(v) + 4}" text-anchor="end">${v}%</text>`).join("");
  const ticks = [15, 20, 25, 30, 35, 40].map((v) =>
    `<text x="${x(v)}" y="${H - B + 15}" text-anchor="middle">${v}</text>`).join("");
  const line = (m: Mode) =>
    `<polyline fill="none" stroke="${m === s.mode ? "#eb6834" : "#85888d"}" stroke-width="${m === s.mode ? 2.5 : 1.5}" stroke-dasharray="${DASH[m]}" points="${series[m].map((v, i) => `${x(widths[i])},${y(v)}`).join(" ")}"/>`;
  const at = series[s.mode][s.need - MIN];

  el.innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Line chart of the percent of street miles falling short at each required width">
      ${grid}${ticks}
      <text x="${(L + W - R) / 2}" y="${H - 2}" text-anchor="middle">Required clear width (ft)</text>
      <line x1="${x(s.need)}" x2="${x(s.need)}" y1="${T}" y2="${H - B}" stroke="#17181a" stroke-width="1"/>
      ${order.map(line).join("")}
      <circle cx="${x(s.need)}" cy="${y(at)}" r="4.5" fill="#eb6834" stroke="#fff" stroke-width="2"/>
      <line class="cross" y1="${T}" y2="${H - B}" stroke="#85888d" visibility="hidden"/>
      <rect class="hit" x="${L}" y="${T}" width="${W - L - R}" height="${H - T - B}" fill="transparent" style="cursor:pointer"/>
    </svg>
    <p class="hint readout"></p>
    <p class="hint">${modes.slice().reverse().map((m) =>
      `<svg viewBox="0 0 26 8" style="width:26px;height:8px;display:inline-block"><line x1="0" x2="26" y1="4" y2="4" stroke="${m === s.mode ? "#eb6834" : "#85888d"}" stroke-width="2" stroke-dasharray="${DASH[m]}"/></svg> ${MODE_LABELS[m]}`).join(" &nbsp; ")}</p>`;

  const hit = el.querySelector<SVGRectElement>(".hit")!;
  const cross = el.querySelector<SVGLineElement>(".cross")!;
  const readout = el.querySelector<HTMLElement>(".readout")!;
  const hint = "Hover for values; click to set the required width.";
  readout.textContent = hint;
  const widthAt = (e: PointerEvent | MouseEvent) => {
    const box = hit.getBoundingClientRect();
    return Math.min(MAX, Math.max(MIN, Math.round(MIN + ((e.clientX - box.left) / box.width) * (MAX - MIN))));
  };
  hit.addEventListener("pointermove", (e) => {
    const need = widthAt(e), i = need - MIN;
    cross.setAttribute("x1", String(x(need)));
    cross.setAttribute("x2", String(x(need)));
    cross.setAttribute("visibility", "visible");
    readout.textContent = `${need} ft: ${modes.slice().reverse().map((m) => `${MODE_LABELS[m].toLowerCase()} ${series[m][i].toFixed(0)}%`).join(" · ")}`;
  });
  hit.addEventListener("pointerleave", () => {
    cross.setAttribute("visibility", "hidden");
    readout.textContent = hint;
  });
  hit.addEventListener("click", (e) => onPick(widthAt(e)));
}
