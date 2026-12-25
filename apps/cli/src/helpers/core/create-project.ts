import path from "node:path";

import { generate, EMBEDDED_TEMPLATES } from "@better-t-stack/template-generator";
import { writeTree } from "@better-t-stack/template-generator/fs-writer";
import { log } from "@clack/prompts";
import { Result } from "better-result";
import { execa } from "execa";
import fs from "fs-extra";
import pc from "picocolors";

import type { DbSetupOptions, ProjectConfig } from "../../types";
import { isSilent } from "../../utils/context";
import { ProjectCreationError } from "../../utils/errors";
import { formatProject } from "../../utils/file-formatter";
import { getLatestCLIVersion } from "../../utils/get-latest-cli-version";
import {
  beginInterruptibleScope,
  endInterruptibleScope,
  getInterruptSignal,
  getStepFailures,
  startInterruptibleStep,
  wasAnyStepInterrupted,
  wasInterrupted,
} from "../../utils/interrupt";
import { runOptionalStep } from "../../utils/optional-step";
import { cliLog } from "../../utils/terminal-output";
import { setupAddons } from "../addons/addons-setup";
import { inspectEvlogWorker } from "../addons/evlog-setup";
import { setupDatabase } from "../core/db-setup";
import { findPostgresConflict } from "../database-providers/docker-compose-setup";
import { initializeGit } from "./git";
import { installDependencies } from "./install-dependencies";
import { displayPostInstallInstructions } from "./post-installation";

export interface CreateProjectOptions {
  manualDb?: boolean;
  dbSetupOptions?: DbSetupOptions;
  packageManagerVersion: string;
}

export interface CreateProjectOutcome {
  projectDir: string;
  install: "installed" | "skipped" | "cancelled" | "failed";
  installError: ProjectCreationError | null;
  interrupted: boolean;
  stepFailures: string[];
}

/**
 * Creates a new project with the given configuration.
 * A failed dependency install is returned in the outcome instead of failing, since the project
 * is already on disk by then.
 */
export async function createProject(
  options: ProjectConfig,
  cliInput: CreateProjectOptions,
): Promise<Result<CreateProjectOutcome, ProjectCreationError>> {
  return Result.gen(async function* () {
    const projectDir = options.projectDir;

    const formatWithUltracite = yield* Result.await(
      Result.tryPromise({
        try: async () => {
          await fs.ensureDir(projectDir);
          // Ultracite applies project-wide fixes. Never run it over a merged directory.
          return (
            options.install &&
            options.addons.includes("ultracite") &&
            (await fs.readdir(projectDir)).length === 0
          );
        },
        catch: (e) =>
          new ProjectCreationError({
            phase: "directory-setup",
            message: `Failed to create project directory: ${e instanceof Error ? e.message : String(e)}`,
            cause: e,
          }),
      }),
    );

    const { conflict } = await inspectEvlogWorker(options);
    if (conflict) {
      return Result.err(new ProjectCreationError({ phase: "addons-setup", message: conflict }));
    }

    const tree = yield* Result.await(
      generate({
        config: options,
        templates: EMBEDDED_TEMPLATES,
        version: getLatestCLIVersion(),
      }).then((result) =>
        result.mapError(
          (e) =>
            new ProjectCreationError({
              phase: e.phase || "template-generation",
              message: e.message,
              cause: e,
            }),
        ),
      ),
    );

    const postgresConflict = await findPostgresConflict(tree);
    if (postgresConflict) {
      return Result.err(
        new ProjectCreationError({ phase: "database-setup", message: postgresConflict }),
      );
    }

    yield* Result.await(
      writeTree(tree, projectDir).then((result) =>
        result.mapError(
          (e) =>
            new ProjectCreationError({
              phase: "file-writing",
              message: e.message,
              cause: e,
            }),
        ),
      ),
    );

    yield* Result.await(
      setPackageManagerVersion(projectDir, options.packageManager, cliInput.packageManagerVersion),
    );

    // Files are on disk from here: Ctrl-C only stops the current step
    beginInterruptibleScope();
    try {
      return yield* runPostScaffoldSteps(options, cliInput, formatWithUltracite);
    } finally {
      endInterruptibleScope();
    }
  });
}

async function* runPostScaffoldSteps(
  options: ProjectConfig,
  cliInput: CreateProjectOptions,
  formatWithUltracite: boolean,
) {
  const { projectDir } = options;
  if (options.backend !== "convex" && options.database !== "none") {
    yield* Result.await(
      Result.tryPromise({
        try: () => setupDatabase(options, cliInput),
        catch: (e) =>
          new ProjectCreationError({
            phase: "database-setup",
            message: `Failed to setup database: ${e instanceof Error ? e.message : String(e)}`,
            cause: e,
          }),
      }),
    );
  }

  if (options.addons.length > 0 && options.addons[0] !== "none") {
    yield* Result.await(
      Result.tryPromise({
        try: () => setupAddons(options),
        catch: (e) =>
          new ProjectCreationError({
            phase: "addons-setup",
            message: `Failed to setup addons: ${e instanceof Error ? e.message : String(e)}`,
            cause: e,
          }),
      }),
    );
  }

  startInterruptibleStep();
  yield* Result.await(formatProject(projectDir, getInterruptSignal()));
  if (wasInterrupted()) cliLog.warn(pc.yellow("Formatting cancelled."));

  if (!isSilent()) log.success("Project scaffolded");

  let install: CreateProjectOutcome["install"] = "skipped";
  let installError: ProjectCreationError | null = null;
  if (options.install) {
    const installResult = await installDependencies({
      projectDir,
      packageManager: options.packageManager,
    });
    if (installResult.isErr()) {
      install = "failed";
      installError = installResult.error;
    } else {
      install = installResult.value;
    }
  }

  if (formatWithUltracite && install === "installed") {
    await runOptionalStep(
      () =>
        Result.tryPromise({
          try: async () => {
            const pkg = await fs.readJson(path.join(projectDir, "package.json"));
            if (!pkg.scripts?.fix) return;
            await execa(options.packageManager, ["run", "fix"], {
              cwd: projectDir,
              cancelSignal: getInterruptSignal(),
            });
          },
          catch: (cause) =>
            new ProjectCreationError({
              phase: "formatting",
              message: `Ultracite reported remaining issues. Run ${options.packageManager} run check for details.`,
              cause,
            }),
        }),
      "Ultracite formatting cancelled.",
    );
  }

  await runOptionalStep(
    () => initializeGit(projectDir, options.git, getInterruptSignal()),
    "Git initialization cancelled.",
  );

  if (!isSilent()) {
    await displayPostInstallInstructions({
      ...options,
      depsInstalled: install === "installed",
    });
  }

  return Result.ok({
    projectDir,
    install,
    installError,
    interrupted: wasAnyStepInterrupted(),
    stepFailures: getStepFailures(),
  });
}

async function setPackageManagerVersion(
  projectDir: string,
  packageManager: ProjectConfig["packageManager"],
  version: string,
): Promise<Result<void, ProjectCreationError>> {
  const pkgJsonPath = path.join(projectDir, "package.json");

  if (!(await fs.pathExists(pkgJsonPath))) {
    return Result.ok(undefined);
  }

  return Result.tryPromise({
    try: async () => {
      const pkgJson = await fs.readJson(pkgJsonPath);
      pkgJson.packageManager = `${packageManager}@${version}`;
      await fs.writeJson(pkgJsonPath, pkgJson, { spaces: 2 });
    },
    catch: (e) =>
      new ProjectCreationError({
        phase: "package-manager-version",
        message: `Failed to set package manager version: ${e instanceof Error ? e.message : String(e)}`,
        cause: e,
      }),
  });
}
