import start from "@tanstack/react-start/server-entry";

import { GET as agentContent } from "@/app/agent-content/[slug]/route";
import { GET as llms } from "@/app/llms.txt/route";
import manifest from "@/app/manifest";
import { markdownNotFound, markdownPath, withAcceptVary } from "@/proxy";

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
  if (pathname === "/llms.txt") return llms();
  if (pathname === "/llms-full.txt") {
    return import("@/app/llms-full.txt/route").then(({ GET }) => GET());
  }
  if (pathname === "/manifest.webmanifest") {
    return Response.json(manifest(), { headers: { "Content-Type": "application/manifest+json" } });
  }
  if (pathname === "/sitemap.xml") return sitemapResponse();
  if (pathname === "/og/stack") {
    return import("@/app/og/stack/route").then(({ GET }) => GET(request));
  }

  const doc = /^\/docs\/(.+)\.mdx$/.exec(pathname)?.[1];
  if (doc || pathname === "/llms.mdx" || pathname.startsWith("/llms.mdx/")) {
    const slug = doc === "index" ? [] : doc ? doc.split("/") : pathname.split("/").slice(2);
    return import("@/app/llms.mdx/[[...slug]]/route").then(({ GET }) =>
      GET(request, { params: { slug } }),
    );
  }

  const [, area, name, ...rest] = pathname.split("/");
  if (area === "api" && name === "tweet" && rest.length === 1) {
    return import("@/app/api/tweet/[id]/route").then(({ GET }) =>
      GET(request, { params: { id: rest[0]! } }),
    );
  }
  if (area === "agent-content" && name && !rest.length) {
    return agentContent(request, { params: { slug: name } });
  }
  if (area === "og" && name === "docs" && rest.length) {
    return import("@/app/og/docs/[...slug]/route").then(({ GET }) =>
      GET(request, { params: { slug: rest } }),
    );
  }
  if (area === "og" && name === "site" && rest.length === 1) {
    let page: string;
    try {
      page = decodeURIComponent(rest[0]!);
    } catch {
      return new Response("Not found", { status: 404 });
    }
    return import("@/app/og/site/[page]/route").then(({ GET }) =>
      GET(request, { params: { page } }),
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
