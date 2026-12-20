# Contextube Merchant Analytics pilot

Use a staging store with WooCommerce and Contextube Commerce 0.1.0. Activate this separate add-on, open WooCommerce → Merchant Analytics, enable counts and save. Enable the public catalog in the base plugin and exclude its REST endpoints from caching. Ratings remain a separate opt-in in WooCommerce → Contextube.

The add-on counts fields in successful product layer responses. A request for layer 2 counts one check each for delivery, returns and warranty per product. No other layer is inferred. Repeated or automated reads can inflate counts. A blank field does not prove a shopper wanted it. The report cannot identify individual shoppers, agents or lost sales.

The store holds daily aggregate counts by product ID and field. Daily WordPress cron removes older rows outside the most recent 30 UTC dates. Deactivation stops cleanup and preserves the table. Exports include up to 5,000 product-field pairs ranked by missing count and store-wide rating sums and counts for the same window. Keep exports private. No external network calls are made by this add-on.

Open the downloaded JSON at https://contextube.ai/commerce/analytics for a local review. Check whether a field applies and verify its value before editing a product.
