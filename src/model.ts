// Pure calculation logic, shared by the map, the panel and the tests.

export type Mode = "curb" | "parked" | "centered";

export const NONE = 0;
export const PARALLEL = 1;
export const DIAGONAL = 2;
export const PERPENDICULAR = 3;
/** No curb records for this side; counted as no parking. */
export const UNKNOWN = 4;

/** Assumed depth of a diagonal or perpendicular parking lane, in feet. */
export const ANGLED_DEPTH = 16;

export interface StreetProps {
  id: string;
  n: string; // street name
  f: string; // from cross street
  t: string; // to cross street
  h: string; // neighborhood
  len: number; // feet
  w?: number; // curb-to-curb width, feet
  src?: "curb" | "row-sidewalk";
  q?: 0 | 1; // 1 = two width methods agree
  L?: number; // parking type, left side
  R?: number; // parking type, right side
  x?: "nowidth" | "median" | "irregular" | "noparking"; // why not assessed
}

export interface Settings {
  need: number; // required clear width, feet
  mode: Mode;
  depth: number; // parallel parking lane depth, feet
}

export const assessed = (p: StreetProps): boolean => !p.x && p.w !== undefined;

export function sideDepth(type: number, parallelDepth: number): number {
  if (type === NONE || type === UNKNOWN) return 0;
  return type === PARALLEL ? parallelDepth : ANGLED_DEPTH;
}

/** Clear width in feet. "centered" is the widest lane centered between the curbs that avoids parked cars. */
export function clearWidth(p: StreetProps, mode: Mode, depth: number): number {
  const w = p.w ?? 0;
  if (mode === "curb") return w;
  const left = sideDepth(p.L ?? NONE, depth);
  const right = sideDepth(p.R ?? NONE, depth);
  const clear = mode === "parked" ? w - left - right : w - 2 * Math.max(left, right);
  return Math.max(0, Math.round(clear * 10) / 10);
}

export const fallsShort = (p: StreetProps, s: Settings): boolean =>
  clearWidth(p, s.mode, s.depth) < s.need;

export interface Summary {
  blocks: number;
  miles: number;
  shortBlocks: number;
  shortMiles: number;
  /** Percent of assessed miles with less than the required clear width. */
  shortPct: number;
}

export function summarize(streets: StreetProps[], s: Settings): Summary {
  let blocks = 0, feet = 0, shortBlocks = 0, shortFeet = 0;
  for (const p of streets) {
    if (!assessed(p)) continue;
    blocks++;
    feet += p.len;
    if (fallsShort(p, s)) {
      shortBlocks++;
      shortFeet += p.len;
    }
  }
  return {
    blocks,
    miles: feet / 5280,
    shortBlocks,
    shortMiles: shortFeet / 5280,
    shortPct: feet ? (100 * shortFeet) / feet : 0,
  };
}
