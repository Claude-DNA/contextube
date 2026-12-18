import { layerZero } from "@/lib/layer-zero";
export const dynamic = "force-static";
export function GET() {
  return Response.json(layerZero("library"));
}
