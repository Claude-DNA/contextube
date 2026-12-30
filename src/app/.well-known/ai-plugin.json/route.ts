import { PRODUCT_DESCRIPTION, PRODUCT_SUMMARY } from "@/lib/product";
import { NextResponse } from "next/server";
import { siteUrl } from "@/lib/http";

export const dynamic = "force-static";

export function GET() {
  const site = siteUrl();
  return NextResponse.json(
    {
      schema_version: "v1",
      name_for_human: "ConteXtube",
      name_for_model: "contextube",
      description_for_human: PRODUCT_DESCRIPTION,
      description_for_model:
        PRODUCT_SUMMARY + " Start with GET /api/v1/guide, /api/v1/search?q= and /api/v1/navigate for focused evidence; verify the source.",
      auth: { type: "none" },
      api: { type: "openapi", url: `${site}/openapi.json` },
      logo_url: `${site}/icon.svg`,
      contact_email: "hello@contextube.ai",
      legal_info_url: `${site}/terms`,
    },
    { headers: { "Access-Control-Allow-Origin": "*" } },
  );
}
