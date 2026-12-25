import { beforeEach, describe, expect, it } from "bun:test";
import path from "node:path";

import fs from "fs-extra";

import { create, DirectoryConflictError } from "../src/index";
import { SMOKE_DIR } from "./setup";

const TEST_ROOT = path.join(SMOKE_DIR, "directory-conflicts");

describe("Directory conflicts", () => {
  beforeEach(async () => {
    await fs.remove(TEST_ROOT);
    await fs.ensureDir(TEST_ROOT);
  });

  it("returns an actionable error when the project path is an existing file", async () => {
    const projectPath = path.join(TEST_ROOT, "existing-file");
    await fs.writeFile(projectPath, "keep-me", "utf8");

    const result = await create(projectPath, {
      yes: true,
      dryRun: true,
      directoryConflict: "error",
    });

    if (result.isOk()) throw new Error("Expected project creation to fail");
    expect(result.error?.message).toContain("exists and is not a directory");
    expect(result.error?.message).not.toContain("ENOTDIR");
    expect(await fs.readFile(projectPath, "utf8")).toBe("keep-me");
  });

  it("rejects overwrite when the project path is a directory symlink", async () => {
    const targetPath = path.join(TEST_ROOT, "symlink-target");
    const projectPath = path.join(TEST_ROOT, "symlink-project");
    const sentinelPath = path.join(targetPath, "keep-me.txt");
    await fs.ensureDir(targetPath);
    await fs.writeFile(sentinelPath, "keep-me", "utf8");
    await fs.symlink(targetPath, projectPath, "dir");

    const result = await create(projectPath, {
      yes: true,
      install: false,
      git: false,
      directoryConflict: "overwrite",
    });

    if (result.isOk()) throw new Error("Expected project creation to fail");
    expect(result.error?.message).toContain("symbolic link");
    expect(await fs.readFile(sentinelPath, "utf8")).toBe("keep-me");
    expect(await fs.pathExists(path.join(targetPath, "package.json"))).toBe(false);
  });

  it("increments past existing files without modifying them", async () => {
    const projectPath = path.join(TEST_ROOT, "increment-file");
    const firstIncrementPath = `${projectPath}-1`;
    const expectedProjectPath = `${projectPath}-2`;
    await fs.writeFile(projectPath, "original", "utf8");
    await fs.writeFile(firstIncrementPath, "first-increment", "utf8");

    const result = await create(projectPath, {
      yes: true,
      install: false,
      git: false,
      directoryConflict: "increment",
    });

    if (result.isErr()) throw result.error;
    expect(result.value?.projectDirectory).toBe(expectedProjectPath);
    expect(await fs.readFile(projectPath, "utf8")).toBe("original");
    expect(await fs.readFile(firstIncrementPath, "utf8")).toBe("first-increment");
    expect(await fs.pathExists(path.join(expectedProjectPath, "package.json"))).toBe(true);
  });

  it("rejects a project path with a symbolic-link parent", async () => {
    const targetParent = path.join(TEST_ROOT, "parent-target");
    const linkedParent = path.join(TEST_ROOT, "linked-parent");
    const projectPath = path.join(linkedParent, "project");
    await fs.ensureDir(targetParent);
    await fs.symlink(targetParent, linkedParent, "dir");

    const result = await create(projectPath, {
      yes: true,
      install: false,
      git: false,
      directoryConflict: "overwrite",
    });

    if (result.isOk()) throw new Error("Expected project creation to fail");
    expect(result.error?.message).toContain("symbolic link");
    expect(await fs.pathExists(path.join(targetParent, "project"))).toBe(false);
  });

  it("rejects merge when a generated path would pass through a nested symbolic link", async () => {
    const projectPath = path.join(TEST_ROOT, "nested-symlink-project");
    const outsidePath = path.join(TEST_ROOT, "nested-symlink-target");
    await fs.ensureDir(projectPath);
    await fs.ensureDir(outsidePath);
    await fs.symlink(outsidePath, path.join(projectPath, "apps"), "dir");

    const result = await create(projectPath, {
      yes: true,
      install: false,
      git: false,
      directoryConflict: "merge",
    });

    if (result.isOk()) throw new Error("Expected project creation to fail");
    expect(result.error?.message).toContain("symbolic link");
    expect(await fs.pathExists(path.join(outsidePath, "web"))).toBe(false);
    expect(await fs.pathExists(path.join(outsidePath, "server"))).toBe(false);
  });

  it("overwrites a non-empty directory only when explicitly requested", async () => {
    const projectPath = path.join(TEST_ROOT, "overwrite-project");
    const sentinelPath = path.join(projectPath, "remove-me.txt");
    await fs.ensureDir(projectPath);
    await fs.writeFile(sentinelPath, "remove-me", "utf8");

    const result = await create(projectPath, {
      yes: true,
      install: false,
      git: false,
      directoryConflict: "overwrite",
    });

    if (result.isErr()) throw result.error;
    expect(await fs.pathExists(sentinelPath)).toBe(false);
    expect(await fs.pathExists(path.join(projectPath, "package.json"))).toBe(true);
  });

  for (const serverDeploy of ["none", "docker"] as const) {
    it(`blocks a PostgreSQL major upgrade before merging Compose with serverDeploy=${serverDeploy}`, async () => {
      const projectPath = path.join(TEST_ROOT, "postgres-merge");
      const compose = path.join(
        projectPath,
        serverDeploy === "docker" ? "" : "packages/db",
        "docker-compose.yml",
      );
      const existing = 'services:\n  postgres:\n    image: "postgres:18.3-alpine"\n';
      await fs.outputFile(compose, existing);
      const merge = () =>
        create(projectPath, {
          frontend: ["tanstack-router"],
          backend: "hono",
          runtime: "bun",
          database: "postgres",
          dbSetup: "docker",
          orm: "drizzle",
          api: "orpc",
          auth: "none",
          payments: "none",
          webDeploy: "none",
          serverDeploy,
          addons: [],
          examples: [],
          packageManager: "bun",
          git: false,
          install: false,
          directoryConflict: "merge",
        });
      const result = await merge();
      if (result.isOk()) throw new Error("Expected migration warning");
      expect(result.error.message).toContain("PostgreSQL 18");
      expect(await fs.readFile(compose, "utf8")).toBe(existing);
      expect(await fs.pathExists(path.join(projectPath, "package.json"))).toBe(false);
      await fs.remove(compose);
      const fresh = await merge();
      if (fresh.isErr()) throw fresh.error;
      const retry = await merge();
      if (retry.isErr()) throw retry.error;
    });
  }

  it("merges into a non-empty directory while preserving unrelated files", async () => {
    const projectPath = path.join(TEST_ROOT, "merge-project");
    const sentinelPath = path.join(projectPath, "keep-me.txt");
    await fs.ensureDir(projectPath);
    await fs.writeFile(sentinelPath, "keep-me", "utf8");

    const result = await create(projectPath, {
      yes: true,
      install: false,
      git: false,
      directoryConflict: "merge",
    });

    if (result.isErr()) throw result.error;
    expect(await fs.readFile(sentinelPath, "utf8")).toBe("keep-me");
    expect(await fs.pathExists(path.join(projectPath, "package.json"))).toBe(true);
  });

  it("increments past occupied directories", async () => {
    const projectPath = path.join(TEST_ROOT, "increment-project");
    const firstIncrementPath = `${projectPath}-1`;
    const expectedProjectPath = `${projectPath}-2`;
    await fs.ensureDir(projectPath);
    await fs.ensureDir(firstIncrementPath);
    await fs.writeFile(path.join(projectPath, "keep-me.txt"), "original", "utf8");
    await fs.writeFile(path.join(firstIncrementPath, "keep-me.txt"), "first", "utf8");

    const result = await create(projectPath, {
      yes: true,
      install: false,
      git: false,
      directoryConflict: "increment",
    });

    if (result.isErr()) throw result.error;
    expect(result.value?.projectDirectory).toBe(expectedProjectPath);
    expect(await fs.readFile(path.join(projectPath, "keep-me.txt"), "utf8")).toBe("original");
    expect(await fs.readFile(path.join(firstIncrementPath, "keep-me.txt"), "utf8")).toBe("first");
  });

  it("returns a conflict error without modifying a non-empty directory", async () => {
    const projectPath = path.join(TEST_ROOT, "error-project");
    const sentinelPath = path.join(projectPath, "keep-me.txt");
    await fs.ensureDir(projectPath);
    await fs.writeFile(sentinelPath, "keep-me", "utf8");

    const result = await create(projectPath, {
      yes: true,
      install: false,
      git: false,
      directoryConflict: "error",
    });

    if (result.isOk()) throw new Error("Expected project creation to fail");
    expect(DirectoryConflictError.is(result.error)).toBe(true);
    expect(result.error?.message).toContain("already exists and is not empty");
    expect(await fs.readFile(sentinelPath, "utf8")).toBe("keep-me");
    expect(await fs.pathExists(path.join(projectPath, "package.json"))).toBe(false);
  });

  it("does not clear an overwrite target during a dry run", async () => {
    const projectPath = path.join(TEST_ROOT, "dry-run-overwrite");
    const sentinelPath = path.join(projectPath, "keep-me.txt");
    await fs.ensureDir(projectPath);
    await fs.writeFile(sentinelPath, "keep-me");

    const result = await create(projectPath, {
      yes: true,
      install: false,
      git: false,
      dryRun: true,
      directoryConflict: "overwrite",
    });

    if (result.isErr()) throw result.error;
    expect(await fs.readFile(sentinelPath, "utf8")).toBe("keep-me");
    expect(await fs.pathExists(path.join(projectPath, "package.json"))).toBe(false);
  });
});
