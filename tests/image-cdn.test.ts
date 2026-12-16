import { test } from "node:test";
import assert from "node:assert/strict";
import { cdnImageUrl } from "../lib/image-cdn.ts";

const photo = "https://hrtkcjpiglepsejntpnj.supabase.co/storage/v1/object/public/product-images/2026-12-06/abc.jpg";

test("product photos go through the CDN path", () => {
  assert.equal(cdnImageUrl(photo), "/img/2026-12-06/abc.jpg");
  assert.equal(cdnImageUrl(photo, "https://stackedracksvintage.co.uk"), "https://stackedracksvintage.co.uk/img/2026-12-06/abc.jpg");
});

test("other images are left alone", () => {
  assert.equal(cdnImageUrl("/hero-rail.jpg"), "/hero-rail.jpg");
  assert.equal(cdnImageUrl("https://evil.example/storage/v1/object/public/product-images/x.jpg"), "https://evil.example/storage/v1/object/public/product-images/x.jpg");
  assert.equal(cdnImageUrl("https://x.supabase.co/storage/v1/object/public/invoices/a.pdf"), "https://x.supabase.co/storage/v1/object/public/invoices/a.pdf");
});
