import { afterEach, describe, expect, test } from "bun:test";

import { resetOgFontsCache } from "../src/lib/og";
import server from "../src/server";

const SITE = "https://better-t-stack.dev";

function request(path: string) {
  return server.fetch(new Request(`${SITE}${path}`));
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

const originalFetch = globalThis.fetch;
const originalCaches = Object.getOwnPropertyDescriptor(globalThis, "caches");
const originalVersion = Object.getOwnPropertyDescriptor(globalThis, "__OG_CACHE_VERSION__");

afterEach(() => {
  globalThis.fetch = originalFetch;
  resetOgFontsCache();
  if (originalCaches) {
    Object.defineProperty(globalThis, "caches", originalCaches);
  } else {
    Reflect.deleteProperty(globalThis, "caches");
  }
  if (originalVersion) {
    Object.defineProperty(globalThis, "__OG_CACHE_VERSION__", originalVersion);
  } else {
    Reflect.deleteProperty(globalThis, "__OG_CACHE_VERSION__");
  }
});

describe("og edge cache deploy version", () => {
  test("keys cached og responses by the build version", async () => {
    Object.defineProperty(globalThis, "__OG_CACHE_VERSION__", {
      configurable: true,
      value: "test-build-1",
    });
    const cache = new MemoryCache();
    installCaches(cache);

    const response = await request("/og/site/home.png");
    expect(response.status).toBe(200);
    expect(cache.entries.has(`${SITE}/og/site/home.png?__og_v=test-build-1`)).toBe(true);
    expect(cache.entries.has(`${SITE}/og/site/home.png`)).toBe(false);
  });
});

describe("og font fallback", () => {
  test("does not cache a response rendered without the fonts and retries on the next request", async () => {
    resetOgFontsCache();
    let fontRequests = 0;
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = input instanceof Request ? input.url : input.toString();
      if (url.includes("fonts.googleapis.com") || url.includes("fonts.gstatic.com")) {
        fontRequests += 1;
        return new Response("unavailable", { status: 503 });
      }
      return originalFetch(input, init);
    }) as typeof fetch;
    const cache = new MemoryCache();
    installCaches(cache);

    const first = await request("/og/site/home.png");
    expect(first.status).toBe(200);
    expect(first.headers.get("cache-control")).toContain("no-store");
    expect(cache.entries.size).toBe(0);
    expect(fontRequests).toBeGreaterThan(0);

    globalThis.fetch = originalFetch;
    const second = await request("/og/site/home.png");
    expect(second.status).toBe(200);
    expect(second.headers.get("cache-control")).toContain("immutable");
    expect(cache.entries.has(`${SITE}/og/site/home.png`)).toBe(true);
  });
});
