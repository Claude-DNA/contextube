import { test } from "node:test";
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { unzipSync, strFromU8 } from "fflate";
import { scan, publicAddress, scopeFor, extract } from "../src/lib/entry-scan";
import { draft, buildPackage, archive } from "../src/lib/entry-package";
import { validateContextPackage } from "../src/lib/context-package";
const scope = {
  website: "https://example.com/",
  all: true,
  include: [],
  exclude: ["/hidden"],
  authorized: true as const,
};
const html =
  '<html lang="en"><head><title>Sample</title></head><body><main><h1>One</h1><p>This is a public test article containing enough material for review.</p><script>secret</script><form>secret</form></main><nav><a href="/b">B</a><a href="/hidden">Hidden</a><a href="/denied">Denied</a><a href="https://other.example/">Away</a><a href="/go">Jump</a></nav></body></html>';
test("scope and public destinations", () => {
  for (const ip of [
    "10.0.0.1",
    "127.0.0.1",
    "169.254.169.254",
    "::1",
    "192.168.2.1",
    "100.64.0.1",
    "168.63.129.16",
    "0.0.0.0",
  ])
    assert.equal(publicAddress(ip), false);
  assert(publicAddress("1.1.1.1"));
  for (const website of [
    "http://example.com",
    "https://localhost",
    "https://example.com:4000",
    "https://user@example.com",
    "https://127.0.0.1",
  ])
    assert.throws(() => scopeFor({ ...scope, website }));
  const { eligible } = scopeFor({
    ...scope,
    all: false,
    include: ["/blog"],
    exclude: ["/blog/private-post"],
  });
  for (const path of [
    "/blogs",
    "/blog/%70rivate-post",
    "/blog/%2Fhidden",
    "/blog?q=1",
    "/blog/admin",
    "//other.example/blog",
  ])
    assert(!eligible(new URL(path, scope.website)));
  assert(eligible(new URL("/blog/article", scope.website)));
  assert.equal(
    extract(
      '<meta name="robots" content="noindex">' + html,
      new URL(scope.website),
    ),
    null,
  );
});
test("scan, review, validate and export only selected items", async () => {
  const calls: string[] = [];
  const data = await scan(
    scope,
    async (url, robots) => {
      calls.push(url.href);
      if (robots)
        return { status: 200, body: "User-agent: *\nDisallow: /denied" };
      if (url.pathname === "/go")
        return {
          status: 302,
          location: "https://elsewhere.example/",
          body: "",
        };
      return { status: 200, body: html };
    },
    new AbortController().signal,
  );
  assert.deepEqual(
    calls,
    ["robots.txt", "", "b", "go"].map((p) => scope.website + p),
  );
  assert.equal(data.pages.length, 2);
  assert(!data.pages[0].body.includes("secret"));
  if (process.env.ENTRY_FIXTURE)
    writeFileSync(process.env.ENTRY_FIXTURE, JSON.stringify(data));
  const rows = data.pages.map(draft);
  rows[1].selected = false;
  rows[0].layers[3] = "Publisher synthesis";
  const pkg = await buildPackage(rows, "Example");
  assert.deepEqual(validateContextPackage(pkg), { valid: true, itemCount: 1 });
  const files = unzipSync(archive(pkg));
  const path = pkg.index.items[0].path.slice(1);
  assert.deepEqual(Object.keys(files).sort(), [
    ".well-known/contextube-guide.json",
    ".well-known/contextube.json",
    "context/index.json",
    path,
    ...[1,2,3,4,5].map(n=>"context/layers/"+pkg.items[0].id+"/"+n+".json"),
  ]);
  const read=(key:string)=>JSON.parse(strFromU8(files[key]));
  assert.equal(read(".well-known/contextube-guide.json").profile,"publication");
  assert.equal(read("context/layers/"+pkg.items[0].id+"/4.json").chunks[0].text,"Publisher synthesis");
  assert.deepEqual(JSON.parse(strFromU8(files[path])), pkg.items[0]);
  rows[0].quote = "This was never on the page";
  await assert.rejects(buildPackage(rows, "Example"), /exact quote/);
});
