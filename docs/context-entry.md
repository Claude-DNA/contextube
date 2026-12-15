# Context Entry — milestone 1

Entry offers three paths: Easy Entry (URL to downloadable package), VibeCode (download a scoped coding-agent prompt), and CMS plugin. All publish to publisher-owned infrastructure. No permanent central copies of website context.

## Scope
Explicit inclusion rules (same-origin URL paths or sections), exclusions taking precedence, and explicit opt-in for future content. Default to selected content, not entire site. Owners confirm rights and review the selected inventory before generation. Never include private pages, credentials, or unrelated content.

## Existing contracts
Use src/lib/layers.ts and src/lib/validate.ts as canonical references. Preserve chunk fields, source evidence, symbolic extracts and rights restrictions. Existing publish API is not a distributed registration API; do not use it to upload external site content automatically. Existing Flows need an external-source adapter, coordinated with Studio.

## Proposed static package (not yet a supported network protocol)
A versioned manifest, index of canonical source URLs and item file paths, and item JSON using the existing publish input shape. Publisher deploys files; registry later validates them and stores references. Finalize manifest and resolver together before claiming compatibility. Do not overwrite existing llms.txt.

## Delivery sequence
1. Entry navigation and scoped downloadable prompt.
2. Manifest contract, validation fixtures and resolver.
3. Bounded website discovery, rights confirmation, generation jobs and temporary ZIP delivery.
4. Registration and external Flow references.
5. CMS plugin and incremental updates.

Security: block private/reserved network destinations and unsafe redirects; enforce crawl limits, rights and budgets; treat source text as untrusted data. Expire temporary packages. No automatic publication or deployment without owner approval.
