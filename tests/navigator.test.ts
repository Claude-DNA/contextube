import { test } from "node:test";
import assert from "node:assert/strict";
import { layerZero, inferIntent } from "../src/lib/layer-zero";
import { navigatorFor, tokens } from "../src/lib/navigator";
test("guide separates static and live stores", () => {
  const routes = layerZero("store").routes;
  assert.ok("offers" in routes && routes.offers?.includes("offers"));
  assert.match(layerZero("commerce-live").routes.catalog!, /mode=stock/);
  assert.deepEqual(layerZero("library").start.overview, [4, 1]);
  assert.equal(inferIntent("compare their ideas"), "connections");
  assert.equal(inferIntent("quote the source"), "evidence");
});
test("Navigator counts the entire selection and allows explicit intent", () => {
  const run = navigatorFor("rain fell. ".repeat(450), [
    { layer: 4, text: "A summary about rain." },
  ]);
  const r = run("rain", 128, "overview");
  assert.deepEqual(r, run("rain", 128, "overview"));
  assert.equal(r.intent, "overview");
  assert.equal(r.ids[0], "L4.1");
  assert.equal(r.input, tokens(r.payload));
  assert.ok(r.input <= 128);
  assert.deepEqual(run("unrelated", 128).ids, []);
  assert.ok(run("rain", 512).ids[0].startsWith("P"));
});
test("notes without a source keep editorial labels", () => {
  const r = navigatorFor("", [{ layer: 2, text: "Evidence about gardens." }])(
    "gardens",
    128,
  );
  assert.deepEqual(r.ids, ["L2.1"]);
  assert.equal(
    navigatorFor("Short work", [])("work", 128).payload,
    "Short work",
  );
});
