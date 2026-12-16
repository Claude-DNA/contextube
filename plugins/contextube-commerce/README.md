# Contextube Commerce for WooCommerce • 0.1.0 pilot

Publish the store's selected products directly from WooCommerce. No Contextube account, external AI call, payment integration or customer profile is required. Test on a staging copy before public use. This release targets ordinary public stores with simple and variable products, the classic product editor, PHP 8.1 or newer, and an active WooCommerce installation.

## Installation

1. In WordPress, open Plugins → Add New Plugin → Upload Plugin. Choose the ZIP, install and activate. No products are shared yet.
2. Edit one public product in the classic editor. Find **Contextube Commerce**, check the publication box, and enter any known aliases, fulfillment, terms, use cases and reference notes. Update the product. Only approve public information you have permission to share, including all public variations and their SKUs.
3. In WooCommerce → Contextube, enable the catalog and optionally enable ratings. Save. Use the links on that page to check the guide, stock and order lists while signed out.
4. Exclude the Contextube REST routes from full-page and CDN caching. Changes to the live WooCommerce inventory should appear on the next uncached read. To stop publication, turn the catalog off. Uncheck individual products to remove them. Clear any external caches after changing publication settings.

The plugin exposes public information. Leave it off on private, membership or wholesale stores until access rules and custom pricing have been reviewed. It does not automatically detect third-party visibility, reservation, delivery date, multilingual, tax, or pre-order extensions. Storefront prices can depend on visitor location. Verify shipping and final totals directly with the merchant.

## Agent discovery and examples

An HTML link with rel="https://contextube.ai/commerce" advertises the store's guide. Clients must support this convention or be given the guide URL. With pretty permalinks the default base is /wp-json/contextube/v1/. Use the actual admin links on other installations. All retrieval calls use GET.

- guide returns Layer 0 instructions and the endpoints.
- catalog?mode=stock&q=canvas&max_price=80&limit=5 returns compact names, SKUs if present, variation attributes and stock codes. Search uses all words. Default is stock only. For pending inventory use mode=order. For both use mode=all.
- Continue with after set to next and repeat the same filters until next is null. Each call checks at most 100 approved records. A sparse result can have an empty page and still have a next cursor.
- layers?ids=12,34&layers=2,4 returns just the requested layers. Replace example IDs with returned catalog IDs. Read up to ten items in one request, or one when requesting L5. Rejected or unavailable products are omitted.
- layers?ids=12&layers=5 returns the full description and merchant-supplied technical or historical notes. The plugin never invents missing details.

The live profile is contextube-commerce-live/1. L1 covers names, aliases and variants. L2 covers price, sale status, stock and terms. L3 explains the item and specifications. L4 describes uses, suitability and limitations. L5 carries reference material. This is a live REST profile separate from the static publication package. No external registry submission or guaranteed AI indexing occurs.

S means stocked, O means WooCommerce backorder. T, M and P are merchant overrides for incoming, made-to-order and preorder products. The override applies to every eligible variation of that parent. Only purchasable products appear. Out-of-stock products without an available offer stay out of both lists. A stocked item still needs a delivery check.

## Ratings and privacy

When enabled, POST application/json to feedback using a catalog receipt within 15 minutes. For example, send {"receipt":"RECEIPT_FROM_CATALOG","relevance":5,"completeness":4}. Optional accuracy also uses integers 1–5. Omit unknown scores. Only one report per signed receipt is accepted. Extra fields are rejected.

The store records a receipt digest, time and scores for 30 days, with daily WordPress cron cleanup. Rate limiting uses a short-lived keyed digest of the client address and time bucket. Normal host logs may retain request data. No customer conversation, free-text review or raw client address is stored by the plugin. A receipt demonstrates a catalog request, not verified identity or a purchase. Ratings are unaudited and can be biased. Use them for diagnostics only. Deactivation preserves settings and stops cleanup. Remove retained data separately if needed.
