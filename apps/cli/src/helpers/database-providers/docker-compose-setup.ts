import fs from "node:fs/promises";
import path from "node:path";

import type { VirtualFile, VirtualFileTree, VirtualNode } from "@better-t-stack/template-generator";
import { assertSafeWritePath } from "@better-t-stack/template-generator/fs-writer";
import { Result } from "better-result";
import { parseDocument } from "yaml";
import z from "zod";

import type { Database, ProjectConfig } from "../../types";
import { addEnvVariablesToFile, type EnvVariable } from "../../utils/env-utils";
import { DatabaseSetupError } from "../../utils/errors";

function findComposeFile(node: VirtualNode): VirtualFile | undefined {
  if (node.type === "file") return node.name === "docker-compose.yml" ? node : undefined;
  for (const child of node.children) {
    const file = findComposeFile(child);
    if (file) return file;
  }
}

function postgresMajor(content: string) {
  const document = parseDocument(content);
  if (document.errors.length) throw document.errors[0];
  const image = z
    .string()
    .optional()
    .parse(document.getIn(["services", "postgres", "image"]));
  return image?.match(/(?:^|\/)postgres:(\d+)\b/)?.[1];
}

// A Compose merge keeps the named volume. Changing the image cannot upgrade its data.
export async function findPostgresConflict(tree: VirtualFileTree) {
  const { database, dbSetup, projectDir } = tree.config;
  if (database !== "postgres" || dbSetup !== "docker") return;
  const compose = findComposeFile(tree.root);
  if (!compose) return;
  const target = path.join(projectDir, compose.path);
  const check = await Result.tryPromise({
    try: async () => {
      await assertSafeWritePath(projectDir, target);
      const current = postgresMajor(await fs.readFile(target, "utf8"));
      const next = postgresMajor(compose.content);
      if (current && next && current !== next) {
        return `Cannot merge ${compose.path} from PostgreSQL ${current} to ${next}. Back up and migrate the database to a new volume, then update the image and retry. See https://www.better-t-stack.dev/docs/guides/docker#upgrading-an-existing-postgresql-volume`;
      }
    },
    catch: (cause) => cause as NodeJS.ErrnoException,
  });
  if (check.isOk()) return check.value;
  if (check.error.code !== "ENOENT") return `Cannot verify ${compose.path}: ${check.error.message}`;
}

export async function setupDockerCompose(
  config: ProjectConfig,
): Promise<Result<void, DatabaseSetupError>> {
  const { database, projectDir, projectName, backend } = config;

  if (database === "none" || database === "sqlite") {
    return Result.ok(undefined);
  }

  const result = await Result.tryPromise({
    try: async () => {
      await writeEnvFile(projectDir, database, projectName, backend);
    },
    catch: (e) =>
      new DatabaseSetupError({
        provider: "docker-compose",
        message: `Failed to setup docker compose env: ${e instanceof Error ? e.message : String(e)}`,
        cause: e,
      }),
  });

  return result.isErr() ? result : Result.ok(undefined);
}

async function writeEnvFile(
  projectDir: string,
  database: Database,
  projectName: string,
  backend?: string,
) {
  const targetApp = backend === "self" ? "apps/web" : "apps/server";
  const envPath = path.join(projectDir, targetApp, ".env");
  const variables: EnvVariable[] = [
    {
      key: "DATABASE_URL",
      value: getDatabaseUrl(database, projectName),
      condition: true,
    },
  ];
  await addEnvVariablesToFile(envPath, variables);
}

function getDatabaseUrl(database: Database, projectName: string) {
  switch (database) {
    case "postgres":
      return `postgresql://postgres:password@localhost:5432/${projectName}`;
    case "mysql":
      return `mysql://user:password@localhost:3306/${projectName}`;
    case "mongodb":
      return `mongodb://root:password@localhost:27017/${projectName}?authSource=admin`;
    default:
      return "";
  }
}
