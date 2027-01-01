import { describe, expect, test } from "bun:test";

import server from "../src/server";

const SITE = "https://better-t-stack.dev";

function request(path: string, init?: RequestInit) {
  return server.fetch(new Request(`${SITE}${path}`, init));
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
