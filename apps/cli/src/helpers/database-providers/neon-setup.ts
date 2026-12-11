import path from "node:path";

import { isCancel, select, text } from "@clack/prompts";
import { Result } from "better-result";
import { $ } from "execa";
import fs from "fs-extra";
import pc from "picocolors";
import { z } from "zod";

import { NEON_REFERRAL_URL } from "../../constants";
import { DbSetupModeSchema, NeonSetupMethodSchema } from "../../types";
import type { PackageManager, ProjectConfig } from "../../types";
import { isSilent } from "../../utils/context";
import { addEnvVariablesToFile, type EnvVariable } from "../../utils/env-utils";
import {
  DatabaseSetupError,
  databaseSetupError,
  UserCancelledError,
  userCancelled,
} from "../../utils/errors";
import { shouldSkipExternalCommands } from "../../utils/external-commands";
import { getPackageExecutionArgs, getPackageRunnerPrefix } from "../../utils/package-runner";
import { cliLog, createSpinner } from "../../utils/terminal-output";
import {
  type DatabaseSetupCliOptions,
  type DbSetupMode,
  resolveDbSetupMode,
} from "../core/db-setup-options";

type NeonConfig = {
  connectionString: string;
  projectId: string;
  dbName: string;
  roleName: string;
};

type NeonRegion = {
  label: string;
  value: string;
};

type NeonSetupResult = Result<void, DatabaseSetupError | UserCancelledError>;
type NeonSetupMethod = "neon-new" | "neon" | "neondb" | "neonctl";

const NEON_REGIONS: NeonRegion[] = [
  { label: "AWS US East (N. Virginia)", value: "aws-us-east-1" },
  { label: "AWS US East (Ohio)", value: "aws-us-east-2" },
  { label: "AWS US West (Oregon)", value: "aws-us-west-2" },
  { label: "AWS Europe (Frankfurt)", value: "aws-eu-central-1" },
  { label: "AWS Asia Pacific (Singapore)", value: "aws-ap-southeast-1" },
  { label: "AWS Asia Pacific (Sydney)", value: "aws-ap-southeast-2" },
  { label: "Azure East US 2 region (Virginia)", value: "azure-eastus2" },
];

async function executeNeonCommand(
  commandArgs: string[],
  spinnerText?: string,
): Promise<Result<{ stdout: string; stderr: string }, DatabaseSetupError>> {
  const s = createSpinner();

  if (spinnerText) s.start(spinnerText);

  return Result.tryPromise({
    try: async () => {
      const result = await $`${commandArgs}`;
      if (spinnerText)
        s.stop(pc.green(spinnerText.replace("...", "").replace("ing ", "ed ").trim()));
      return result;
    },
    catch: (e) => {
      if (s) s.stop(pc.red(`Failed: ${spinnerText || "Command execution"}`));
      return new DatabaseSetupError({
        provider: "neon",
        message: `Command failed: ${e instanceof Error ? e.message : String(e)}`,
        cause: e,
      });
    },
  });
}

export function getNeonProjectCreateArgs(
  packageManager: PackageManager,
  projectName: string,
  regionId: string,
) {
  return [
    ...getPackageRunnerPrefix(packageManager),
    "neon@latest",
    "projects",
    "create",
    "--name",
    projectName,
    "--region-id",
    regionId,
    "--output",
    "json",
  ];
}

async function createNeonProject(
  projectName: string,
  regionId: string,
  packageManager: PackageManager,
): Promise<Result<NeonConfig, DatabaseSetupError>> {
  const execResult = await executeNeonCommand(
    getNeonProjectCreateArgs(packageManager, projectName, regionId),
    `Creating Neon project "${projectName}"...`,
  );

  if (execResult.isErr()) {
    return Result.err(execResult.error);
  }

  const parseResult = Result.try({
    try: () => JSON.parse(execResult.value.stdout),
    catch: (e) =>
      new DatabaseSetupError({
        provider: "neon",
        message: `Failed to parse Neon response: ${e instanceof Error ? e.message : String(e)}`,
        cause: e,
      }),
  });

  if (parseResult.isErr()) {
    return Result.err(parseResult.error);
  }

  const response = parseResult.value;

  if (response.project && response.connection_uris && response.connection_uris.length > 0) {
    const projectId = response.project.id;
    const connectionUri = response.connection_uris[0].connection_uri;
    const params = response.connection_uris[0].connection_parameters;

    return Result.ok({
      connectionString: connectionUri,
      projectId: projectId,
      dbName: params.database,
      roleName: params.role,
    });
  }

  return databaseSetupError("neon", "Failed to extract connection information from Neon response");
}

async function writeEnvFile(
  projectDir: string,
  backend: ProjectConfig["backend"],
  config?: NeonConfig,
): Promise<Result<void, DatabaseSetupError>> {
  return Result.tryPromise({
    try: async () => {
      const targetApp = backend === "self" ? "apps/web" : "apps/server";
      const envPath = path.join(projectDir, targetApp, ".env");
      const variables: EnvVariable[] = [
        {
          key: "DATABASE_URL",
          value:
            config?.connectionString ??
            "postgresql://postgres:postgres@localhost:5432/mydb?schema=public",
          condition: true,
        },
      ];
      await addEnvVariablesToFile(envPath, variables);
    },
    catch: (e) =>
      new DatabaseSetupError({
        provider: "neon",
        message: `Failed to update .env file: ${e instanceof Error ? e.message : String(e)}`,
        cause: e,
      }),
  });
}

async function setupWithNeonDb(
  projectDir: string,
  packageManager: PackageManager,
  backend: ProjectConfig["backend"],
): Promise<Result<void, DatabaseSetupError>> {
  const s = createSpinner();
  s.start("Creating Neon database using neon-new...");

  const targetApp = backend === "self" ? "apps/web" : "apps/server";
  const targetDir = path.join(projectDir, targetApp);

  const ensureDirResult = await Result.tryPromise({
    try: () => fs.ensureDir(targetDir),
    catch: (e) =>
      new DatabaseSetupError({
        provider: "neon",
        message: `Failed to create directory: ${e instanceof Error ? e.message : String(e)}`,
        cause: e,
      }),
  });

  if (ensureDirResult.isErr()) {
    s.stop(pc.red("Failed to create directory"));
    return ensureDirResult;
  }

  const packageArgs = getPackageExecutionArgs(
    packageManager,
    `neon-new@latest --yes --ref "sbA3tIe"`,
  );

  return Result.tryPromise({
    try: async () => {
      await $({ cwd: targetDir })`${packageArgs}`;
      s.stop(pc.green("Neon database created successfully!"));
    },
    catch: (e) => {
      s.stop(pc.red("Failed to create database with neon-new"));
      return new DatabaseSetupError({
        provider: "neon",
        message: `Failed to create database with neon-new: ${e instanceof Error ? e.message : String(e)}`,
        cause: e,
      });
    },
  });
}

function displayManualSetupInstructions(target: "apps/web" | "apps/server") {
  cliLog.info(`Manual Neon PostgreSQL Setup Instructions:

1. Get Neon with Better T Stack referral: ${NEON_REFERRAL_URL}
2. Create a new project from the dashboard
3. Get your connection string
4. Add the database URL to the .env file in ${target}/.env

DATABASE_URL="your_connection_string"`);
}

export async function setupNeonPostgres(
  config: ProjectConfig,
  cliInput?: DatabaseSetupCliOptions,
): Promise<NeonSetupResult> {
  const { packageManager, projectDir, backend } = config;
  const setupMode = resolveDbSetupMode("neon", {
    manualDb: cliInput?.manualDb,
    dbSetupOptions: cliInput?.dbSetupOptions ?? config.dbSetupOptions,
  });
  const target: "apps/web" | "apps/server" = backend === "self" ? "apps/web" : "apps/server";

  if (shouldSkipExternalCommands()) {
    const envResult = await writeEnvFile(projectDir, backend);
    if (envResult.isErr()) {
      return envResult;
    }
    displayManualSetupInstructions(target);
    return Result.ok(undefined);
  }

  if (setupMode === "manual") {
    const envResult = await writeEnvFile(projectDir, backend);
    if (envResult.isErr()) {
      return envResult;
    }
    displayManualSetupInstructions(target);
    return Result.ok(undefined);
  }

  let selectedMode: DbSetupMode | undefined = setupMode;

  if (!selectedMode) {
    if (isSilent()) {
      selectedMode = "manual";
    } else {
      const promptedMode = await select<DbSetupMode>({
        message: "Neon setup: choose mode",
        options: [
          {
            label: "Automatic",
            value: "auto",
            hint: "Automated setup with provider CLI, sets .env",
          },
          {
            label: "Manual",
            value: "manual",
            hint: "Manual setup, add env vars yourself",
          },
        ],
        initialValue: "auto",
      });

      if (isCancel(promptedMode)) {
        return userCancelled("Operation cancelled");
      }

      selectedMode = DbSetupModeSchema.parse(promptedMode);
    }
  }

  if (selectedMode === "manual") {
    const envResult = await writeEnvFile(projectDir, backend);
    if (envResult.isErr()) {
      return envResult;
    }
    displayManualSetupInstructions(target);
    return Result.ok(undefined);
  }

  let setupMethod: NeonSetupMethod | undefined =
    cliInput?.dbSetupOptions?.neon?.method ?? config.dbSetupOptions?.neon?.method;

  if (!setupMethod) {
    if (isSilent()) {
      setupMethod = "neon-new";
    } else {
      const promptedSetupMethod = await select<"neon-new" | "neon">({
        message: "Choose your Neon setup method:",
        options: [
          {
            label: "Quick setup with neon-new",
            value: "neon-new",
            hint: "fastest, no auth required",
          },
          {
            label: "Custom setup with Neon CLI",
            value: "neon",
            hint: "More control - choose project name and region",
          },
        ],
        initialValue: "neon-new",
      });

      if (isCancel(promptedSetupMethod)) {
        return userCancelled("Operation cancelled");
      }

      setupMethod = NeonSetupMethodSchema.parse(promptedSetupMethod);
    }
  }

  if (setupMethod === "neon-new" || setupMethod === "neondb") {
    const neonDbResult = await setupWithNeonDb(projectDir, packageManager, backend);
    if (neonDbResult.isErr()) {
      cliLog.error(pc.red(neonDbResult.error.message));
      const envResult = await writeEnvFile(projectDir, backend);
      if (envResult.isErr()) {
        return envResult;
      }
      displayManualSetupInstructions(target);
      return Result.ok(undefined);
    }

    cliLog.info(`Get Neon with Better T Stack referral: ${pc.cyan(NEON_REFERRAL_URL)}`);
    return Result.ok(undefined);
  }

  const suggestedProjectName = path.basename(projectDir);
  let projectName =
    cliInput?.dbSetupOptions?.neon?.projectName ?? config.dbSetupOptions?.neon?.projectName;

  if (!projectName) {
    if (isSilent()) {
      projectName = suggestedProjectName;
    } else {
      const promptedProjectName = await text({
        message: "Enter a name for your Neon project:",
        defaultValue: suggestedProjectName,
        initialValue: suggestedProjectName,
      });

      if (isCancel(promptedProjectName)) {
        return userCancelled("Operation cancelled");
      }

      projectName = promptedProjectName as string;
    }
  }

  let regionId = cliInput?.dbSetupOptions?.neon?.regionId ?? config.dbSetupOptions?.neon?.regionId;

  if (!regionId) {
    if (isSilent()) {
      regionId = NEON_REGIONS[0]!.value;
    } else {
      const promptedRegionId = await select({
        message: "Select a region for your Neon project:",
        options: NEON_REGIONS,
        initialValue: NEON_REGIONS[0].value,
      });

      if (isCancel(promptedRegionId)) {
        return userCancelled("Operation cancelled");
      }

      regionId = z.string().parse(promptedRegionId);
    }
  }

  const neonConfigResult = await createNeonProject(projectName, regionId, packageManager);

  if (neonConfigResult.isErr()) {
    cliLog.error(pc.red(neonConfigResult.error.message));
    const envResult = await writeEnvFile(projectDir, backend);
    if (envResult.isErr()) {
      return envResult;
    }
    displayManualSetupInstructions(target);
    return Result.ok(undefined);
  }

  const finalSpinner = createSpinner();
  finalSpinner.start("Configuring database connection");

  const envResult = await writeEnvFile(projectDir, backend, neonConfigResult.value);
  if (envResult.isErr()) {
    finalSpinner.stop(pc.red("Failed to configure database connection"));
    return envResult;
  }

  finalSpinner.stop("Neon database configured!");
  cliLog.info(`Get Neon with Better T Stack referral: ${pc.cyan(NEON_REFERRAL_URL)}`);
  return Result.ok(undefined);
}
