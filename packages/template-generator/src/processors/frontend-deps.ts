import type { ProjectConfig } from "@better-t-stack/types";

import type { VirtualFileSystem } from "../core/virtual-fs";
import { getPrismaWebsiteFramework } from "../generators/alchemy/plan";
import { addPackageDependency } from "../utils/add-deps";

export function processFrontendDeps(vfs: VirtualFileSystem, config: ProjectConfig): void {
  const { addons, frontend, webDeploy } = config;

  if (
    !frontend.includes("astro") ||
    addons.includes("electrobun") ||
    addons.includes("tauri") ||
    webDeploy === "cloudflare" ||
    getPrismaWebsiteFramework(config) ||
    webDeploy === "vercel"
  ) {
    return;
  }

  const webPackagePath = "apps/web/package.json";
  if (!vfs.exists(webPackagePath)) return;

  addPackageDependency({
    vfs,
    packagePath: webPackagePath,
    dependencies: ["@astrojs/node"],
  });
}
