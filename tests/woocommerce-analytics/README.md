# Disposable integration fixture

Use a fresh WordPress Playground instance only. This fixture changes plugin settings, creates a product and rating, and expires the test database's field counts. Never mount an existing store or a production database.

Run WP Playground CLI 3.1.71 with run-blueprint, PHP 8.3 and the included blueprint.json. Mount a disposable writable copy of this test folder at /qa. Mount the three extracted plugin folders under /wordpress/wp-content/plugins using their original directory names. The tested versions were WordPress 7.2, WooCommerce 11.3.2, Contextube Commerce 0.1.0 at commit 8f43504bb81d7129acbf0b24a28fbe3a4747eabd and the current analytics ZIP.

Expect twelve passes in /qa/report.txt and an export.json readable in Merchant Analytics. The separate JSON fixture for the TypeScript tests comes from the same layer and rating scenario with product ID 11.
