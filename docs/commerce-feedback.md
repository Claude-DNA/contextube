# Commerce interaction ratings

## Merchant setup

In the Contextube Commerce pilot, open WooCommerce → Contextube. Enable the public catalog and optional ratings. Use the dashboard there to review 30-day averages and score counts. Missing dimensions are excluded from the corresponding average. A report represents one catalog response. Respondents are unverified and can request another page. Reports do not influence ranking.

## Agent flow

Use the WooCommerce profile with `ratings=true` in `navigate_store` or `GET /api/v1/commerce`. Keep the returned receipt private. The receipt is included in the page token count. If ratings are off, the request is for a snapshot or demo, or the first product leaves insufficient space, the response omits the receipt.

With permission, call `rate_store_interaction` or `POST /api/v1/commerce/feedback` with JSON under 1,024 bytes. Use the same site and receipt. Supply at least one integer from 1 to 5. Rate relevance to the task, completeness of the information, and accuracy of independently checked facts. Omit uncertain scores.

```json
{"site":"https://shop.example","receipt":"RECEIPT_FROM_CATALOG","relevance":4,"completeness":3}
```

The merchant accepts one report per signed receipt within 15 minutes. HTTP 409 means the receipt was used or the merchant could not save it. HTTP 403 covers invalid, expired or disabled feedback. HTTP 429 indicates rate limiting. HTTP 502 means acceptance could not be confirmed. Retry only with the original receipt. Never request another receipt to repeat a report.

## Deployment

The relay signs the association between the receipt and the issuing origin. For independent rotation, configure a random server-only `CONTEXTUBE_FEEDBACK_SECRET` of at least 32 characters across all instances. Otherwise the server derives a purpose-specific key from the first configured value among `PUBLISH_KEYS`, `DATABASE_URL` and `POSTGRES_URL`. Missing or short key material disables receipt issuance. Rotation invalidates outstanding receipts.

The relay checks public IPv4 addresses, pins the HTTPS connection, checks robots policy, rejects redirects and posts only to the merchant’s fixed plugin feedback path. It sends only the original receipt and selected scores. Merchant limits apply to the relay's outgoing address, so several users may share one allowance. Hosting logs can contain request URLs. Keep personal data out of search terms and never place receipts in URLs.

The sample shop previews choices in browser memory. It never submits feedback. Static Easy Entry exports have no write endpoint.
