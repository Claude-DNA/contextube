// Store mode (Contextube Commerce). Run: npx tsx --test tests/commerce.test.ts
import { unzipSync, strFromU8 } from "fflate";
import { test } from "node:test";
import assert from "node:assert/strict";
import { extract } from "../src/lib/entry-scan";
import { draft, buildPackage, archive } from "../src/lib/entry-package";
import { validateContextPackage } from "../src/lib/context-package";
import { fromSuggestion, missing, emptyCommerce, productFrom } from "../src/lib/commerce";

const knife =
  '<html lang="en"><head><title>Skiving knife | Hide & Awl</title>' +
  '<meta name="description" content="A skiving knife for thinning leather by hand.">' +
  '<script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"Organization","name":"Hide & Awl"},' +
  '{"@type":"Product","name":"Pro Skiving Knife","brand":{"@type":"Brand","name":"Hide & Awl"},"sku":"SK-30",' +
  '"offers":[{"@type":"Offer","price":"64.50","priceCurrency":"usd","availability":"https://schema.org/InStock"}]}]}</script>' +
  '</head><body><main><h1>Pro Skiving Knife</h1><p>High-carbon steel blade with a 30 degree bevel and a beech handle, made for thinning leather edges by hand.</p>' +
  '<a href="/strop">Strop</a></main></body></html>';
const url = new URL("https://shop.example/knife");

test("reads product facts from the page's own JSON-LD", () => {
  const page = extract(knife, url)!;
  assert.equal(page.product?.name, "Pro Skiving Knife");
  assert.equal(page.product?.brand, "Hide & Awl");
  assert.equal(page.product?.sku, "SK-30");
  assert.equal(page.product?.price, 64.5);
  assert.equal(page.product?.currency, "USD");
  assert.equal(page.product?.availability, "in_stock");
  assert.ok(page.product?.checked_at);
});

test("falls back to Open Graph product tags, and ignores ordinary pages", () => {
  const og =
    '<html><head><meta property="og:type" content="product"><meta property="og:title" content="Edge beveler">' +
    '<meta property="product:price:amount" content="18"><meta property="product:price:currency" content="EUR">' +
    '<meta property="product:availability" content="out of stock"></head><body><main><p>An edge beveler rounds the corners of cut leather for a finished look.</p></main></body></html>';
  const p = extract(og, new URL("https://shop.example/beveler"))!.product!;
  assert.deepEqual([p.name, p.price, p.currency, p.availability], ["Edge beveler", 18, "EUR", "out_of_stock"]);
  const about = '<html><body><main><p>We are a small leather workshop in Vancouver making wallets and belts since 2009.</p></main></body></html>';
  assert.equal(extract(about, new URL("https://shop.example/about"))!.product, null);
  assert.equal(productFrom({ ld: ["{broken"], meta: {}, micro: {} }, "x"), null);
});

test("store packages need who it suits, what it solves and when to avoid it", async () => {
  const row = draft(extract(knife, url)!);
  assert.ok(row.commerce);
  assert.match(row.layers[4], /Price 64.5 USD, availability in stock/);
  await assert.rejects(buildPackage([row], "Hide & Awl", true), /who it suits, what it solves, when to avoid it/);

  row.commerce = {
    ...row.commerce!,
    suits: ["Makers thinning leather by hand"],
    solves: ["Thick edges that will not fold or stitch neatly"],
    level: "intermediate",
    avoid_if: ["You only do occasional repairs"],
    works_with: [{ name: "Strop", url: "https://shop.example/strop" }, { name: "" }],
    cheaper_options: [{ name: "Safety beveler", when: "For light edge work only" }],
    plan: "Buy after a basic cutting set",
  };
  const pkg = await buildPackage([row], "Hide & Awl", true);
  assert.equal(pkg.manifest.category, "store");
  assert.deepEqual(pkg.items[0].commerce?.works_with, [{ name: "Strop", url: "https://shop.example/strop" }]);
  assert.equal(validateContextPackage(pkg).valid, true);
  const files = unzipSync(archive(pkg));
  const read = (name: string) => JSON.parse(strFromU8(files[name]));
  assert.equal(read(".well-known/contextube-guide.json").profile, "store");
  assert.deepEqual(read("context/offers/" + pkg.items[0].id + ".json"), pkg.items[0].commerce);
  for (let layer = 1; layer <= 5; layer++) {
    const data = read("context/layers/" + pkg.items[0].id + "/" + layer + ".json");
    assert.deepEqual(data.chunks.map((c: {layer: number}) => c.layer), [layer]);
  }

  const plain = await buildPackage([row], "Hide & Awl", false);
  assert.equal(plain.items[0].commerce, undefined);
  assert.ok(!Object.keys(unzipSync(archive(plain))).some(file => file.startsWith("context/offers/")));
  assert.equal(plain.manifest.category, undefined);
});

test("validator refuses dishonest or unsafe product context", async () => {
  const row = draft(extract(knife, url)!);
  row.commerce = { ...row.commerce!, suits: ["Makers"], solves: ["Thick edges"], avoid_if: ["Occasional repairs"] };
  const pkg = JSON.parse(JSON.stringify(await buildPackage([row], "Hide & Awl", true)));
  const check = (change: (c: Record<string, unknown>) => void) => {
    const copy = JSON.parse(JSON.stringify(pkg));
    change(copy.items[0].commerce);
    return validateContextPackage(copy).valid;
  };
  assert.equal(check(() => {}), true);
  assert.equal(check((c) => (c.avoid_if = [])), false);
  assert.equal(check((c) => (c.works_with = [{ name: "Strop", url: "https://elsewhere.example/strop" }])), false);
  assert.equal(check((c) => (c.sponsored = { label: "Featured", sponsor: "Brand" })), false);
  assert.equal(check((c) => (c.sponsored = { label: "Sponsored", sponsor: "Brand" })), true);
  assert.equal(check((c) => delete (c.product as Record<string, unknown>).currency), false);
  assert.equal(check((c) => delete (c.product as Record<string, unknown>).checked_at), false);
});

test("AI suggestions fill the fields but keep the owner's facts and sponsorship", () => {
  const base = { ...emptyCommerce({ name: "Knife", price: 10, currency: "USD", checked_at: new Date().toISOString() }), sponsored: { label: "Sponsored" as const, sponsor: "Brand" } };
  const s = fromSuggestion(
    { suits: ["Makers", 5], solves: ["Thick edges"], avoid_if: ["Repairs only"], level: "expert", works_with: ["Strop", { name: "Slab" }], cheaper_options: [{ name: "Beveler", when: "Light work" }, { name: "x" }], plan: "After the cutting set" },
    base,
  )!;
  assert.deepEqual(s.suits, ["Makers"]);
  assert.equal(s.level, "any");
  assert.deepEqual(s.works_with, [{ name: "Strop" }, { name: "Slab" }]);
  assert.deepEqual(s.cheaper_options, [{ name: "Beveler", when: "Light work" }]);
  assert.equal(s.product.price, 10);
  assert.equal(s.sponsored?.sponsor, "Brand");
  assert.deepEqual(missing(s), []);
  assert.equal(fromSuggestion({ suits: ["a"], solves: ["b"] }, base), null);
});
