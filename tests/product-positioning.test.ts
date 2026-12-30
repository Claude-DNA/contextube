import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PRODUCT_DEFINITION, PRODUCT_SUMMARY, BUILDING_BLOCKS } from "../src/lib/product";
import { layerZero } from "../src/lib/layer-zero";
import { openapi } from "../src/lib/openapi";

test("the primary product definition identifies reusable context and the Studio boundary", () => {
  assert.match(PRODUCT_DEFINITION, /reusable context for humans and AI/);
  assert.match(PRODUCT_SUMMARY, /Context Cloud Studio is the creation environment/);
  assert.deepEqual(BUILDING_BLOCKS.map(b => b.name), ["Context Cloud","Flow","Navigator","Swarm Protocol"]);
  assert.match(PRODUCT_SUMMARY, /public library demonstrates the architecture/);
  assert.match(PRODUCT_SUMMARY, /check evidence and request more/);
});
test("library agent discovery advertises the same definition while other profile guides stay independent", () => {
  const library = layerZero("library");
  assert.ok(library.product?.description.startsWith(PRODUCT_DEFINITION));
  assert.deepEqual(library.product?.building_blocks, BUILDING_BLOCKS);
  assert.equal(library.product?.overview, "/about");
  assert.equal(library.product?.how_it_works, "/how-it-works");
  for (const profile of ["publication", "store", "commerce-live"] as const) assert.equal(layerZero(profile).product, undefined);
  assert.ok(openapi("https://contextube.ai").info.description.startsWith(PRODUCT_DEFINITION));
});
test("public human and machine-facing entry points use the centralized description", () => {
  for (const file of ["src/app/page.tsx","src/app/about/page.tsx","src/app/how-it-works/page.tsx","src/app/for-agents/page.tsx","src/app/layout.tsx","src/app/llms.txt/route.ts","src/app/api/mcp/route.ts","src/app/.well-known/ai-plugin.json/route.ts"]) {
    const source = readFileSync(file, "utf8");
    assert.match(source, /PRODUCT_(?:DEFINITION|DESCRIPTION|SUMMARY|TITLE)/, file);
    assert.doesNotMatch(source, /No browsing, no hallucinating|takes exactly as much|take exactly as much|Structured Narratives for AI/, file);
  }
});
