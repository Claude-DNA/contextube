# Context Package v1 — implementation preview

All files remain on publisher infrastructure. Easy Entry reads public HTML to prepare drafts. Registration and remote package resolution remain separate.

## Layout
- /.well-known/contextube.json — manifest
- /context/index.json — index
- /context/items/{id}.json — one item per approved publication

Manifest: {"protocol":"contextube","version":"1.0","website":"https://example.com/","title":"Example","index":"/context/index.json","updated_at":"2026-12-15T00:00:00Z"}

Index: {"items":[{"id":"welcome","title":"Welcome","source_url":"https://example.com/welcome","path":"/context/items/welcome.json"}]}

Item: {"id":"welcome","source_url":"https://example.com/welcome","content":{...existing publishSchema fields...}}

The content object uses src/lib/validate.ts. All five layers are required, with source evidence for L2 and copyright restrictions inherited from the existing schema. IDs and source URLs must be unique; index and item metadata must match. Only approved public items belong in this version. HTTPS and same-origin canonical source URLs are required. No arbitrary item paths or cross-origin references for retrieval. Conceptual links inside content are not retrieval instructions.

For local validation, assemble a JSON object with manifest, index, and items (array of item objects). The validator checks structure, not authenticity, factual accuracy, rights ownership, or whether URLs are reachable. Do not upload private material. A future resolver must enforce public network destinations, DNS and redirect safety, byte limits and timeouts. Registry verification and Studio Flow integration are separate milestones.

The v1 label identifies this proposed wire format, not a guarantee of production network support.

## Easy Entry preview

Use /entry with a final public HTTPS URL. Include and exclude rules match whole paths and their descendants. Exclusions win. Use a separate scan for each hostname. The first ten page requests share an 18-second budget including robots.txt. Scope, robots rules, canonical tags, page size, timeouts and unsupported formats can reduce coverage. Use narrower paths to reach other sections. The reader needs a public IPv4 address, uncompressed UTF-8 HTML under 1 MB and a readable robots.txt or a 404/410. It never signs in or runs site JavaScript. Rate limits are per running server instance.

Review title, rights, quote and all five layers. The initial drafts use excerpts, links and metadata from up to 24,000 characters per page. Replace suggestions with editorial interpretation where needed. The fifth layer contains source notes. Only selected items are exported. Removing an item does not remove editorial references in other drafts.

Download and unpack the ZIP into the site's static root. Preserve .well-known and check for conflicts. Keep the separate validation JSON local. Verify the manifest, index and item URLs after deploying. Scans do not publish or schedule future updates.

For the synthetic round-trip tests, run `npx tsx --test tests/entry.test.ts` after installing dependencies.
