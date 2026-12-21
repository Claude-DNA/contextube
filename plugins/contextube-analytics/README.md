# Contextube Merchant Analytics pilot

Use a staging store with WooCommerce and Contextube Commerce 0.1.0. Activate this separate add-on, open WooCommerce → Merchant Analytics, enable counts and save. Enable the public catalog in the base plugin and exclude its REST endpoints from caching. Ratings remain a separate opt-in in WooCommerce → Contextube.

The add-on counts fields in successful product layer responses. A request for layer 2 counts one check each for delivery, returns and warranty per product. No other layer is inferred. Repeated or automated reads can inflate counts. A blank field does not prove a shopper wanted it. The report cannot identify individual shoppers, agents or lost sales.

The store holds daily aggregate counts by product ID and field. Daily WordPress cron removes older rows outside the most recent 30 UTC dates. Deactivation stops cleanup and preserves the table. Exports include up to 5,000 product-field pairs ranked by missing count and store-wide rating sums and counts for the same window. Keep exports private. No external network calls are made by this add-on.

Open the downloaded JSON at https://contextube.ai/commerce/analytics for a local review. Check whether a field applies and verify its value before editing a product.

## Review approved edits in version 0.2.0

Download a fresh analytics report after updating. A random store identifier keeps unrelated product lists separate. The identifier does not authenticate an import. Only use files you trust. In Merchant Analytics, paste verified product facts, review the selected sentences and explicitly approve edits. Download the approved edits JSON. In each matching classic product editor, open Contextube · Review approved edits and choose the file. Click Apply to draft for each desired empty Contextube field. Check the result before updating the product. Nothing is saved by the importer itself.

Review core WooCommerce attributes, descriptions and SKUs manually. For variation-specific changes, verify scope independently. The importer never applies variation IDs to a parent. A store cloned from a backup may share the same identifier. Verify the product ID and content before applying.
