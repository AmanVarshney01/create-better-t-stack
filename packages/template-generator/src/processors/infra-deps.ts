import type { ProjectConfig } from "@better-t-stack/types";

import type { VirtualFileSystem } from "../core/virtual-fs";
import {
  ALCHEMY_PROVIDER_PACKAGES,
  createAlchemyDeploymentPlan,
  getAlchemyProviders,
  getPrismaWebsiteFramework,
} from "../generators/alchemy/plan";
import { addPackageDependency } from "../utils/add-deps";

export function processInfraDeps(vfs: VirtualFileSystem, config: ProjectConfig): void {
  const infraPath = "packages/infra/package.json";
  if (!vfs.exists(infraPath)) return;

  const { serverDeploy, webDeploy } = config;
  if (
    webDeploy === "cloudflare" &&
    config.frontend.some((f) => ["svelte", "next", "nuxt", "astro"].includes(f))
  ) {
    // The Cloudflare provider dynamically loads the framework source from the infra workspace.
    addPackageDependency({
      vfs,
      packagePath: infraPath,
      devDependencies: ["@alchemy.run/frontend-frameworks"],
    });
  }
  if (getPrismaWebsiteFramework(config)) {
    addPackageDependency({
      vfs,
      packagePath: infraPath,
      devDependencies: ["@alchemy.run/frontend-frameworks", "@vercel/nft"],
    });
  }
  if (
    ["cloudflare", "prisma"].includes(serverDeploy) ||
    ["cloudflare", "prisma"].includes(webDeploy) ||
    config.addons.includes("axiom")
  ) {
    addPackageDependency({
      vfs,
      packagePath: infraPath,
      devDependencies: [
        "alchemy",
        "effect",
        "@effect/platform-node",
        "@effect/platform-bun",
        config.addons.includes("varlock") ? "varlock" : "dotenv",
        ...getAlchemyProviders(createAlchemyDeploymentPlan(config)).map(
          (provider) => ALCHEMY_PROVIDER_PACKAGES[provider],
        ),
      ],
    });
  }
}
