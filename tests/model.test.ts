import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { assessed, clearWidth, summarize, type StreetProps } from "../src/model.ts";

const block = (over: Partial<StreetProps>): StreetProps => ({
  id: "1", n: "TEST ST", f: "A", t: "B", h: "", len: 5280, w: 44.5, L: 1, R: 1, ...over,
});

test("parallel parking on both sides", () => {
  assert.equal(clearWidth(block({}), "curb", 8), 44.5);
  assert.equal(clearWidth(block({}), "parked", 8), 28.5);
  assert.equal(clearWidth(block({}), "centered", 8), 28.5);
});

test("one-sided parking limits a centered lane on both sides of center", () => {
  assert.equal(clearWidth(block({ R: 0 }), "parked", 8), 36.5);
  assert.equal(clearWidth(block({ R: 0 }), "centered", 8), 28.5);
});

test("angled parking uses its own depth and width never goes negative", () => {
  assert.equal(clearWidth(block({ w: 58.5, L: 2, R: 2 }), "parked", 8), 26.5);
  assert.equal(clearWidth(block({ w: 20, L: 3, R: 1 }), "centered", 8), 0);
});

test("a side with no curb data counts as no parking", () => {
  assert.equal(clearWidth(block({ L: 4 }), "parked", 8), 36.5);
});

test("a block with exactly the required width passes", () => {
  const s = summarize([block({ w: 46 }), block({ w: 45.9 })], { need: 30, mode: "centered", depth: 8 });
  assert.equal(s.shortBlocks, 1);
  assert.equal(s.shortPct, 50);
});

test("unassessed blocks are left out", () => {
  const s = summarize([block({}), block({ x: "median" })], { need: 30, mode: "centered", depth: 8 });
  assert.equal(s.blocks, 1);
});

const data = JSON.parse(readFileSync(new URL("../public/data/streets.geojson", import.meta.url), "utf8"));
const streets: StreetProps[] = data.features.map((f: { properties: StreetProps }) => f.properties);

test("built data: Sanchez between 24th and Jersey", () => {
  const p = streets.find((s) => s.id === "11529000")!;
  assert.equal(p.w, 44.5);
  assert.equal(p.q, 1);
});

test("built data: every assessed block has a width and both parking sides", () => {
  for (const p of streets.filter(assessed)) {
    assert.ok(p.w! >= 8 && p.w! <= 100, p.id);
    assert.ok([0, 1, 2, 3, 4].includes(p.L!) && [0, 1, 2, 3, 4].includes(p.R!), p.id);
  }
});
