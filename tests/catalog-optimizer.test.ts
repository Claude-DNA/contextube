import { test } from "node:test";
import assert from "node:assert/strict";
import { unzipSync, strFromU8 } from "fflate";
import { analyze, sampleReport } from "../src/lib/merchant-analytics";
import {
  approvedRows,
  offerFor,
  revisedCatalog,
  suggest,
  tasksFor,
  validateOffer,
  validText,
} from "../src/lib/catalog-optimizer";
import { buildPackage, archive, draft } from "../src/lib/entry-package";
import { emptyCommerce } from "../src/lib/commerce";
import { extract } from "../src/lib/entry-scan";
test("local matches are verbatim, scoped to the current product and identified gaps", () => {
  for (const task of tasksFor(sampleReport)) {
    const choices = suggest(task.source, task.fields);
    assert.equal(Object.keys(choices).length, task.fields.length);
    for (const s of Object.values(choices)) assert.ok(task.source.includes(s));
  }
  assert.deepEqual(
    suggest("Blue paper", ["delivery", "price", "availability"]),
    {},
  );
  assert.deepEqual(
    suggest("Warranty for 1 year. Excludes water damage.", ["warranty"]),
    { warranty: "Warranty for 1 year. Excludes water damage." },
  );
  assert.deepEqual(
    suggest("Not suitable for children.", ["suits", "avoid_if"]),
    { avoid_if: "Not suitable for children." },
  );
  assert.deepEqual(suggest("Suitable for beginners.", ["suits", "avoid_if"]), {
    suits: "Suitable for beginners.",
  });
});
test("conflicting identifiers and unlabeled claims stay blank", () => {
  assert.deepEqual(
    suggest("SKU: A\nSKU: B\nBrand: Field\nPrice: 40 USD", [
      "sku",
      "brand",
      "price",
    ]),
    { brand: "Field" },
  );
  assert.equal(validText("warranty", "<html>"), false);
  assert.equal(validText("sku", " "), false);
  assert.equal(
    validateOffer(
      { name: "Test" },
      { amount: "-1", currency: "USD", availability: "in_stock" },
    ),
    false,
  );
});
test("only approved fields for the selected product leave the review queue", () => {
  const rows = approvedRows(tasksFor(sampleReport), {
    "301": {
      source: "private",
      edits: {
        delivery: { approved: true, value: "3 days" },
        warranty: { approved: false, value: "15 years" },
        sku: { approved: true, value: "unknown" },
      },
    },
  });
  assert.deepEqual(rows, [{ id: "301", field: "delivery", value: "3 days" }]);
});
test("verified offers rebuild both inventory catalogs and preserve unrelated data", async () => {
  const row = draft(
    extract(
      "<html><head><title>Journal</title></head><body><main><p>A leather journal with an elastic closure and 60 sheets of paper.</p></main></body></html>",
      new URL("https://shop.example/journal"),
    )!,
  );
  row.commerce = {
    ...emptyCommerce({
      name: "Journal",
      price: 10,
      currency: "USD",
      availability: "in_stock",
      checked_at: "2025-01-01T00:00:00Z",
    }),
    suits: ["Writers"],
    solves: ["Notes"],
    avoid_if: ["Painting"],
    sponsored: { label: "Sponsored", sponsor: "Paper" },
  };
  row.layers[4] =
    "Source: " +
    row.url +
    "\nPrice 10 USD, availability in stock (as listed 2025-01-01).";
  const pkg = await buildPackage([row], "Shop", true);
  const data = analyze(pkg);
  const tasks = tasksFor(data);
  const { id, product } = tasks[0];
  const offer = {
    ...offerFor(product!),
    availability: "preorder",
    amount: "0",
  };
  assert.throws(() => revisedCatalog(pkg, tasks, {}, { [id]: offer }));
  const next = revisedCatalog(
    pkg,
    tasks,
    {
      [id]: {
        source: "private",
        edits: {
          sku: { value: "BLUE", approved: true },
          brand: { value: "Do not publish", approved: false },
        },
      },
    },
    { [id]: { ...offer, approvedAt: new Date().toISOString() } },
  );
  assert.equal(pkg.items[0].commerce?.product.availability, "in_stock");
  assert.equal(next.items[0].commerce?.product.price, 0);
  assert.ok(
    next.items[0].content.chunks[4].text.includes("availability preorder"),
  );
  assert.equal(next.items[0].commerce?.product.brand, undefined);
  assert.equal(next.items[0].commerce?.sponsored?.sponsor, "Paper");
  assert.ok(!JSON.stringify(next).includes("private"));
  const files = unzipSync(archive(next));
  const read = (mode: string) =>
    JSON.parse(strFromU8(files["context/catalog/" + mode + ".json"])).items;
  assert.equal(read("stock").length, 0);
  assert.equal(read("order")[0].sku, "BLUE");
});
