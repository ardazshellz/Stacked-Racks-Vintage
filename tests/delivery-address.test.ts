import assert from "node:assert/strict";
import test from "node:test";
import { deliveryAddress, SHIPPING_COUNTRIES, UK, US } from "../lib/shipping.ts";

const base = { addressLine: " 12 Example Street ", flat: "", city: "London", state: "", postcode: "sw1a 1aa", country: UK };

test("an address without a flat is unchanged", () => {
  assert.equal(deliveryAddress(base), "12 Example Street\nLondon\nSW1A 1AA");
});

test("the flat gets its own line and the US state follows the city", () => {
  assert.ok(SHIPPING_COUNTRIES.includes(US));
  assert.equal(
    deliveryAddress({ ...base, flat: "Apt 5B", city: "Springfield", state: "Illinois", postcode: "62701", country: US }),
    "12 Example Street\nApt 5B\nSpringfield, Illinois\n62701",
  );
});

test("a state typed before switching country is dropped", () => {
  assert.equal(deliveryAddress({ ...base, state: "Illinois" }), "12 Example Street\nLondon\nSW1A 1AA");
});
