# WooCommerce integration fixture

Use only a fresh, disposable offline WordPress Playground installation. This fixture adds sample products, changes settings and records a sample review. Use @wp-playground/cli 3.1.71 with PHP 8.3 and mount this folder at /qa, the WooCommerce plugin at /wordpress/wp-content/plugins/woocommerce and plugins/contextube-commerce at /wordpress/wp-content/plugins/contextube-commerce. Run the supplied blueprint and check /qa/report.txt for DONE and no FAIL. Do not include the fixture in the installable ZIP.

To refresh the archive from the project root, run
`(cd plugins && zip -X -r ../public/contextube-commerce.zip contextube-commerce)`.
