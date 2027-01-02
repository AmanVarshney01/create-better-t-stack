import { describe, expect, test } from "bun:test";

import type { VirtualNode } from "@better-t-stack/template-generator";
import { createORPCClient, ORPCError } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import type { RouterClient } from "@orpc/server";

import { POST } from "../src/app/api/rpc/[[...rest]]/route";
import { DEFAULT_STACK, PRESET_TEMPLATES } from "../src/lib/constant";
import { applyStackUpdate, resolveStackCompatibility } from "../src/lib/stack-compatibility";
import { StackStateSchema, stackStateToConfig } from "../src/lib/stack-schema";
import { loadStackParams } from "../src/lib/stack-url-state";
import {
  generateStackCommand,
  generateStackUrlFromState,
  generateStackSharingUrl,
} from "../src/lib/stack-utils";
import type { router } from "../src/server/router";

const client: RouterClient<typeof router> = createORPCClient(
  new RPCLink({
    origin: "http://localhost",
    url: "/api/rpc",
    fetch: (url, init) => POST(new Request(url, init)),
  }),
);

function files(node: VirtualNode, result = new Map<string, string>()) {
  if (node.type === "file") result.set(node.path, node.content);
  else for (const child of node.children) files(child, result);
  return result;
}

describe("builder preview over oRPC", () => {
  for (const preset of PRESET_TEMPLATES) {
    test(`generates ${preset.name} from a shared stack URL`, async () => {
      const resolved = resolveStackCompatibility(preset.stack).stack;
      const shared = await loadStackParams(
        Promise.resolve(new URL(generateStackSharingUrl(resolved))),
      );
      const reopened = await loadStackParams(
        Promise.resolve(new URL(generateStackUrlFromState(shared))),
      );
      expect(reopened).toMatchObject(resolved);
      const input = StackStateSchema.parse(shared);
      const preview = await client.preview(input);
      const output = files(preview.root);
      expect(preview.fileCount).toBe(output.size);
      expect(JSON.parse(output.get("package.json")!).name).toBe(
        stackStateToConfig(resolved).projectName,
      );
      expect(generateStackCommand(shared)).toBe(generateStackCommand(resolved));
    });
  }

  test("keeps RevenueCat in shared native stacks and clears it when native is removed", async () => {
    const { stack } = applyStackUpdate(DEFAULT_STACK, {
      nativeFrontend: ["native-bare"],
      payments: "revenuecat",
    });
    const shared = await loadStackParams(Promise.resolve(new URL(generateStackSharingUrl(stack))));
    expect(shared.payments).toBe("revenuecat");
    expect(generateStackCommand(shared)).toContain("--payments revenuecat");
    const preview = await client.preview(shared);
    const output = files(preview.root);
    expect(output.has("apps/native/components/paywall.tsx")).toBe(true);
    expect(output.has("apps/web/components/paywall.tsx")).toBe(false);

    const web = applyStackUpdate(shared, { nativeFrontend: ["none"] }).stack;
    expect(web.payments).toBe("none");
  });

  test("normalizes project names consistently and uses the folder basename", async () => {
    for (const projectName of ["My App", "apps/My App"]) {
      const input = StackStateSchema.parse({ ...DEFAULT_STACK, projectName });
      const preview = await client.preview(input);
      expect(JSON.parse(files(preview.root).get("package.json")!).name).toBe("My-App");
    }
  });

  test("keeps a database change when reopening a stack with a previous provider", async () => {
    const previous = StackStateSchema.parse({
      ...DEFAULT_STACK,
      dbSetup: "d1",
      runtime: "workers",
      serverDeploy: "cloudflare",
      projectName: "apps/Orbit",
      addons: ["biome", "turborepo"],
      git: "false",
      install: "false",
    });
    const edited = applyStackUpdate(previous, { database: "postgres" }).stack;
    const shared = await loadStackParams(Promise.resolve(new URL(generateStackSharingUrl(edited))));
    expect(shared).toMatchObject({
      database: "postgres",
      dbSetup: "none",
      projectName: "apps/Orbit",
      addons: ["biome", "turborepo"],
      git: "false",
      install: "false",
    });
    const output = files((await client.preview(shared)).root);
    expect(JSON.parse(output.get("package.json")!).name).toBe("Orbit");
    expect(output.has("packages/db/package.json")).toBe(true);
  });

  test("does not switch back to Workers after leaving D1 for a local API", async () => {
    const previous = StackStateSchema.parse({
      ...DEFAULT_STACK,
      dbSetup: "d1",
      runtime: "workers",
      serverDeploy: "cloudflare",
    });
    const edited = applyStackUpdate(previous, { runtime: "node" }).stack;
    const reopened = await loadStackParams(
      Promise.resolve(new URL(generateStackSharingUrl(edited))),
    );
    expect(reopened).toMatchObject({ runtime: "node", serverDeploy: "none", dbSetup: "none" });
    const output = files((await client.preview(reopened)).root);
    expect(output.has("apps/server/package.json")).toBe(true);
    expect(output.has("packages/infra/alchemy.run.ts")).toBe(false);
  });

  test("repairs incompatible shared choices before generating framework-specific files", async () => {
    const input = StackStateSchema.parse({ ...DEFAULT_STACK, webFrontend: ["nuxt"], api: "trpc" });
    const preview = await client.preview(input);
    const output = files(preview.root);
    const api = JSON.parse(output.get("packages/api/package.json")!);
    expect(api.dependencies["@orpc/server"]).toBeDefined();
    expect(api.dependencies["@trpc/server"]).toBeUndefined();
  });

  test("preserves server-only Clerk when a stack URL is shared and previewed", async () => {
    const input = StackStateSchema.parse({
      ...DEFAULT_STACK,
      webFrontend: ["none"],
      nativeFrontend: ["none"],
      backend: "hono",
      auth: "clerk",
    });
    const shared = await loadStackParams(
      Promise.resolve(new URL(generateStackUrlFromState(input))),
    );
    const preview = await client.preview(shared);
    const output = files(preview.root);
    expect([...output.keys()].some((file) => file.startsWith("apps/web/"))).toBe(false);
    expect([...output.keys()].some((file) => file.startsWith("apps/native/"))).toBe(false);
    expect(
      JSON.parse(output.get("packages/api/package.json")!).dependencies["@clerk/backend"],
    ).toBeDefined();
    expect(
      JSON.parse(output.get("apps/server/package.json")!).dependencies["@clerk/backend"],
    ).toBeDefined();
  });

  test("keeps a fullstack D1 selection on its Cloudflare web deployment", async () => {
    const preview = await client.preview(
      StackStateSchema.parse({
        ...DEFAULT_STACK,
        webFrontend: ["next"],
        backend: "self-next",
        runtime: "none",
        dbSetup: "d1",
        database: "sqlite",
        orm: "drizzle",
        webDeploy: "cloudflare",
        serverDeploy: "none",
      }),
    );
    const output = files(preview.root);
    expect(output.has("apps/web/package.json")).toBe(true);
    expect(output.has("apps/server/package.json")).toBe(false);
    expect(
      JSON.parse(output.get("packages/db/package.json")!).dependencies["drizzle-orm"],
    ).toBeDefined();
    expect(
      JSON.parse(output.get("packages/infra/package.json")!).devDependencies.alchemy,
    ).toBeDefined();
  });

  test("rejects invalid payloads at the HTTP boundary", async () => {
    for (const json of [
      null,
      { webFrontend: "next" },
      { backend: "invented" },
      { projectName: "-bad" },
      { projectName: "/" },
    ]) {
      const response = await POST(
        new Request("http://localhost/api/rpc/preview", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ json }),
        }),
      );
      expect(response.status).toBe(400);
    }
    await expect(client.preview({ projectName: "-bad" })).rejects.toBeInstanceOf(ORPCError);
  });
});
