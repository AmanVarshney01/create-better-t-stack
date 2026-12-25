import { describe, expect, it } from "bun:test";
import { tmpdir } from "node:os";
import path from "node:path";

import fs from "fs-extra";

import { create } from "../src";
import {
  getPackageManagerCommand,
  runCommand,
  runWorkspaceTypeChecks,
  sampleTimeoutMs,
} from "./generated-builds/harness";
import {
  bootAndValidatePrismaWebsite,
  bootAndValidatePrismaServer,
  bootAndValidateAxiomRuntime,
  bootAndValidateNuxtAuthRuntime,
  bootAndValidatePrismaWebArtifact,
  prismaNextEnvKey,
  bootAndValidateSolidDevRuntime,
  bootAndValidateSolidRuntime,
  bootAndValidateStartAuthRuntime,
  bootAndValidateStartCsrf,
  validateAiRuntime,
  validateBiomeConfig,
  validateCloudflareWebsite,
  validatePwaBuildArtifacts,
  validateSolidBuildArtifacts,
  writeNuxtSsrAuthProbe,
  writeOrpcInferenceChecks,
  writeStartCsrfProbe,
  writeSvelteHookTypeChecks,
  prepareManagedDatabase,
  writeSyntheticBuildConfig,
} from "./generated-builds/probes";
import { getSelectedBuildSamples } from "./generated-builds/samples";
import { SMOKE_DIR } from "./setup";

// Generated projects install real dependencies, typecheck, build and, where a
// sample asks for it, boot. Run with BTS_BUILD_SAMPLES=1. CI shards the samples
// with BTS_BUILD_SAMPLE_SHARD=n/N, and BTS_BUILD_SAMPLE_FILTER selects by name.
const shouldRunBuildSamples = process.env.BTS_BUILD_SAMPLES === "1";

if (shouldRunBuildSamples) {
  process.env.BTS_SKIP_EXTERNAL_COMMANDS = "1";
  process.env.BTS_TEST_MODE = "1";
}

describe.skipIf(!shouldRunBuildSamples)("Generated project install/build samples", () => {
  for (const sample of shouldRunBuildSamples ? getSelectedBuildSamples() : []) {
    it(
      `installs dependencies and builds ${sample.name}`,
      async () => {
        const scaffoldDir = path.join(SMOKE_DIR, "generated-builds", sample.name);
        const buildRoot = await fs.mkdtemp(path.join(tmpdir(), "bts-build-"));
        const projectDir = path.join(buildRoot, sample.name);

        try {
          // The CLI only writes inside cwd. Install and build outside the parent
          // monorepo so its workspace and node_modules can't affect the sample.
          const createResult = await create(scaffoldDir, sample.config);
          expect(createResult.isOk()).toBe(true);
          await fs.move(scaffoldDir, projectDir);
          await writeSyntheticBuildConfig(projectDir);
          await writeStartCsrfProbe(sample, projectDir);

          const install = getPackageManagerCommand(sample.packageManager, "install");
          await runCommand(sample.name, projectDir, install.command, install.args);
          await prepareManagedDatabase(sample, projectDir);
          await validateBiomeConfig(sample, projectDir);
          if (await fs.pathExists(path.join(projectDir, "packages/infra/alchemy.run.ts"))) {
            await runCommand(
              sample.name,
              path.join(projectDir, "packages/infra"),
              sample.packageManager,
              ["run", "dev", ...(sample.packageManager === "npm" ? ["--"] : []), "--help"],
            );
          }
          if (sample.config.orm === "prisma") {
            const generatedClient = path.join(projectDir, "packages/db/prisma/generated/client.ts");
            expect(await fs.pathExists(generatedClient)).toBe(false);
            await runCommand(
              sample.name,
              path.join(projectDir, "packages/db"),
              sample.packageManager,
              ["run", "db:generate"],
            );
            expect(await fs.pathExists(generatedClient)).toBe(true);
          }
          if (sample.checks.includes("auth-generate")) {
            await runCommand(sample.name, projectDir, sample.packageManager, [
              "run",
              "auth:generate",
            ]);
          }
          const restoreTypeFixtures = sample.checks.includes("scaffold-types-only")
            ? undefined
            : await writeOrpcInferenceChecks(sample, projectDir);
          await writeNuxtSsrAuthProbe(sample, projectDir);
          const restoreSvelteHookTypes = await writeSvelteHookTypeChecks(sample, projectDir);
          try {
            await runWorkspaceTypeChecks(sample.name, projectDir, sample.packageManager);
          } finally {
            // Build and boot the scaffold without the compile-only custom auth field.
            await restoreTypeFixtures?.();
            await restoreSvelteHookTypes?.();
          }
          const build = getPackageManagerCommand(sample.packageManager, "build");
          const envKey = prismaNextEnvKey(sample);
          if (envKey) process.env._VARLOCK_ENV_KEY = envKey;
          try {
            await runCommand(sample.name, projectDir, build.command, build.args);
          } finally {
            delete process.env._VARLOCK_ENV_KEY;
          }
          await validateAiRuntime(sample, projectDir);
          await bootAndValidatePrismaWebArtifact(sample, projectDir);
          await bootAndValidatePrismaWebsite(sample, projectDir);
          await bootAndValidatePrismaServer(sample, projectDir);
          await bootAndValidateAxiomRuntime(sample, projectDir);
          await bootAndValidateStartAuthRuntime(sample, projectDir);
          await bootAndValidateStartCsrf(sample, projectDir);
          await bootAndValidateNuxtAuthRuntime(sample, projectDir);
          await bootAndValidateSolidDevRuntime(sample, projectDir);
          await bootAndValidateSolidRuntime(sample, projectDir);
          await validateCloudflareWebsite(sample, projectDir);
          await validateSolidBuildArtifacts(sample, projectDir);
          await validatePwaBuildArtifacts(sample, projectDir);
          if (sample.config.frontend?.some((frontend) => frontend.startsWith("native-"))) {
            // Exercise Metro/Babel and platform imports as well as TypeScript.
            // This exports JS bundles; it does not compile or sign native binaries.
            for (const platform of ["ios", "android"]) {
              await runCommand(sample.name, path.join(projectDir, "apps/native"), "bun", [
                "x",
                "--no-install",
                "expo",
                "export",
                "--platform",
                platform,
              ]);
            }
          }
        } finally {
          await Promise.all([fs.remove(scaffoldDir), fs.remove(buildRoot)]);
        }
      },
      sampleTimeoutMs,
    );
  }
});
