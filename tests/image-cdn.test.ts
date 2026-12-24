import { test } from "node:test";
import assert from "node:assert/strict";
import imageLoader, { cdnImageUrl, productImagePath, smallImageUrl } from "../lib/image-cdn.ts";

const photo = "https://hrtkcjpiglepsejntpnj.supabase.co/storage/v1/object/public/product-images/2026-12-06/abc.jpg";

test("product originals keep the full CDN URL for emails and feeds", () => {
  assert.equal(cdnImageUrl(photo), "/img/2026-12-06/abc.jpg");
  assert.equal(cdnImageUrl(photo, "https://stackedracksvintage.co.uk"), "https://stackedracksvintage.co.uk/img/2026-12-06/abc.jpg");
});

test("the next/image loader selects only fixed small widths", () => {
  assert.equal(imageLoader({ src: photo, width: 320 }), "/img-small/2026-12-06/abc.jpg?w=400");
  assert.equal(imageLoader({ src: photo, width: 750 }), "/img-small/2026-12-06/abc.jpg?w=800");
  assert.equal(smallImageUrl("/hero-rail.jpg", 400), "/hero-rail.jpg");
});

test("only canonical photos from this exact project are transformed", () => {
  for (const src of [
    "/hero-rail.jpg",
    "https://evil.example/storage/v1/object/public/product-images/x.jpg",
    "https://other.supabase.co/storage/v1/object/public/product-images/x.jpg",
    "https://hrtkcjpiglepsejntpnj.supabase.co/storage/v1/object/public/invoices/a.pdf",
    photo + "?download=1",
    photo + "#fragment",
    "https://hrtkcjpiglepsejntpnj.supabase.co/storage/v1/object/public/product-images/a/../x.jpg",
    "https://hrtkcjpiglepsejntpnj.supabase.co/storage/v1/object/public/product-images/a/%2e%2e/x.jpg",
    "https://hrtkcjpiglepsejntpnj.supabase.co/storage/v1/object/public/product-images/a%2fb.jpg",
    "https://hrtkcjpiglepsejntpnj.supabase.co/storage/v1/object/public/product-images//x.jpg",
  ]) {
    assert.equal(productImagePath(src), null, src);
    assert.equal(cdnImageUrl(src), src);
    assert.equal(imageLoader({ src, width: 400 }), src);
  }
});
