import { productFrom, type PageSignals } from "./commerce";
import { resolve4 } from "node:dns/promises";
import { request } from "node:https";
import ipaddr from "ipaddr.js";
import robotsParser from "robots-parser";
import { parse, type DefaultTreeAdapterMap } from "parse5";
import { z } from "zod";

const paths = z.array(z.string().max(512).startsWith("/")).max(50);
export const scopeSchema = z.object({
  website: z.string().max(1500),
  include: paths,
  exclude: paths,
  all: z.boolean(),
  authorized: z.literal(true),
});
type Scope = z.infer<typeof scopeSchema>;
const agent = "ContextubeEntry";
export function publicAddress(address: string) {
  return (
    ipaddr.IPv4.isValid(address) &&
    ipaddr.IPv4.parse(address).range() === "unicast" &&
    address !== "168.63.129.16"
  );
}

export function scopeFor(s: Scope) {
  const site = new URL(s.website);
  if (
    site.protocol !== "https:" ||
    site.port ||
    !/^[a-z0-9.-]+\.[a-z]{2,63}$/.test(site.hostname) ||
    site.username ||
    site.password ||
    site.search ||
    site.hash ||
    (!s.all && !s.include.length)
  )
    throw Error("Choose a public HTTPS domain and a scope.");
  function path(u: URL) {
    if (
      u.origin !== site.origin ||
      u.username ||
      u.password ||
      u.search ||
      /%2f|%5c|%25|\/\//i.test(u.pathname)
    )
      throw Error("Invalid path");
    const p = decodeURIComponent(u.pathname)
      .normalize("NFC")
      .replace(/\/$/, "");
    if (/[\x00-\x1f?#\\]/.test(p)) throw Error("Invalid character");
    return p;
  }
  const rule = (p: string) => path(new URL(p, site));
  const inc = s.include.map(rule),
    exc = s.exclude.map(rule);
  function eligible(u: URL) {
    try {
      const p = path(u),
        matches = (prefix: string) =>
          p === prefix || p.startsWith(prefix + "/");
      return (
        u.href.length <= 1500 &&
        !/(^|\/)(\.|admin|wp-admin|api|login|logout|private|account|checkout|cart|dashboard)(\/|$)|\.(pdf|zip|png|jpg|gif|webp|xml|json|mp4|css|js)$/i.test(
          p,
        ) &&
        !p.split("/").some((v) => v.startsWith(".")) &&
        !exc.some(matches) &&
        (s.all || inc.some(matches))
      );
    } catch {
      return false;
    }
  }
  return { site, eligible };
}

type Reply = {
  status: number;
  body: string;
  location?: string;
  blocked?: boolean;
};
type Read = (url: URL, robots: boolean, feedback?:string) => Promise<Reply>;
export async function pinnedReader(
  host: string,
  signal: AbortSignal,
  format: "html" | "json" = "html",
): Promise<Read> {
  const addresses = await Promise.race([
    resolve4(host),
    new Promise<never>((_, reject) =>
      signal.addEventListener("abort", () => reject(Error("Timeout")), {
        once: true,
      }),
    ),
  ]);
  if (!addresses.length || !addresses.every(publicAddress))
    throw Error("Unavailable host");
  // Connect directly to the checked address, retaining the original TLS identity and Host.
  return (url, robots, feedback) =>
    new Promise((resolve, reject) => {
      const post=feedback!==undefined;
      if (post && (robots || format!=="json" || url.origin!=="https://"+host || url.pathname!=="/wp-json/contextube/v1/feedback" || url.search || Buffer.byteLength(feedback)>1024)) {
        reject(Error("Invalid feedback request"));
        return;
      }
      const req = request(
        {
          method: post ? "POST" : "GET",
          hostname: addresses[0],
          servername: host,
          agent: false,
          path: url.pathname + (format === "json" ? url.search : ""),
          headers: {
            ...(post ? {"Content-Type":"application/json","Content-Length":Buffer.byteLength(feedback)} : {}),
            Host: host,
            "User-Agent": agent + "/1.0",
            Accept: robots ? "text/plain" : format === "json" ? "application/json" : "text/html",
            "Accept-Encoding": "identity",
          },
          signal: AbortSignal.any([signal, AbortSignal.timeout(4000)]),
        },
        (res) => {
          const status = res.statusCode || 0;
          if (status !== 200) {
            resolve({ status, body: "", location: res.headers.location });
            res.destroy();
            return;
          }
          const mime = res.headers["content-type"] || "";
          if (
            (!robots && !(format === "json" ? /^application\/json(?:;|$)/i : /^text\/html\b/i).test(mime)) ||
            (robots && /html/i.test(mime)) ||
            (res.headers["content-encoding"] || "identity") !== "identity"
          ) {
            reject(Error("Unsupported response"));
            res.destroy();
            return;
          }
          let bytes = 0;
          const data: Buffer[] = [];
          res.on("error", reject);
          res.on("data", (chunk: Buffer) => {
            bytes += chunk.length;
            if (bytes > (post ? 4096 : robots ? 512000 : 1000000)) {
              res.destroy(Error("Too large"));
              return;
            }
            data.push(chunk);
          });
          res.on("end", () =>
            resolve({
              status,
              body: Buffer.concat(data).toString("utf8"),
              blocked: /\b(noindex|nosnippet|none|noai)\b/i.test(
                String(res.headers["x-robots-tag"]),
              ),
            }),
          );
        },
      );
      req.on("error", reject);
      req.end(feedback);
    });
}

type Node = DefaultTreeAdapterMap["node"];
export function extract(html: string, url: URL) {
  const doc = parse(html);
  const links: string[] = [],
    parts: string[] = [],
    main: string[] = [],
    titles: string[] = [],
    headings: string[] = [];
  const signals: PageSignals = { ld: [], meta: {}, micro: {} };
  let ldSize = 0;
  let language = "und",
    blocked = false,
    nofollow = false,
    description = "",
    canonical = "";
  const stack: [Node, string, boolean][] = [[doc, "", false]];
  while (stack.length) {
    const [node, context, inside] = stack.pop()!;
    if ("value" in node) {
      if (context === "title") titles.push(node.value);
      else {
        parts.push(node.value);
        if (inside) main.push(node.value);
        if (context === "h1") headings.push(node.value);
      }
      continue;
    }
    let next = context,
      article = inside;
    if ("tagName" in node) {
      const tag = node.tagName,
        attr = (k: string) => node.attrs.find((a) => a.name === k)?.value || "";
      if (tag === "html" && /^[a-z-]{2,12}$/i.test(attr("lang")))
        language = attr("lang");
      if (tag === "meta") {
        if (
          /^(robots|contextubeentry|googlebot)$/i.test(attr("name")) &&
          /\b(noindex|nosnippet|none|noai)\b/i.test(attr("content"))
        )
          blocked = true;
        if (
          /^(robots|contextubeentry)$/i.test(attr("name")) &&
          /\bnofollow\b/i.test(attr("content"))
        )
          nofollow = true;
        if (attr("name") === "description")
          description = attr("content").trim().slice(0, 500);
        const key = (attr("property") || attr("name")).toLowerCase();
        if (/^(og|product):[a-z:_]{1,40}$/.test(key) && !(key in signals.meta))
          signals.meta[key] = attr("content").trim().slice(0, 300);
      }
      // Product facts the page states about itself (store mode reads these).
      if (
        tag === "script" &&
        /^application\/ld\+json$/i.test(attr("type").trim()) &&
        signals.ld.length < 10
      ) {
        const raw = node.childNodes
          .map((c) => ("value" in c ? c.value : ""))
          .join("");
        if (ldSize + raw.length <= 200000) {
          signals.ld.push(raw);
          ldSize += raw.length;
        }
      }
      const prop = attr("itemprop");
      if (
        /^(price|priceCurrency|availability|name|brand|sku)$/.test(prop) &&
        !(prop in signals.micro)
      ) {
        const value = (attr("content") || attr("href")).trim().slice(0, 300);
        if (value) signals.micro[prop] = value;
      }
      if (tag === "link" && attr("rel").toLowerCase() === "canonical")
        canonical = attr("href");
      if (
        /^(script|style|noscript|template|form|svg|iframe|dialog|canvas)$/.test(
          tag,
        ) ||
        node.attrs.some((a) => a.name === "hidden") ||
        attr("aria-hidden") === "true"
      )
        continue;
      if (
        tag === "a" &&
        !/nofollow/i.test(attr("rel")) &&
        attr("href") &&
        links.length < 300
      )
        links.push(attr("href"));
      if (/^(nav|footer|aside)$/.test(tag)) next = "skip";
      if (next !== "skip" && (tag === "title" || tag === "h1")) next = tag;
      article ||= tag === "main" || tag === "article";
    }
    if ("childNodes" in node)
      for (let i = node.childNodes.length - 1; i >= 0; i--) {
        const child = node.childNodes[i];
        if (next !== "skip" || !("value" in child))
          stack.push([child, next, article]);
      }
  }
  const clean = (a: string[]) => a.join(" ").replace(/\s+/g, " ").trim();
  const body = clean(main) || clean(parts);
  const title = (clean(headings) || clean(titles) || url.pathname).slice(
    0,
    300,
  );
  if (blocked || (canonical && new URL(canonical, url).href !== url.href))
    return null;
  return {
    url: url.href,
    language,
    title,
    description,
    body: body.slice(0, 24000),
    truncated: body.length > 24000,
    links: nofollow ? [] : links,
    product: productFrom(signals, title),
  };
}

export async function scan(s: Scope, read: Read, signal: AbortSignal) {
  const { site, eligible } = scopeFor(s);
  const robotsURL = new URL("/robots.txt", site);
  const response = await read(robotsURL, true);
  if (
    ![200, 404, 410].includes(response.status) ||
    /^(?:[^*\n]*\*){4}/m.test(response.body)
  )
    throw Error("Cannot verify robots policy");
  const policy = robotsParser(robotsURL.href, response.body);
  const delay = Math.max(250, (policy.getCrawlDelay(agent) || 0) * 1000);
  const queue = new Set<string>(),
    pages = [],
    skipped: string[] = [];
  function add(raw: string, base: URL) {
    try {
      const u = new URL(raw, base);
      u.hash = "";
      if (
        queue.size < 100 &&
        eligible(u) &&
        policy.isAllowed(u.href, agent) === true
      )
        queue.add(u.href);
    } catch {
      /* Ignore malformed links. */
    }
  }
  add(site.href, site);
  if (!s.all) for (const p of s.include) add(p, site);
  let count = 0;
  for (const href of queue) {
    if (signal.aborted || count >= 10 || delay > 15000) break;
    if (count++)
      await new Promise<void>((done) => {
        const id = setTimeout(done, delay);
        signal.addEventListener(
          "abort",
          () => {
            clearTimeout(id);
            done();
          },
          { once: true },
        );
      });
    if (signal.aborted) break;
    const url = new URL(href);
    try {
      const r = await read(url, false);
      if (r.status >= 300 && r.status < 400 && r.location) {
        add(r.location, url);
        skipped.push(url.pathname);
        continue;
      }
      const page = r.status === 200 && !r.blocked ? extract(r.body, url) : null;
      if (!page) {
        skipped.push(url.pathname);
        continue;
      }
      const related: string[] = [];
      for (const raw of page.links) {
        add(raw, url);
        try {
          const link = new URL(raw, url);
          link.hash = "";
          if (
            queue.has(link.href) &&
            link.href !== href &&
            related.length < 5 &&
            !related.includes(link.href)
          )
            related.push(link.href);
        } catch {}
      }
      if (page.body.length >= 40) pages.push({ ...page, links: related });
      else skipped.push(url.pathname);
    } catch {
      skipped.push(url.pathname);
    }
  }
  return { pages, skipped, limited: signal.aborted || queue.size > count };
}
