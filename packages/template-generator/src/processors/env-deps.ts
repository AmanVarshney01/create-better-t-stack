import type { ProjectConfig } from "@better-t-stack/types";
import { parse, stringify } from "yaml";

import type { VirtualFileSystem } from "../core/virtual-fs";
import {
  addPackageDependency,
  dependencyVersionMap,
  type AvailableDependencies,
} from "../utils/add-deps";

export function processEnvDeps(vfs: VirtualFileSystem, config: ProjectConfig): void {
  const hasVarlock = config.addons.includes("varlock");
  if (hasVarlock) {
    addPackageDependency({ vfs, packagePath: "package.json", devDependencies: ["varlock"] });
  } else {
    if (config.backend !== "none" && config.backend !== "convex") {
      const selfHosted = config.backend === "self";
      if ((selfHosted ? config.webDeploy : config.serverDeploy) !== "cloudflare") {
        addPackageDependency({
          vfs,
          packagePath: selfHosted ? "apps/web/package.json" : "apps/server/package.json",
          dependencies: ["dotenv"],
        });
      }
    }
    if (config.orm === "drizzle" || config.orm === "prisma") {
      addPackageDependency({
        vfs,
        packagePath: "packages/db/package.json",
        devDependencies: ["dotenv"],
      });
    }
  }
  for (const app of ["web", "server", "native"]) {
    const dependencies: AvailableDependencies[] = hasVarlock ? ["varlock"] : [];
    if (hasVarlock && app === "web" && config.webDeploy !== "cloudflare") {
      dependencies.push(
        config.frontend.includes("next")
          ? "@varlock/nextjs-integration"
          : config.frontend.includes("nuxt")
            ? "@varlock/nuxt-integration"
            : config.frontend.includes("astro")
              ? "@varlock/astro-integration"
              : "@varlock/vite-integration",
      );
    }
    if (app === "web" && config.webDeploy === "cloudflare" && config.frontend.includes("next"))
      dependencies.push("@opennextjs/cloudflare");
    if (app === "native") {
      if (hasVarlock) dependencies.push("@varlock/expo-integration");
      addPackageDependency({
        vfs,
        packagePath: "apps/native/package.json",
        devDependencies: ["babel-preset-expo"],
      });
    }
    if (dependencies.length) {
      addPackageDependency({ vfs, packagePath: `apps/${app}/package.json`, dependencies });
    }
  }
  if (hasVarlock && config.frontend.includes("next") && config.webDeploy !== "cloudflare") {
    // Next loads .env files through @next/env; it must be the same build as the config plugin.
    const version = `npm:@varlock/nextjs-integration@${dependencyVersionMap["@varlock/nextjs-integration"]}`;
    if (config.packageManager === "pnpm") {
      const path = "pnpm-workspace.yaml";
      const workspace = parse(vfs.readFile(path) ?? "") ?? {};
      workspace.overrides = { ...workspace.overrides, "@next/env": version };
      vfs.writeFile(path, stringify(workspace));
    } else {
      const pkg = vfs.readJson<{ overrides?: Record<string, string> }>("package.json")!;
      pkg.overrides = { ...pkg.overrides, "@next/env": version };
      vfs.writeJson("package.json", pkg);
    }
  }
}
