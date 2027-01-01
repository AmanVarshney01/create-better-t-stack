import { afterEach, describe, expect, test } from "bun:test";

import server from "../src/server";

const SITE = "https://better-t-stack.dev";

function request(path: string, init?: RequestInit) {
  return server.fetch(new Request(`${SITE}${path}`, init));
}

class MemoryCache {
  readonly entries = new Map<string, Response>();

  async match(req: Request) {
    return this.entries.get(req.url)?.clone();
  }

  async put(req: Request, res: Response) {
    this.entries.set(req.url, res);
  }
}

function installCaches(cache: MemoryCache) {
  Object.defineProperty(globalThis, "caches", {
    configurable: true,
    value: { default: cache },
  });
}

describe("worker fetch routes", () => {
  test("serves the llms.txt markdown index", async () => {
    const response = await request("/llms.txt");

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/markdown");
    expect(await response.text()).toContain("# Better-T-Stack");
  });

  test("serves markdown through the lazily loaded agent content routes", async () => {
    const agents = await request("/agents.md");
    expect(agents.status).toBe(200);
    expect(agents.headers.get("content-type")).toContain("text/markdown");
    expect(await agents.text()).toContain("# Better-T-Stack for coding agents");

    const starter = await request("/stacks/nextjs-hono.md");
    expect(starter.status).toBe(200);
    expect(starter.headers.get("content-type")).toContain("text/markdown");
    expect(await starter.text()).toContain("# Next.js + Hono starter");
  });

  test("serves og images with long-lived immutable caching headers", async () => {
    const response = await request("/og/site/home.png");

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("image/png");
    expect(response.headers.get("cache-control")).toContain("immutable");
    expect((await response.arrayBuffer()).byteLength).toBeGreaterThan(0);
  });

  test("serves the stack og image route", async () => {
    const response = await request("/og/stack?name=my-app");

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("image/png");
    expect(response.headers.get("cache-control")).toContain("immutable");
  });
});

describe("og edge caching", () => {
  const originalCaches = Object.getOwnPropertyDescriptor(globalThis, "caches");

  afterEach(() => {
    if (originalCaches) {
      Object.defineProperty(globalThis, "caches", originalCaches);
    } else {
      Reflect.deleteProperty(globalThis, "caches");
    }
  });

  test("stores og responses and serves later requests from the Cache API", async () => {
    const cache = new MemoryCache();
    installCaches(cache);

    const first = await request("/og/site/home.png");
    expect(first.status).toBe(200);
    const url = `${SITE}/og/site/home.png`;
    expect(cache.entries.has(url)).toBe(true);

    cache.entries.set(
      url,
      new Response("cached", { status: 200, headers: { "content-type": "image/png" } }),
    );
    const second = await request("/og/site/home.png");
    expect(second.status).toBe(200);
    expect(await second.text()).toBe("cached");
  });

  test("does not cache non-ok og responses", async () => {
    const cache = new MemoryCache();
    installCaches(cache);

    const response = await request("/og/site/unknown.png");
    expect(response.status).toBe(404);
    expect(cache.entries.has(`${SITE}/og/site/unknown.png`)).toBe(false);
  });

  test("generates the og response when the cache lookup fails", async () => {
    const cache = new MemoryCache();
    cache.match = async () => {
      throw new Error("cache lookup failed");
    };
    installCaches(cache);

    const response = await request("/og/site/home.png");
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("image/png");
    expect(cache.entries.has(`${SITE}/og/site/home.png`)).toBe(true);
  });
});
