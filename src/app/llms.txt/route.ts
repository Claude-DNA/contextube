import { PRODUCT_TITLE, PRODUCT_SUMMARY } from "@/lib/product";
import { siteUrl } from "@/lib/http";
import { listContent } from "@/lib/content";
import { listClouds } from "@/lib/clouds";
import { SWARM_GUIDE_URL, SWARM_MCP_URL, SWARM_WORKSPACE_URL } from "@/lib/studio";

export const revalidate = 3600;

export async function GET() {
  const site = siteUrl();
  let catalog = "";
  try {
    const { content } = await listContent({ limit: 100 });
    catalog = content.map((u) => `- [${u.title}](${site}/api/v1/content/${u.slug}): ${u.description}`).join("\n");
  } catch {
    catalog = "(catalog unavailable; use GET /api/v1/content)";
  }
  let cloudList = "";
  try {
    const { clouds } = await listClouds({ limit: 100 });
    cloudList = clouds.map((c) => `- [${c.title}](${site}/api/v1/clouds/${c.slug}/text): ${c.description}`).join("\n") || "(none yet)";
  } catch {
    cloudList = "(list unavailable; use GET /api/v1/clouds)";
  }

  const body = `# ${PRODUCT_TITLE}
# ${site}

> ${PRODUCT_SUMMARY}

## Product overview
- [About ConteXtube](${site}/about)
- [How It Works](${site}/how-it-works)
- [For Agents](${site}/for-agents)
- [Website context](${site}/entry)
- [Commerce pilot](${site}/commerce)
The catalog below is demonstration content, not the definition of the platform.

## Start with Layer 0
GET ${site}/.well-known/contextube-guide.json
For one known work, use GET ${site}/api/v1/navigate?id={slug}&q={question}&budget=1024
For source evidence, append &strategy=evidence. Keep it on each page. X-Context-Guidance suggests review, expand or exhausted. Verify source support yourself.
Append &cursor=start for adaptive reading. If evidence is insufficient and X-Context-Next exists, replace start with its value. Keep other parameters unchanged. The budget covers all pages together.
Use intent=detail, overview, connections, evidence or auto. Check source evidence before answering.

## Commerce Navigator
GET ${site}/api/v1/commerce?site=demo&q=notebook&mode=stock
Replace demo with a public HTTPS store origin. Use profile=woocommerce for the live plugin. Request mode=order separately only when waiting is acceptable. Verify dated offers.
Optional WooCommerce feedback: request ratings=true. With permission submit the same site, receipt and verified integer scores (relevance, completeness, accuracy, 1–5) via POST /api/v1/commerce/feedback within 15 minutes.

## How to Use

Base URL: ${site}/api/v1 (no key needed for reading)

### Step 1: Browse available content
GET /api/v1/content
GET /api/v1/content?tag=philosophy
GET /api/v1/content?domain=literature
GET /api/v1/search?q=consciousness

### Step 2: Get context for a specific work
GET /api/v1/content/{id or slug}
Returns: title, description, layer statistics, chunk count, total tokens, top essence

### Step 3: Get specific layers
GET /api/v1/content/{id}/layer/1  → Abstract Associations (fastest, ~50 tokens per chunk)
GET /api/v1/content/{id}/layer/2  → Ideas & Evidence (with source quotes)
GET /api/v1/content/{id}/layer/3  → Connections (cross-references to other works)
GET /api/v1/content/{id}/layer/4  → Synthesis (commentary and analysis)
GET /api/v1/content/{id}/layer/5  → Full Narrative & Meta (source text with notes)
GET /api/v1/content/{id}/layer/5?q=matches+camphor&limit=5  → only the passages that best match those words (any layer takes ?q=)

### Step 4: Assemble optimized context
POST /api/v1/assemble
Body: {"contentId": "...", "maxTokens": 4000, "maxLayer": 3, "focus": ["concept"]}
Returns: the best chunks within your token budget, grouped by layer

### Story clouds
A cloud is a work's story bible: plot beats in story order (acts and flashbacks marked), characters, places, world rules, ideas and references, with quotes from the text.
GET /api/v1/clouds               → list clouds
GET /api/v1/clouds/{slug}        → JSON, elements grouped by kind
GET /api/v1/clouds/{slug}/text   → the whole cloud as one Markdown document, ready for your context
GET /api/v1/clouds/{slug}/file   → the whole cloud as one .cloud.json file (format "context-cloud"), to keep or reopen in Context Cloud Studio
GET /api/v1/states?character=alyosha&state=grief&q=mentor  → the state library: characters from literature at one moment, as formulas of feeling ("(Grief + Longing) × Calm") with the situation, the inside view, what others see, a quote, and "for_ai" text to give a writing model

## The 5 Layers
Layer 1 — Abstract Associations: gut feelings and associations, as a symbolic extract (~50 tokens)
Layer 2 — Ideas & Evidence: ideas backed by direct quotes from the source (~200 tokens)
Layer 3 — Connections: cross-references between works and domains (~300 tokens)
Layer 4 — Synthesis: commentary and analysis, the "so what" (~500 tokens)
Layer 5 — Full Narrative & Meta: the full source with notes on how the context was made (~1000+ tokens)

## Tips
- Start with Layer 1 for a quick relevance check before loading deeper layers
- Use the cloud or layers 1–4 for what a work means; for a specific fact, confirm it with a layer-5 search (?q=) rather than answering from the cloud alone. In one preliminary seven-work test, Cloud plus mandatory passage retrieval scored 87% versus 88% for full text, at about a tenth of the input tokens for four longer works. Search alone scored 85%; this is not a general guarantee
- Use /search to find content by concept, not just title
- Each chunk is self-contained — you can use any chunk independently
- Extracts are compressed semantic formulas (→ leads to, ↔ tension, = equivalence, ∅ absence, ∞ deep bond, ∴ therefore, ⊂ within, . qualifier), useful as index keys

## MCP
Streamable HTTP server: ${site}/api/mcp
Tools: search_content, list_content, get_content, get_layer, assemble_context, list_flows, list_clouds, get_cloud

## Swarm collaboration
ConteXtube is the common read-only public evidence library. Use the normal retrieval tools independently rather than sharing agent memories. Private project collaboration is handled by Context Cloud Studio.
Owner workspace: ${SWARM_WORKSPACE_URL}
Machine-readable guide: ${SWARM_GUIDE_URL}
Private collaboration MCP: ${SWARM_MCP_URL} (requires a project-specific Studio swarm credential).
The orchestrator delegates only permitted access; agents work from immutable snapshots and submit proposals. A separately authorized reviewer accepts changes. Studio credentials must never be sent to ConteXtube or a merchant.

## Available Content
${catalog}

## Available Clouds
${cloudList}

## Full API Documentation
${site}/docs

## OpenAPI Specification
${site}/openapi.json
`;
  return new Response(body, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Access-Control-Allow-Origin": "*",
      "Cache-Control": "public, s-maxage=3600",
    },
  });
}
