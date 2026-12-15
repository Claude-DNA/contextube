# Context Package v1 — implementation preview

All files remain on publisher infrastructure. No registration or remote fetching is implemented yet.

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
