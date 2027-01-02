import test from "node:test";
import assert from "node:assert/strict";
import { releaseAt, ukDate } from "../lib/listing-schedule.ts";
import { taxYear } from "../lib/sales.ts";

// The date formatters are shared between calls, so mix calls across DST edges and check each result.
test("UK dates across DST edges, the 5/6 April boundary and invalid input", () => {
  for (let pass = 0; pass < 2; pass++) {
    assert.equal(ukDate("2026-03-28T23:30:00Z"), "2026-03-28");
    assert.equal(ukDate("2026-03-29T23:30:00Z"), "2026-03-30");
    assert.equal(ukDate("2026-10-24T23:30:00Z"), "2026-10-25");
    assert.equal(ukDate("2026-10-25T23:30:00Z"), "2026-10-25");
    assert.equal(releaseAt("2026-03-29", 1), "2026-03-29T01:00:00.000Z");
    assert.equal(releaseAt("2026-03-29", 18), "2026-03-29T17:00:00.000Z");
    assert.equal(releaseAt("2026-10-25", 1), "2026-10-25T01:00:00.000Z");
    assert.equal(releaseAt("2026-10-25", 18), "2026-10-25T18:00:00.000Z");
    assert.equal(taxYear("2026-04-05T22:59:59Z"), "2025-26");
    assert.equal(taxYear("2026-04-05T23:00:00Z"), "2026-27");
    assert.equal(taxYear("2026-13-01T10:00:00Z"), "");
    assert.throws(() => ukDate("nonsense"), RangeError);
    assert.throws(() => releaseAt("nonsense", 18), RangeError);
  }
});
