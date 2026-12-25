import fs from "node:fs/promises";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";

import type { VirtualFile, VirtualFileTree, VirtualNode } from "@better-t-stack/template-generator";
import { assertSafeWritePath } from "@better-t-stack/template-generator/fs-writer";
import { Result } from "better-result";
import { parse } from "yaml";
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

const composeSchema = z.object({
  name: z.string().optional(),
  volumes: z.unknown().optional(),
  services: z.object({
    postgres: z.object({
      image: z.string().optional(),
      volumes: z.unknown().optional(),
    }),
  }),
});

function postgresSettings(content: string) {
  const compose = composeSchema.parse(parse(content, { prettyErrors: false }));
  const { image, volumes } = compose.services.postgres;
  // Only literal tags establish a major. Compose can interpolate tags at launch.
  const major = image?.match(
    /^(?:docker\.io\/(?:library\/)?)?postgres:(\d+)(?:\.\d+)*(?:-[\w.-]+)?$/,
  )?.[1];
  return {
    major,
    storage: { project: compose.name, mounts: volumes, volumes: compose.volumes },
  };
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
      const current = postgresSettings(await fs.readFile(target, "utf8"));
      const next = postgresSettings(compose.content);
      if (!current.major || !next.major) {
        return `Cannot verify the PostgreSQL version in ${compose.path}. Use a literal PostgreSQL image tag matching the data volume before merging.`;
      }
      if (current.major !== next.major) {
        return `Cannot merge ${compose.path} from PostgreSQL ${current.major} to ${next.major}. Back up and migrate the database to a new volume. See https://www.better-t-stack.dev/docs/guides/docker#upgrading-an-existing-postgresql-volume`;
      }
      if (!isDeepStrictEqual(current.storage, next.storage)) {
        return `Cannot merge ${compose.path} because the PostgreSQL volume configuration differs. Generate into a separate directory and merge changes manually, keeping your verified volume.`;
      }
    },
    catch: (cause) => cause as NodeJS.ErrnoException,
  });
  if (check.isOk()) return check.value;
  if (check.error.code !== "ENOENT")
    return `Cannot verify the PostgreSQL configuration in ${compose.path}. Check the Compose file before merging.`;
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
