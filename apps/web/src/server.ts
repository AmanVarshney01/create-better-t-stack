import start from "@tanstack/react-start/server-entry";

import manifest from "@/app/manifest";
import { markdownNotFound, markdownPath, withAcceptVary } from "@/proxy";

declare global {
  interface CacheStorage {
    /** Cloudflare Workers Cache API entry point for the default cache. */
    readonly default?: Cache;
  }
  /** Build-time deploy id injected by vite.config.ts; absent under bun test. */
  var __OG_CACHE_VERSION__: string | undefined;
}

// A per-build cache key keeps edge-cached OG images from outliving a deploy.
function ogCacheVersion(): string {
  return globalThis.__OG_CACHE_VERSION__ ?? "";
}

async function edgeCache(request: Request, generate: () => Promise<Response>): Promise<Response> {
  const cache = globalThis.caches?.default;
  if (request.method !== "GET" || !cache) {
    return generate();
  }

  const keyUrl = new URL(request.url);
  const version = ogCacheVersion();
  if (version) keyUrl.searchParams.set("__og_v", version);
  const key = new Request(keyUrl.toString(), { method: "GET" });
  let cached: Response | undefined;
  try {
    cached = await cache.match(key);
  } catch {
    // The Cache API lookup can reject on a storage failure; treat it as a miss and generate the response.
  }
  if (cached) {
    return cached;
  }

  const response = await generate();
  const noStore =
    response.headers.get("cache-control")?.toLowerCase().includes("no-store") ?? false;
  if (response.ok && !noStore) {
    try {
      await cache.put(key, response.clone());
    } catch {
      // The Cache API rejects responses it cannot store; serve the response uncached.
    }
  }
  return response;
}

async function sitemapResponse() {
  const { default: sitemap } = await import("@/app/sitemap");
  const entries = sitemap().map(
    ({ url, changeFrequency, priority }) =>
      `<url><loc>${url.replaceAll("&", "&amp;").replaceAll("<", "&lt;")}</loc><changefreq>${changeFrequency}</changefreq><priority>${priority}</priority></url>`,
  );
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${entries.join("")}</urlset>`,
    { headers: { "Content-Type": "application/xml; charset=utf-8" } },
  );
}

function readRoute(request: Request, pathname: string) {
  if (pathname === "/api/stacks" || pathname.startsWith("/api/stacks/")) {
    return import("@/server/starter-content").then(({ starterJson }) =>
      starterJson(request, pathname.slice("/api/stacks/".length)),
    );
  }
  if (pathname === "/agents.md" || /^\/stacks(?:\/[^/]+)?\.md$/.test(pathname)) {
    return import("@/server/starter-content").then(({ starterMarkdown }) =>
      starterMarkdown(pathname),
    );
  }
  if (pathname === "/api/search") return import("@/app/api/search/route").then(({ GET }) => GET());
  if (pathname === "/llms.txt") {
    return import("@/app/llms.txt/route").then(({ GET }) => GET());
  }
  if (pathname === "/llms-full.txt") {
    return import("@/app/llms-full.txt/route").then(({ GET }) => GET());
  }
  if (pathname === "/manifest.webmanifest") {
    return Response.json(manifest(), { headers: { "Content-Type": "application/manifest+json" } });
  }
  if (pathname === "/sitemap.xml") return sitemapResponse();
  if (pathname === "/og/stack") {
    return edgeCache(request, () => import("@/app/og/stack/route").then(({ GET }) => GET(request)));
  }

  const doc = /^\/docs\/(.+)\.mdx$/.exec(pathname)?.[1];
  if (doc || pathname === "/llms.mdx" || pathname.startsWith("/llms.mdx/")) {
    const slug = doc === "index" ? [] : doc ? doc.split("/") : pathname.split("/").slice(2);
    return import("@/app/llms.mdx/[[...slug]]/route").then(({ GET }) =>
      GET(request, { params: { slug } }),
    );
  }

  const [, area, name, ...rest] = pathname.split("/");
  if (area === "agent-content" && name && !rest.length) {
    return import("@/app/agent-content/[slug]/route").then(({ GET }) =>
      GET(request, { params: { slug: name } }),
    );
  }
  if (area === "og" && name === "docs" && rest.length) {
    return edgeCache(request, () =>
      import("@/app/og/docs/[...slug]/route").then(({ GET }) =>
        GET(request, { params: { slug: rest } }),
      ),
    );
  }
  if (area === "og" && name === "site" && rest.length === 1) {
    let page: string;
    try {
      page = decodeURIComponent(rest[0]!);
    } catch {
      return new Response("Not found", { status: 404 });
    }
    return edgeCache(request, () =>
      import("@/app/og/site/[page]/route").then(({ GET }) => GET(request, { params: { page } })),
    );
  }
}

export default {
  async fetch(request: Request) {
    const url = new URL(request.url);
    if (url.hostname === "www.better-t-stack.dev") {
      url.protocol = "https:";
      url.hostname = "better-t-stack.dev";
      return Response.redirect(url, 307);
    }
    const pathname = url.pathname.replace(/\/$/, "") || "/";
    const method = request.method;

    if (pathname === "/mcp") {
      if (method === "GET" || method === "POST" || method === "DELETE" || method === "OPTIONS") {
        const mcp = await import("@/app/mcp/route");
        return method === "OPTIONS" ? mcp.OPTIONS() : mcp[method](request);
      }
      return new Response(null, { status: 405, headers: { Allow: "GET, POST, DELETE, OPTIONS" } });
    }

    if (pathname === "/api/rpc" || pathname.startsWith("/api/rpc/")) {
      return method === "POST"
        ? (await import("@/app/api/rpc/[[...rest]]/route")).POST(request)
        : new Response(null, { status: 405, headers: { Allow: "POST" } });
    }

    if (method === "GET" || method === "HEAD") {
      const negotiate =
        !/^\/(?:api|og|agent-content|_serverFn)(?:\/|$)/.test(pathname) &&
        !/\.[^/]+$/.test(pathname);
      const alternative = negotiate ? markdownPath(request) : undefined;
      const response =
        alternative === null
          ? markdownNotFound()
          : await (readRoute(request, alternative ?? pathname) ?? start.fetch(request));
      const result = negotiate ? withAcceptVary(new Response(response.body, response)) : response;
      return method === "HEAD" ? new Response(null, result) : result;
    }
    return start.fetch(request);
  },
};
