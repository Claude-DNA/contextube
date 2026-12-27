import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { canModifyPublication } from "../src/lib/publish-access";
import { publishSchema, cloudSchema } from "../src/lib/validate";
import { publishContent, getContent, getLayer, getFlow, unpublishContent, SlugTakenError } from "../src/lib/content";
import { publishCloud, getCloud, unpublishCloud } from "../src/lib/clouds";
import { pool, query } from "../src/lib/db";
import { intParam } from "../src/lib/http";
import { NextRequest } from "next/server";
import { GET as exportCloudFile } from "../src/app/api/v1/clouds/[slug]/file/route";

test("publisher and shared-owner checks fail closed while editors retain access", () => {
  const row = { published_by: "publisher-a", owner: "account-a" };
  assert.equal(canModifyPublication(row, "publisher-b", "account-a"), false);
  assert.equal(canModifyPublication(row, "publisher-a", "account-b"), false);
  assert.equal(canModifyPublication(row, "publisher-a"), false);
  assert.equal(canModifyPublication(row, "publisher-a", "account-a"), true);
  assert.equal(canModifyPublication({ published_by: "publisher-a", owner: null }, "publisher-a"), true);
  assert.equal(canModifyPublication({ published_by: "publisher-a", owner: null }, "publisher-a", "account-a"), false);
  assert.equal(canModifyPublication({ published_by: null, owner: null }, "publisher-a"), false);
  const previous = process.env.PUBLISH_EDITORS;
  try {
    process.env.PUBLISH_EDITORS = "qa-editor";
    assert.equal(canModifyPublication(row, "qa-editor"), true);
    assert.equal(canModifyPublication(row, ""), false);
  } finally {
    if (previous === undefined) delete process.env.PUBLISH_EDITORS;
    else process.env.PUBLISH_EDITORS = previous;
  }
});

test("copyrighted omitted L5 type defaults to narrative, and invalid cloud kinds are rejected", () => {
  const content = { title: "A sample", rights: "copyrighted", chunks: [{layer: 5, text: "Fictional source"}] };
  assert.equal(publishSchema.safeParse(content).success, false);
  assert.equal(publishSchema.safeParse({ ...content, chunks: [{ ...content.chunks[0], type: "meta" }] }).success, true);
  assert.equal(publishSchema.safeParse({ ...content, rights: "own" }).success, true);
  assert.equal(publishSchema.safeParse({ title: "Missing evidence", chunks: [{layer: 2, text: "Unverified"}] }).success, false);
  for (const kind of ["__proto__", "constructor", "unknown"]) {
    assert.equal(cloudSchema.safeParse({ title: "Sample", elements: [{ kind, title: "Element" }] }).success, false);
  }
  assert.equal(cloudSchema.parse({ title: "Sample", elements: [{kind: "arc", title: "Element"}] }).elements[0].kind, "plot");
});
test("pagination parser rejects values outside safe integer range", () => {
  assert.equal(intParam("9007199254740992", 0), 0);
  assert.equal(intParam("10", 0), 10);
});

const url = process.env.QA_PUBLICATION_DATABASE_URL;
const local = url && /^postgres(?:ql)?:\/\/[^@]+@(?:127\.0\.0\.1|localhost):\d+\//.test(url) && process.env.DATABASE_URL === url;
after(async () => { if (local) await pool().end(); });
test("local database: simultaneous writers, ownership, publication and hidden draft lifecycle", {
  skip: !local && "Set QA_PUBLICATION_DATABASE_URL and DATABASE_URL to the same disposable loopback database",
}, async () => {
  const slug = "qa-publication-" + randomUUID();
  const previous = process.env.PUBLISH_EDITORS;
  process.env.PUBLISH_EDITORS = "qa-editor";
  const mkWork = (owner: string, title: string) => publishSchema.parse({
    slug, title, owner, chunks: [{layer: 1, text: "A compact essence"}, {layer: 2, text: "Evidence", source_quote: "A quoted event"}, {layer: 5, text: "A fictional text used by QA."}],
  });
  const mkCloud = (owner: string, title: string) => cloudSchema.parse({
    slug, title, owner, cover: {url: "https://example.com/cover.jpg", alt: "Cover", credit: "Artist", source: "https://example.com/license"}, elements: [{kind: "arc", title: "First beat", text: "Fictional contents.", image: {url: "https://example.com/beat.jpg", alt: "Beat", credit: "Artist", source: "https://example.com/image-license"}}, {kind: "characters", title: "Test character"}],
  });
  try {
    const workResults = await Promise.allSettled([
      publishContent(mkWork("a", "Writer A"), "qa-shared-publisher"),
      publishContent(mkWork("b", "Writer B"), "qa-shared-publisher"),
    ]);
    assert.equal(workResults.filter(r => r.status === "fulfilled").length, 1);
    const rejected = workResults.find(r => r.status === "rejected");
    assert.ok(rejected?.reason instanceof SlugTakenError);
    const winner = workResults[0].status === "fulfilled" ? "a" : "b";
    const loser = winner === "a" ? "b" : "a";
    const initial = await getContent(slug);
    assert.equal(initial?.title, winner === "a" ? "Writer A" : "Writer B");
    assert.equal((await getLayer(slug, 2))?.chunks[0].source_quote, "A quoted event");
    assert.equal(await unpublishContent(slug, "qa-other", winner), "forbidden");
    assert.equal(await unpublishContent(slug, "qa-shared-publisher", loser), "forbidden");
    assert.equal(await unpublishContent(slug, "qa-shared-publisher"), "forbidden");
    assert.equal((await getContent(slug))?.id, initial?.id);
    assert.equal(await unpublishContent(slug, "qa-shared-publisher", winner), "ok");
    assert.equal(await getContent(slug), null);
    await publishContent(mkWork(winner, "Restored"), "qa-shared-publisher");
    assert.equal((await getContent(slug))?.title, "Restored");
    assert.equal(await unpublishContent(slug, "qa-editor"), "ok");
    assert.equal(await unpublishContent(slug + "-missing", "qa-editor"), "not_found");

    const cloudResults = await Promise.allSettled([
      publishCloud(mkCloud("a", "Cloud A"), "qa-shared-publisher"),
      publishCloud(mkCloud("b", "Cloud B"), "qa-shared-publisher"),
    ]);
    assert.equal(cloudResults.filter(r => r.status === "fulfilled").length, 1);
    assert.ok(cloudResults.find(r => r.status === "rejected")?.reason instanceof SlugTakenError);
    const cloudWinner = cloudResults[0].status === "fulfilled" ? "a" : "b";
    const cloudLoser = cloudWinner === "a" ? "b" : "a";
    assert.equal((await getCloud(slug))?.title, cloudWinner === "a" ? "Cloud A" : "Cloud B");
    assert.equal((await getCloud(slug))?.elements.plot[0].position, 0);
    const exported = await exportCloudFile(new NextRequest("http://localhost/api/v1/clouds/" + slug + "/file?download=0"), {params: Promise.resolve({slug})});
    assert.equal(exported.status, 200);
    const file = await exported.json();
    assert.equal(file.cloud.cover.source, "https://example.com/license");
    assert.equal(file.elements[0].image.source, "https://example.com/image-license");
    assert.equal(await unpublishCloud(slug, "qa-other", cloudWinner), "forbidden");
    assert.equal(await unpublishCloud(slug, "qa-shared-publisher", cloudLoser), "forbidden");
    assert.equal(await unpublishCloud(slug, "qa-shared-publisher", cloudWinner), "ok");
    assert.equal(await getCloud(slug), null);
    await publishCloud(mkCloud(cloudWinner, "Restored cloud"), "qa-shared-publisher");
    assert.equal((await getCloud(slug))?.title, "Restored cloud");
    assert.equal(await unpublishCloud(slug, "qa-editor"), "ok");
  } finally {
    await query("DELETE FROM content_units WHERE slug = $1", [slug]);
    await query("DELETE FROM clouds WHERE slug = $1", [slug]);
    if (previous === undefined) delete process.env.PUBLISH_EDITORS;
    else process.env.PUBLISH_EDITORS = previous;
  }
});

test("local database: flow collisions isolate different owners, protect metadata, and preserve legacy links", {
  skip: !local && "Set QA_PUBLICATION_DATABASE_URL and DATABASE_URL to the same disposable loopback database",
}, async () => {
  const base = "qa-flow-" + randomUUID();
  const keys = ["a-work","b-cloud","b-work","legacy","legacy-studio","legacy-second","legacy-new"].map(k=>base+"-"+k);
  const flowSlugs = new Set<string>([base, base+"-legacy"]);
  const previous = process.env.PUBLISH_EDITORS;
  process.env.PUBLISH_EDITORS = "qa-editor";
  const mkWork = (slug: string, owner: string | undefined, title: string, flow = base, name = title) => publishSchema.parse({
    slug, title, owner, flow, flow_name: name, creator_name: name, chunks: [{layer: 1, text: "Essence"}],
  });
  const mkCloud = (slug: string, owner: string, title: string) => cloudSchema.parse({
    slug, title, owner, flow: base, flow_name: title, creator_name: title, elements: [{kind: "arc", title: "Beat"}],
  });
  try {
    const a = await publishContent(mkWork(keys[0], "a", "Writer A"), "qa-shared-publisher");
    assert.equal(a.flow_slug, base);
    const b = await publishCloud(mkCloud(keys[1], "b", "Writer B"), "qa-shared-publisher");
    assert.ok(b.flow_slug && b.flow_slug !== base);
    flowSlugs.add(b.flow_slug);
    assert.equal((await getFlow(base))?.creator_name, "Writer A");
    assert.equal((await getFlow(b.flow_slug))?.creator_name, "Writer B");
    assert.equal((await getCloud(keys[1]))?.flow_slug, b.flow_slug);
    const b2 = await publishContent(mkWork(keys[2], "b", "Writer B new work", base, "Writer B"), "qa-shared-publisher");
    assert.equal(b2.flow_slug, b.flow_slug);
    assert.equal((await getContent(keys[2]))?.flow_slug, b.flow_slug);
    const a2 = await publishContent(mkWork(keys[0], "a", "Writer A updated"), "qa-shared-publisher");
    assert.equal(a2.flow_slug, base);
    assert.equal((await getFlow(base))?.creator_name, "Writer A updated");

    // Existing editor-published author flows retain their public slug; unknown Studio
    // owners receive a separate flow instead of rewriting or attaching to it.
    const legacy = await publishContent(mkWork(keys[3], undefined, "Legacy author", base+"-legacy"), "qa-editor");
    const studio = await publishContent(mkWork(keys[4], "studio-account", "Studio author", base+"-legacy"), "qa-shared-publisher");
    assert.ok(studio.flow_slug && studio.flow_slug !== legacy.flow_slug);
    flowSlugs.add(studio.flow_slug);
    assert.equal((await getFlow(base+"-legacy"))?.creator_name, "Legacy author");
    const studioSecond = await publishContent(mkWork(keys[5], "studio-account", "Second studio work", base+"-legacy"), "qa-shared-publisher");
    assert.equal(studioSecond.flow_slug, studio.flow_slug);
    // Simulate a work already published into a mixed legacy flow before the fix.
    const legacyFlowId = (await getFlow(base+"-legacy"))!.id;
    await query("UPDATE content_units SET flow_id=$1 WHERE slug=$2", [legacyFlowId, keys[4]]);
    const updated = await publishContent(mkWork(keys[4], "studio-account", "Studio revised", base+"-legacy"), "qa-shared-publisher");
    assert.equal(updated.flow_slug, base+"-legacy");
    assert.equal((await getFlow(base+"-legacy"))?.creator_name, "Legacy author");
    const newStudio = await publishContent(mkWork(keys[6], "studio-account", "New studio work", base+"-legacy"), "qa-shared-publisher");
    assert.ok(newStudio.flow_slug && newStudio.flow_slug !== base+"-legacy");
    flowSlugs.add(newStudio.flow_slug);
    assert.equal((await getFlow(base+"-legacy"))?.creator_name, "Legacy author");
  } finally {
    await query("DELETE FROM content_units WHERE slug = ANY($1::text[])", [keys]);
    await query("DELETE FROM clouds WHERE slug = ANY($1::text[])", [keys]);
    await query("DELETE FROM flows WHERE slug = ANY($1::text[])", [[...flowSlugs]]);
    if (previous === undefined) delete process.env.PUBLISH_EDITORS;
    else process.env.PUBLISH_EDITORS = previous;
  }
});
