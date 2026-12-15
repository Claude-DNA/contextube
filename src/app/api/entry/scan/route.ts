import { pinnedReader, scan, scopeFor, scopeSchema } from "@/lib/entry-scan";

export const runtime = "nodejs";
const recent = new Map<string, number>();
let active = 0;
export async function POST(req: Request) {
  const reply = (data: unknown, status = 200) =>
    Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
  const origin = req.headers.get("origin");
  const host = req.headers.get("host");
  if (
    !host ||
    (origin !== "https://" + host && origin !== "http://" + host) ||
    !req.headers.get("content-type")?.startsWith("application/json")
  )
    return reply({ error: "Use the Entry form." }, 403);
  if (Number(req.headers.get("content-length") ?? 0) > 16000)
    return reply({ error: "Shorten your scope." }, 413);
  try {
    const reader = req.body?.getReader();
    if (!reader) throw Error("Missing scope");
    const chunks: Buffer[] = [];
    let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 16000) {
        await reader.cancel();
        return reply({ error: "Shorten your scope." }, 413);
      }
      chunks.push(Buffer.from(value));
    }
    const scope = scopeSchema.parse(
      JSON.parse(Buffer.concat(chunks).toString()),
    );
    const { site } = scopeFor(scope);
    const now = Date.now();
    for (const [host, until] of recent) if (until <= now) recent.delete(host);
    if (active >= 3 || recent.size >= 100 || recent.has(site.hostname))
      return reply(
        { error: "Please wait 20 seconds before scanning again." },
        429,
      );
    recent.set(site.hostname, now + 20000);
    active++;
    try {
      const signal = AbortSignal.any([req.signal, AbortSignal.timeout(18000)]);
      const read = await pinnedReader(site.hostname, signal);
      return reply(await scan(scope, read, signal));
    } finally {
      active--;
    }
  } catch {
    return reply(
      {
        error:
          "Check the public HTTPS domain, paths and robots.txt. Use the final hostname without redirects or query parameters.",
      },
      400,
    );
  }
}
