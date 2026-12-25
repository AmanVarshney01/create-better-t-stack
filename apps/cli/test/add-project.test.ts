import { describe, expect, test } from "bun:test";
import { basename, join, relative } from "node:path";

import { dependencyVersionMap } from "@better-t-stack/template-generator";
import fs from "fs-extra";
import { parse } from "jsonc-parser";
import yaml from "yaml";

import { add, create } from "../src/index";
import { SMOKE_DIR } from "./setup";

async function createProject(name: string) {
  const projectDir = join(SMOKE_DIR, name);
  const result = await create(projectDir, { yes: true, install: false, git: false });
  if (result.isErr()) throw result.error;
  return projectDir;
}

async function snapshot(projectDir: string) {
  const entries = await fs.readdir(projectDir, { recursive: true, withFileTypes: true });
  return Object.fromEntries(
    await Promise.all(
      entries.map(async (entry) => {
        const file = join(entry.parentPath, entry.name);
        return [relative(projectDir, file), entry.isFile() ? await fs.readFile(file) : null];
      }),
    ),
  );
}

describe("adding to an existing project", () => {
  for (const packageManager of ["bun", "npm", "pnpm"] as const) {
    test(`updates the ${packageManager} Vite+ toolchain together when adding an addon`, async () => {
      const projectDir = join(SMOKE_DIR, `${packageManager}-add-current-vite-plus`);
      const result = await create(projectDir, {
        frontend: ["tanstack-router"],
        backend: "none",
        runtime: "none",
        database: "none",
        orm: "none",
        dbSetup: "none",
        auth: "none",
        api: "none",
        payments: "none",
        webDeploy: "none",
        serverDeploy: "none",
        examples: [],
        install: false,
        git: false,
        packageManager,
        addons: ["vite-plus"],
      });
      if (result.isErr()) throw result.error;

      const version = "1.8.0";
      const alias = "npm:@voidzero-dev/vite-plus-core@8.3.8001";
      const rootPath = join(projectDir, "package.json");
      const webPath = join(projectDir, "apps/web/package.json");
      const workspacePath = join(projectDir, "pnpm-workspace.yaml");
      const root = await fs.readJson(rootPath);
      const web = await fs.readJson(webPath);
      const currentVitePlus = root.devDependencies["vite-plus"];
      const currentRolldown = root.devDependencies.rolldown;
      const currentAlias = `npm:@voidzero-dev/vite-plus-core@${dependencyVersionMap["@voidzero-dev/vite-plus-core"]}`;
      root.devDependencies["vite-plus"] = version;
      root.devDependencies.rolldown = "1.3.4";
      web.devDependencies.vite = alias;
      if (packageManager === "pnpm") {
        const workspace = yaml.parse(await fs.readFile(workspacePath, "utf8"));
        workspace.overrides["vite@*"] = alias;
        await fs.writeFile(workspacePath, yaml.stringify(workspace));
      } else {
        root.overrides.vite = alias;
        if (packageManager === "bun") root.devDependencies.vite = alias;
      }
      await fs.writeJson(rootPath, root);
      await fs.writeJson(webPath, web);

      const added = await add({ projectDir, addons: ["lefthook"], install: false });
      expect(added.success).toBe(true);
      const updatedRoot = await fs.readJson(rootPath);
      expect(updatedRoot.devDependencies["vite-plus"]).toBe(currentVitePlus);
      expect(updatedRoot.devDependencies.rolldown).toBe(currentRolldown);
      expect((await fs.readJson(webPath)).devDependencies.vite).toBe(currentAlias);
      if (packageManager === "pnpm") {
        const workspace = yaml.parse(await fs.readFile(workspacePath, "utf8"));
        expect(workspace.overrides["vite@*"]).toBe(currentAlias);
      } else {
        expect(updatedRoot.overrides.vite).toBe(currentAlias);
        if (packageManager === "bun") expect(updatedRoot.devDependencies.vite).toBe(currentAlias);
      }
    });
  }

  test("uses current dependency versions when adding addons to a project", async () => {
    const projectDir = join(SMOKE_DIR, "add-current-addon-dependencies");
    const result = await create(projectDir, {
      frontend: ["tanstack-router"],
      backend: "hono",
      runtime: "bun",
      database: "none",
      orm: "none",
      dbSetup: "none",
      auth: "none",
      api: "none",
      payments: "none",
      webDeploy: "none",
      serverDeploy: "none",
      examples: [],
      addons: ["none"],
      install: false,
      git: false,
    });
    if (result.isErr()) throw result.error;

    const rootPath = join(projectDir, "package.json");
    const webPath = join(projectDir, "apps/web/package.json");
    const serverPath = join(projectDir, "apps/server/package.json");
    const root = await fs.readJson(rootPath);
    const web = await fs.readJson(webPath);
    const server = await fs.readJson(serverPath);
    root.devDependencies.turbo = "1.13.0";
    root.dependencies = { ...root.dependencies, "@biomejs/biome": "2.0.0" };
    web.dependencies["vite-plugin-pwa"] = "0.21.0";
    server.dependencies.evlog = "1.0.0";
    await fs.writeJson(rootPath, root);
    await fs.writeJson(webPath, web);
    await fs.writeJson(serverPath, server);

    const added = await add({
      projectDir,
      addons: ["turborepo", "pwa", "evlog", "biome"],
      install: false,
    });
    expect(added.success).toBe(true);
    const updatedRoot = await fs.readJson(rootPath);
    expect(updatedRoot.devDependencies.turbo).toBe(dependencyVersionMap.turbo);
    expect(updatedRoot.dependencies["@biomejs/biome"]).toBe(dependencyVersionMap["@biomejs/biome"]);
    expect(updatedRoot.devDependencies["@biomejs/biome"]).toBeUndefined();
    expect((await fs.readJson(webPath)).dependencies["vite-plugin-pwa"]).toBe(
      dependencyVersionMap["vite-plugin-pwa"],
    );
    expect((await fs.readJson(serverPath)).dependencies.evlog).toBe(dependencyVersionMap.evlog);
  });

  for (const packageManager of ["npm", "pnpm"] as const) {
    test(`preserves ${packageManager} user build denials and workspace settings`, async () => {
      const projectDir = join(SMOKE_DIR, `${packageManager}-add-preservation`);
      const result = await create(projectDir, {
        yes: true,
        install: false,
        git: false,
        packageManager,
      });
      if (result.isErr()) throw result.error;
      const file = join(
        projectDir,
        packageManager === "npm" ? "package.json" : "pnpm-workspace.yaml",
      );
      const original =
        packageManager === "npm"
          ? await fs.readJson(file)
          : yaml.parse(await fs.readFile(file, "utf8"));
      if (packageManager === "npm") original.allowScripts = { sharp: false };
      else {
        original.packages.push("tools/*");
        original.allowBuilds = { ...original.allowBuilds, sharp: false };
        original.overrides = { "custom-package": "1.0.0" };
      }
      await fs.writeFile(
        file,
        packageManager === "npm" ? JSON.stringify(original) : yaml.stringify(original),
      );
      const added = await add({ projectDir, addons: ["biome"], install: false });
      expect(added.success).toBe(true);
      expect(added.addedAddons).toContain("biome");
      const updated =
        packageManager === "npm"
          ? await fs.readJson(file)
          : yaml.parse(await fs.readFile(file, "utf8"));
      expect(packageManager === "npm" ? updated.allowScripts : updated.allowBuilds).toMatchObject({
        esbuild: true,
        sharp: false,
      });
      if (packageManager === "pnpm") {
        expect(updated.packages).toEqual(original.packages);
        expect(updated.overrides).toEqual(original.overrides);
        expect(updated.catalog).toEqual(original.catalog);
      }
    });
  }

  test("preserves JSONC comments and addon options when saving addons", async () => {
    const projectDir = await createProject("add-legacy-config");
    const file = join(projectDir, "bts.jsonc");
    const config = parse(await fs.readFile(file, "utf8"));
    config.addonOptions = {
      skills: {
        scope: "project",
        agents: ["claude-code"],
        selections: [{ source: "honojs/skills", skills: ["hono"] }],
      },
    };
    await fs.writeFile(file, `// keep my project settings\n${JSON.stringify(config, null, 2)}`);
    const added = await add({ projectDir, addons: ["biome"], install: false });
    expect(added.success).toBe(true);
    const content = await fs.readFile(file, "utf8");
    expect(content).toContain("// keep my project settings");
    expect(parse(content)).toMatchObject({
      database: config.database,
      auth: config.auth,
      addons: expect.arrayContaining(["biome"]),
      addonOptions: {
        skills: {
          scope: "project",
          agents: ["claude-code"],
          selections: [{ source: "honojs/skills", skills: ["hono"] }],
        },
      },
    });
  });

  test("rejects a linked bts.jsonc before writing any addon files", async () => {
    const projectDir = await createProject("add-linked-config");
    const file = join(projectDir, "bts.jsonc");
    const target = join(SMOKE_DIR, "external-config.jsonc");
    await fs.move(file, target);
    await fs.symlink(target, file, "file");
    const original = await fs.readFile(target);
    const before = await snapshot(projectDir);
    const result = await add({ projectDir, addons: ["biome"], install: false });
    expect(result.success).toBe(false);
    expect(result.error).toContain("bts.jsonc");
    expect(await snapshot(projectDir)).toEqual(before);
    expect(await fs.readFile(target)).toEqual(original);
  });

  test.skipIf(process.platform === "win32")(
    "preserves group write access when adding evlog",
    async () => {
      const projectDir = await createWorkerProject("evlog-file-modes");
      const files = [
        join(projectDir, "bts.jsonc"),
        join(projectDir, "apps/web/src/routes/api/ai/$.ts"),
      ];
      for (const file of files) await fs.chmod(file, 0o664);
      const result = await add({ projectDir, addons: ["evlog"], install: false });
      expect(result.success).toBe(true);
      for (const file of files) expect((await fs.stat(file)).mode & 0o777).toBe(0o664);
    },
  );

  for (const content of ['{"addons": ["biome"]', '{"addons":"biome"}']) {
    test(`rejects corrupt project config ${content} without writing files`, async () => {
      const projectDir = await createProject(`add-corrupt-${content.length}`);
      await fs.writeFile(join(projectDir, "bts.jsonc"), content);
      const before = await snapshot(projectDir);
      const result = await add({ projectDir, addons: ["biome"], install: false });
      expect(result.success).toBe(false);
      expect(result.error).toBeTruthy();
      expect(await snapshot(projectDir)).toEqual(before);
    });
  }

  test("rejects duplicate and concurrent package creation without clobbering files", async () => {
    const projectDir = await createProject("add-package-collision");
    expect((await add({ projectDir, package: "shared", install: false })).success).toBe(true);
    const source = join(projectDir, "packages/shared/src/index.ts");
    await fs.writeFile(source, "export const keepMe = true;\n");
    const duplicate = await add({ projectDir, package: "shared", install: false });
    expect(duplicate.success).toBe(false);
    expect(duplicate.error).toContain("Workspace package already exists");
    expect(await fs.readFile(source, "utf8")).toBe("export const keepMe = true;\n");
    const concurrent = await Promise.all([
      add({ projectDir, package: "concurrent", install: false }),
      add({ projectDir, package: "concurrent", install: false }),
    ]);
    expect(concurrent.filter((result) => result.success)).toHaveLength(1);
    expect(concurrent.find((result) => !result.success)?.error).toContain(
      "Workspace package already exists",
    );
    expect(await fs.pathExists(join(projectDir, "packages/concurrent/src/index.ts"))).toBe(true);
  });

  test("rejects path-like workspace names without escaping the project", async () => {
    const projectDir = await createProject("add-package-path");
    const before = await snapshot(projectDir);
    for (const name of ["../escaped", "nested/package", "@scope/name"]) {
      const result = await add({ projectDir, package: name, install: false });
      expect(result.success).toBe(false);
      expect(result.error).toContain("package");
    }
    expect(await snapshot(projectDir)).toEqual(before);
    expect(await fs.pathExists(join(SMOKE_DIR, "escaped"))).toBe(false);
  });

  async function createWorkerProject(name: string, evlog = false) {
    const projectDir = join(SMOKE_DIR, name);
    const result = await create(projectDir, {
      frontend: ["tanstack-start"],
      backend: "self",
      runtime: "none",
      database: "none",
      orm: "none",
      auth: "none",
      api: "none",
      payments: "none",
      addons: evlog ? ["evlog"] : [],
      directoryConflict: "merge",
      examples: ["ai"],
      dbSetup: "none",
      webDeploy: "cloudflare",
      serverDeploy: "none",
      packageManager: "bun",
      install: false,
      git: false,
    });
    if (result.isErr()) throw result.error;
    return projectDir;
  }

  for (const file of ["src/server.ts", "src/lib/evlog.ts"]) {
    test(`preserves a custom Cloudflare ${file} when adding evlog`, async () => {
      const projectDir = await createWorkerProject(`evlog-${basename(file, ".ts")}`);
      await fs.outputFile(join(projectDir, "apps/web", file), "export const custom = true;");
      const before = await snapshot(projectDir);
      const added = await add({ projectDir, addons: ["evlog"], install: false });
      expect(added.success).toBe(false);
      expect(added.error).toContain(file);
      expect(await snapshot(projectDir)).toEqual(before);
    });
  }

  for (const dir of ["src", "src/lib", "src/routes/api/ai"]) {
    test(`rejects a linked Cloudflare ${dir} before adding evlog`, async () => {
      const projectDir = await createWorkerProject(`worker-link-${basename(dir)}`);
      const target = join(projectDir, "apps/web", dir);
      const outside = `${projectDir}-outside`;
      await fs.ensureDir(target);
      await fs.move(target, outside);
      await fs.symlink(outside, target, "dir");
      const before = await snapshot(outside);
      const config = await fs.readFile(join(projectDir, "bts.jsonc"));
      const added = await add({ projectDir, addons: ["evlog"], install: false });
      expect(added.success).toBe(false);
      expect(await snapshot(outside)).toEqual(before);
      expect(await fs.readFile(join(projectDir, "bts.jsonc"))).toEqual(config);
      expect(await fs.pathExists(join(projectDir, "apps/web/src/server.ts"))).toBe(false);
    });
  }

  test("accepts a formatted Worker on merge and refuses later custom edits", async () => {
    const name = "worker-merge";
    const projectDir = await createWorkerProject(name, true);
    const server = join(projectDir, "apps/web/src/server.ts");
    const formatted = await fs.readFile(server, "utf8");
    await createWorkerProject(name, true);
    expect(await fs.readFile(server, "utf8")).toBe(formatted);
    await fs.appendFile(server, "export const custom = true;\n");
    const before = await snapshot(projectDir);
    await expect(createWorkerProject(name, true)).rejects.toThrow("src/server.ts");
    expect(await snapshot(projectDir)).toEqual(before);
  });

  test("repairs an incomplete Worker even when create already recorded evlog", async () => {
    const projectDir = await createWorkerProject("worker-repair", true);
    for (const file of ["src/server.ts", "src/lib/evlog.ts"]) {
      const missing = join(projectDir, "apps/web", file);
      await fs.remove(missing);
      const result = await add({ projectDir, addons: ["evlog"], install: false });
      expect(result.success).toBe(true);
      expect(await fs.pathExists(missing)).toBe(true);
      expect(parse(await fs.readFile(join(projectDir, "bts.jsonc"), "utf8")).addons).toEqual([
        "evlog",
      ]);
    }
    const complete = await snapshot(projectDir);
    expect((await add({ projectDir, addons: ["evlog"], install: false })).success).toBe(true);
    expect(await snapshot(projectDir)).toEqual(complete);
  });

  test("repairs an unpatched AI route without rewriting a custom handler", async () => {
    const projectDir = await createWorkerProject("worker-telemetry");
    const route = join(projectDir, "apps/web/src/routes/api/ai/$.ts");
    const original = await fs.readFile(route);
    const addEvlog = () => add({ projectDir, addons: ["evlog"], install: false });
    expect((await addEvlog()).success).toBe(true);
    const instrumented = await fs.readFile(route);
    expect(instrumented).not.toEqual(original);

    // Restore only the route, leaving the metadata and both Worker files in place.
    await fs.writeFile(route, original);
    expect((await addEvlog()).success).toBe(true);
    expect(await fs.readFile(route)).toEqual(instrumented);
    await fs.writeFile(route, "export const custom = true;\n");
    const before = await snapshot(projectDir);
    expect((await addEvlog()).success).toBe(true);
    expect(await snapshot(projectDir)).toEqual(before);
  });

  test("does not publish a Worker when the AI route cannot be updated", async () => {
    const projectDir = await createWorkerProject("worker-route-failure");
    const route = join(projectDir, "apps/web/src/routes/api/ai/$.ts");
    const original = await fs.readFile(route);
    await fs.remove(route);
    await fs.mkdir(route);
    const addEvlog = () => add({ projectDir, addons: ["evlog"], install: false });
    expect((await addEvlog()).success).toBe(false);
    const server = join(projectDir, "apps/web/src/server.ts");
    expect(await fs.pathExists(server)).toBe(false);
    await fs.rmdir(route);
    await fs.writeFile(route, original);
    expect((await addEvlog()).success).toBe(true);
    expect(await fs.pathExists(server)).toBe(true);
    expect(await fs.readFile(route)).not.toEqual(original);
  });

  test("resumes an interrupted evlog add without duplicating Worker or AI route changes", async () => {
    const projectDir = await createWorkerProject("evlog-retry");
    const config = join(projectDir, "bts.jsonc");
    const before = await fs.readFile(config);
    const addEvlog = () => add({ projectDir, addons: ["evlog"], install: false });
    expect((await addEvlog()).success).toBe(true);
    const complete = await snapshot(projectDir);

    // Simulate interruption with just the logger present, then before saving the config.
    await fs.remove(join(projectDir, "apps/web/src/server.ts"));
    for (let attempt = 0; attempt < 2; attempt++) {
      await fs.writeFile(config, before);
      expect((await addEvlog()).success).toBe(true);
      expect(await snapshot(projectDir)).toEqual(complete);
    }
  });

  test("revalidates deployment constraints before adding a desktop addon", async () => {
    const projectDir = join(SMOKE_DIR, "add-prisma-desktop");
    const result = await create(projectDir, {
      frontend: ["next"],
      backend: "none",
      runtime: "none",
      database: "none",
      orm: "none",
      auth: "none",
      api: "none",
      payments: "none",
      addons: ["none"],
      examples: ["none"],
      dbSetup: "none",
      webDeploy: "prisma",
      serverDeploy: "none",
      packageManager: "bun",
      install: false,
      git: false,
    });
    if (result.isErr()) throw result.error;
    const before = await snapshot(projectDir);
    const added = await add({ projectDir, addons: ["tauri"], install: false });
    expect(added.success).toBe(false);
    expect(added.error).toContain("Prisma Compute requires an executable server artifact");
    expect(await snapshot(projectDir)).toEqual(before);
  });
});
