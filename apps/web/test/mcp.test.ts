import { afterAll, beforeAll, describe, expect, test } from "bun:test";

import {
  starters,
  BetterTStackConfigFileSchema,
  FrontendSchema,
  SERVER_BACKENDS,
  DatabaseSetupSchema,
  isFrontendAllowedWithBackend,
  type Starter,
} from "@better-t-stack/types";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";

import cliPackage from "../../cli/package.json";
import { DELETE, GET, OPTIONS, POST } from "../src/app/mcp/route";
import { stackStateToConfig } from "../src/lib/stack-schema";
import { loadStackParams } from "../src/lib/stack-url-state";
import { starterJson } from "../src/server/starter-content";

const handlers = { DELETE, GET, OPTIONS, POST };

function isRouteMethod(method: string): method is keyof typeof handlers {
  return method in handlers;
}

const routeFetch = async (input: string | URL | Request, init?: RequestInit) => {
  const request = new Request(input, init);
  if (!isRouteMethod(request.method)) return new Response(null, { status: 405 });
  return handlers[request.method](request);
};

const baseStack = {
  projectName: "my-app",
  frontend: ["tanstack-router"],
  backend: "hono",
  runtime: "bun",
  database: "sqlite",
  orm: "drizzle",
  api: "trpc",
  auth: "better-auth",
  payments: "none",
  addons: ["turborepo"],
  examples: [],
  git: true,
  packageManager: "bun",
  install: true,
  dbSetup: "none",
  webDeploy: "none",
  serverDeploy: "none",
};

type ToolResult<
  T = {
    files?: string[];
    fileCount?: number;
    command?: string;
    builderUrl?: string;
    content?: string;
  },
> = {
  ok: boolean;
  data?: T;
  error?: string;
};
type ToolArguments = Parameters<Client["callTool"]>[0]["arguments"];

let client: Client;

async function call<T = ToolResult["data"]>(name: string, args: ToolArguments = {}) {
  const result = await client.callTool({ name, arguments: args });
  return result.structuredContent as ToolResult<T>;
}

beforeAll(async () => {
  client = new Client({ name: "hosted-mcp-test", version: "1.0.0" });
  await client.connect(
    new StreamableHTTPClientTransport(new URL("http://localhost/mcp"), { fetch: routeFetch }),
  );
});

afterAll(async () => {
  await client.close();
});

describe("hosted MCP over HTTP", () => {
  test("lists only the read-only hosted tools", async () => {
    const { tools } = await client.listTools();
    expect(tools.map((tool) => tool.name).sort()).toEqual([
      "bts_get_create_command",
      "bts_get_schema",
      "bts_get_stack_guidance",
      "bts_plan_project",
      "bts_preview_file",
      "bts_search_stacks",
    ]);
    for (const tool of tools) expect(tool.annotations?.readOnlyHint).toBe(true);
  });

  test("publishes unique starters for each supported frontend pairing", async () => {
    const response = starterJson(new Request("https://better-t-stack.dev/api/stacks"));
    const catalog = (await response.json()) as Starter[];
    expect(new Set(catalog.map((entry) => entry.slug)).size).toBe(catalog.length);
    expect(new Set(catalog.map((entry) => JSON.stringify(entry.config))).size).toBe(catalog.length);
    for (const frontend of FrontendSchema.options) {
      if (frontend === "none") continue;
      const configs = catalog
        .map((entry) => entry.config)
        .filter((config) => config.frontend.length === 1 && config.frontend[0] === frontend);
      for (const backend of [...SERVER_BACKENDS, "convex"] as const) {
        expect(configs.some((config) => config.backend === backend)).toBe(
          isFrontendAllowedWithBackend(frontend, backend),
        );
      }
      expect(new Set(configs.map((config) => config.dbSetup))).toEqual(
        new Set(DatabaseSetupSchema.options),
      );
    }
  });

  test("finds compatible pairings by name in hosted search and the JSON catalog", async () => {
    for (const [query, slug] of [
      ["Next.js + Elysia", "nextjs-elysia"],
      ["Next.js + Express", "nextjs-express"],
      ["Next.js + Neon", "nextjs-neon"],
      ["SvelteKit + Hono", "sveltekit-hono"],
      ["Nuxt + Prisma", "nuxt-prisma"],
      ["Expo + Hono", "expo-hono"],
    ]) {
      const result = await call<{ slug: string }[]>("bts_search_stacks", { query });
      expect(result.data?.[0]?.slug).toBe(slug);
      const url = new URL("https://better-t-stack.dev/api/stacks");
      url.searchParams.set("q", query);
      const matches = (await starterJson(new Request(url)).json()) as { slug: string }[];
      expect(matches[0]?.slug).toBe(slug);
    }
    const invalid = await call<{ slug: string }[]>("bts_search_stacks", {
      query: "Astro + Convex",
    });
    expect(invalid.data).toEqual([]);
  });

  for (const { slug, config } of starters) {
    test(`plans the ${slug} starter without compatibility changes`, async () => {
      const plan = await call("bts_plan_project", config);
      expect(plan.error).toBeUndefined();
      const guide = (await starterJson(
        new Request(`https://better-t-stack.dev/api/stacks/${slug}`),
        slug,
      ).json()) as { command: string; builderUrl: string; firstChange: { file: string } };
      expect(plan.data?.command).toBe(guide.command);
      expect(plan.data?.builderUrl).toBe(guide.builderUrl);
      expect(plan.data?.files).toContain(guide.firstChange.file);
      const builder = new URL(guide.builderUrl);
      const stack = await loadStackParams(Promise.resolve(builder.searchParams));
      expect(stackStateToConfig(stack)).toMatchObject(config);
      expect(plan.data?.files).toContain("package.json");
    });
  }

  test("plans a valid stack with its file tree and create command", async () => {
    const plan = await call("bts_plan_project", baseStack);
    expect(plan.ok).toBe(true);
    expect(plan.data?.files).toContain("package.json");
    expect(plan.data?.fileCount).toBeGreaterThan(10);
    expect(plan.data?.command).toBe("bun create better-t-stack@latest my-app --yes");
    expect(plan.data?.builderUrl).toStartWith("https://better-t-stack.dev/new?");
  });

  test("previews a generated file from the same config", async () => {
    const preview = await call("bts_preview_file", { ...baseStack, path: "package.json" });
    expect(preview.ok).toBe(true);
    expect(JSON.parse(preview.data?.content ?? "{}").name).toBe("my-app");
  });

  test("plans and previews the project metadata", async () => {
    const plan = await call("bts_plan_project", baseStack);
    expect(plan.ok).toBe(true);
    expect(plan.data?.files).toContain("bts.jsonc");

    const preview = await call("bts_preview_file", { ...baseStack, path: "bts.jsonc" });
    expect(preview.ok).toBe(true);
    const metadata = BetterTStackConfigFileSchema.parse(
      Bun.JSONC.parse(preview.data?.content ?? ""),
    );
    expect(metadata.version).toBe(cliPackage.version);
    expect(metadata.frontend).toEqual(["tanstack-router"]);
  });

  test("rejects an incompatible stack instead of rewriting it", async () => {
    const plan = await call("bts_plan_project", { ...baseStack, database: "mongodb" });
    expect(plan.ok).toBe(false);
    expect(plan.error).toContain("not compatible");
    expect(plan.error).toContain('"orm"');
  });

  test("maps a fullstack self backend and returns flag-based commands", async () => {
    const result = await call("bts_get_create_command", {
      ...baseStack,
      frontend: ["next"],
      backend: "self",
      runtime: "none",
      api: "orpc",
      addons: [],
      install: false,
    });
    expect(result.ok).toBe(true);
    expect(result.data?.command).toContain("--frontend next --backend self");
    expect(result.data?.command).toContain("--no-install");
  });

  test("rejects nested options the CLI would have to validate", async () => {
    const result = await client.callTool({
      name: "bts_plan_project",
      arguments: { ...baseStack, dbSetupOptions: { mode: "auto" } },
    });
    expect(result.isError).toBe(true);
  });

  test("rejects none mixed with concrete selections", async () => {
    const plan = await call("bts_plan_project", { ...baseStack, frontend: ["none", "next"] });
    expect(plan.ok).toBe(false);
    expect(plan.error).toContain('"none" can\'t be combined');
  });

  test("returns the same normalized project name it previews", async () => {
    const plan = await call("bts_plan_project", { ...baseStack, projectName: "my app" });
    expect(plan.ok).toBe(true);
    expect(plan.data?.command).toBe("bun create better-t-stack@latest my-app --yes");
  });

  test("serves 2025-era clients statelessly, without a session", async () => {
    const rpc = async (body: { id: number; method: string; params: object }) => {
      const response = await routeFetch("http://localhost/mcp", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json, text/event-stream",
          "Mcp-Protocol-Version": "2025-06-18",
        },
        body: JSON.stringify({ jsonrpc: "2.0", ...body }),
      });
      expect(response.status).toBe(200);
      const text = await response.text();
      const json = text.startsWith("{") ? text : text.split("data: ").at(-1)!;
      return JSON.parse(json);
    };

    const init = await rpc({
      id: 1,
      method: "initialize",
      params: {
        protocolVersion: "2025-06-18",
        capabilities: {},
        clientInfo: { name: "legacy-client", version: "1.0.0" },
      },
    });
    expect(init.result.serverInfo.name).toBe("better-t-stack");

    const plan = await rpc({
      id: 2,
      method: "tools/call",
      params: { name: "bts_plan_project", arguments: baseStack },
    });
    expect(plan.result.structuredContent.ok).toBe(true);
  });

  test("answers CORS preflight for browser-based clients", async () => {
    const response = await routeFetch("http://localhost/mcp", { method: "OPTIONS" });
    expect(response.status).toBe(204);
    expect(response.headers.get("Access-Control-Allow-Origin")).toBe("*");
  });
});
