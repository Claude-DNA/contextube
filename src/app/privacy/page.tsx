import type { Metadata } from "next";
import { Page } from "@/components/Page";

export const metadata: Metadata = { title: "Privacy" };

export default function Privacy() {
  return (
    <Page title="Privacy" lead="ConteXtube has no accounts and sets no tracking cookies.">
      <div className="space-y-4 text-gray-300 leading-relaxed">
        <p>
          To keep the service running and to limit abuse, our hosting provider records standard request logs, including IP addresses, for a short
          period. We use IP addresses only to apply rate limits. We do not sell or share them.
        </p>
        <p>
          Works in the library are published deliberately by their creators and are public. Text sent to the API, such as search queries and focus
          terms, is used to answer the request and is not stored with your identity.
        </p>
        <p>Commerce Navigator sends live catalog keywords to the selected WooCommerce store. Optional ratings send that store a receipt and the scores you choose. The feedback request excludes your search terms and personal details. Contextube does not maintain a ratings database. The pilot plugin stores a receipt hash, submission time and scores with a scheduled 30-day cleanup. The demo previews feedback locally.</p>
        <p>Merchant Analytics reads imported JSON locally in your browser. Catalog Optimizer matches source text locally. Choosing Draft with Studio AI shares only the selected product ID and source box with Studio. You decide there whether to send that text to an AI provider. The optional WooCommerce add-on stores daily field counts by product ID on the merchant’s site. Its scheduled cleanup covers 30 UTC dates. Counts contain no request text or visitor identifiers.</p>
        <p>Questions: <a href="mailto:hello@contextube.ai" className="text-blue-400 hover:underline">hello@contextube.ai</a>.</p>
      </div>
    </Page>
  );
}
