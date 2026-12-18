import { test } from "node:test";
import assert from "node:assert/strict";
import { unzipSync, strFromU8 } from "fflate";
import {
  productFrom,
  emptyCommerce,
  type Availability,
} from "../src/lib/commerce";
import { archive, buildPackage, draft } from "../src/lib/entry-package";
import { extract } from "../src/lib/entry-scan";
import {
  storeInput,
  navigateStore,
  selectCatalog,
} from "../src/lib/commerce-navigator";
import { tokens } from "../src/lib/navigator";
const site = "https://shop.example",
  checked_at = "2026-12-18T00:00:00Z";
const input = storeInput.parse({ site });
const read = (s: { payload: string }) => JSON.parse(s.payload);

test("channel labels, mixed offers and conflicting signals do not imply stock", () => {
  const detect = (offers: unknown, meta = {}) =>
    productFrom(
      { ld: [JSON.stringify({ "@type": "Product", offers })], meta, micro: {} },
      "Notebook",
    )?.availability;
  for (const availability of ["OnlineOnly", "InStoreOnly", "InStockUnknown"])
    assert.equal(detect({ availability }), undefined);
  assert.equal(
    detect([{ availability: "InStock" }, { availability: "PreOrder" }]),
    undefined,
  );
  assert.equal(
    detect({ availability: "InStock" }, { "product:availability": "sold out" }),
    undefined,
  );
  assert.equal(
    detect({ availability: "https://schema.org/BackOrder" }),
    "backorder",
  );
});
test("export to agent round trip excludes unselected, unknown and unavailable products", async () => {
  const states: (Availability | undefined)[] = [
    "in_stock",
    "preorder",
    "backorder",
    "out_of_stock",
    "discontinued",
    undefined,
    "in_stock",
  ];
  const rows = states.map((availability, i) => {
    const row = draft(
      extract(
        "<html><head><title>Journal</title></head><body><main><p>A hardcover journal with 60 ruled sheets for daily writing and notes.</p></main></body></html>",
        new URL(site + "/" + i),
      )!,
    );
    row.commerce = {
      ...emptyCommerce({ name: "Journal " + i, availability, checked_at }),
      suits: ["writers"],
      solves: ["notes"],
      avoid_if: ["drawing"],
      sponsored: { label: "Sponsored", sponsor: "Paper" },
    };
    row.selected = i !== 6;
    return row;
  });
  const files = unzipSync(archive(await buildPackage(rows, "Journals", true)));
  const get = (path: string) => JSON.parse(strFromU8(files[path.slice(1)]));
  const guide = get("/.well-known/contextube-guide.json");
  for (const mode of ["stock", "order"] as const) {
    const visited: string[] = [];
    const page = await navigateStore(
      { ...input, mode },
      async () => async (url, robots) => {
        visited.push(url.pathname);
        return {
          status: 200,
          body: robots ? "" : JSON.stringify(get(url.pathname)),
        };
      },
    );
    const data = read(page);
    assert.deepEqual(visited, ["/robots.txt", guide.routes[mode]]);
    assert.deepEqual(
      data.items.map((p: { name: string }) => p.name),
      mode === "stock" ? ["Journal 0"] : ["Journal 1", "Journal 2"],
    );
    assert.equal(data.items[0].sponsored.sponsor, "Paper");
    assert.ok(get(data.offer.replace("{id}", data.items[0].id)).product);
    assert.ok(!page.payload.includes("writers"));
  }
});
test("stock filter runs before matching, pagination and token accounting", () => {
  const items = Array.from({ length: 35 }, (_, i) => ({
    name: "Note pad",
    sku: "ABC-" + i,
    id: "p" + i,
    availability: i % 2 ? "in_stock" : "preorder",
    checked_at,
  }));
  const seen: string[] = [];
  let after = 0;
  for (let n = 0; n < 35; n++) {
    const page = selectCatalog(
      { ...input, after, q: "abc pad", budget: 256 },
      { mode: "stock", items },
    );
    assert.equal(page.count, tokens(page.payload));
    assert.ok(page.count <= 256);
    const r = read(page);
    seen.push(...r.items.map((p: { id: string }) => p.id));
    if (r.next === null) break;
    assert.ok(r.next > after);
    after = r.next;
  }
  assert.deepEqual(
    seen,
    items.filter((_, i) => i % 2).map((x) => x.id),
  );
});
test("live variants retain attributes and distinguish every order status", async () => {
  const items = ["S", "M", "O", "T", "P"].map((stock, i) => ({
    stock,
    id: i + 1,
    name: "Journal",
    options: { color: String(i) },
  }));
  for (const mode of ["stock", "order"] as const) {
    const data = read(
      await navigateStore(
        { ...input, mode, profile: "woocommerce", q: "journal" },
        async () => async (url, robots) => {
          if (robots) return { status: 404, body: "" };
          assert.equal(url.pathname, "/wp-json/contextube/v1/catalog");
          assert.equal(url.searchParams.get("mode"), mode);
          return {
            status: 200,
            body: JSON.stringify({ items, next: 29, checked_at }),
          };
        },
      ),
    );
    assert.deepEqual(
      data.items.map((p: { availability: string }) => p.availability),
      mode === "stock"
        ? ["in_stock"]
        : ["made_to_order", "backorder", "incoming", "preorder"],
    );
    assert.equal(data.next, 29);
    assert.ok(data.items[0].options.color);
  }
});
test("reject invalid inputs, blocked stores and regressions in live cursors", async () => {
  for (const site of [
    "http://shop.example",
    "https://127.0.0.1",
    "https://user@shop.example",
    "https://shop.example/private",
  ])
    assert.equal(storeInput.safeParse({ site }).success, false);
  assert.equal(storeInput.safeParse({ site, mode: "all" }).success, false);
  await assert.rejects(
    navigateStore(input, async () => async () => ({
      status: 200,
      body: "User-agent: *\nDisallow: /context/",
    })),
    /Disallowed/,
  );
  assert.throws(() =>
    selectCatalog(
      { ...input, profile: "woocommerce", after: 3 },
      { checked_at, items: [], next: 2 },
    ),
  );
});
