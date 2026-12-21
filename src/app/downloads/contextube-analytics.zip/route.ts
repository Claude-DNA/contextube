import { readFileSync } from "node:fs";
import { zipSync } from "fflate";
export const dynamic = "force-static";
export function GET() {
  const files = {
    "contextube-analytics/optimizer.js": readFileSync(
      "plugins/contextube-analytics/optimizer.js",
    ),
    "contextube-analytics/contextube-analytics.php": readFileSync(
      "plugins/contextube-analytics/contextube-analytics.php",
    ),
    "contextube-analytics/README.md": readFileSync(
      "plugins/contextube-analytics/README.md",
    ),
  };
  return new Response(new Uint8Array(zipSync(files)), {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": 'attachment; filename="contextube-analytics.zip"',
    },
  });
}
