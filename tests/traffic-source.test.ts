import assert from "node:assert/strict";
import test from "node:test";
import { channelFromHost, DIRECT, landingChannel, saleChannel } from "../lib/traffic-source.ts";

test("referring sites map to channels", () => {
  assert.equal(channelFromHost("www.google.com"), "Google");
  assert.equal(channelFromHost("com.google.android.googlequicksearchbox"), "Google");
  assert.equal(channelFromHost("l.instagram.com"), "Instagram");
  assert.equal(channelFromHost("www.vinted.co.uk"), "Vinted");
  assert.equal(channelFromHost(""), DIRECT);
  assert.equal(channelFromHost("example.org"), "example.org");
});

test("own site and Stripe are not a source", () => {
  assert.equal(channelFromHost("stackedracksvintage.co.uk"), "");
  assert.equal(channelFromHost("www.stackedracksvintage.co.uk"), "");
  assert.equal(channelFromHost("checkout.stripe.com"), "");
});

test("link tags beat the referrer", () => {
  assert.equal(landingChannel("/?from=ig", "www.google.com"), "Instagram");
  assert.equal(landingChannel("/shop?utm_source=tiktok&x=1", ""), "TikTok");
  assert.equal(landingChannel("/product/1", "www.google.com"), "Google");
  assert.equal(landingChannel("/", null), DIRECT);
});

test("sale credit: buyer answer, then tracked, then unknown", () => {
  assert.equal(saleChannel({ heard_from: "Vinted", came_from: "Google" }), "Vinted");
  assert.equal(saleChannel({ heard_from: "", came_from: "Google" }), "Google");
  assert.equal(saleChannel({}), DIRECT);
});
