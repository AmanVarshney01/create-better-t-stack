import { getLocalD1Owner, type ProjectConfig } from "@better-t-stack/types";

import type { VirtualFileSystem } from "../core/virtual-fs";
import { getPrismaWebsiteFramework } from "../generators/alchemy/plan";
import { addPackageDependency } from "../utils/add-deps";

export function processDeployDeps(vfs: VirtualFileSystem, config: ProjectConfig): void {
  const { webDeploy, serverDeploy, frontend, backend, addons, orm } = config;

  const isCloudflareWeb = webDeploy === "cloudflare";
  const isCloudflareServer = serverDeploy === "cloudflare";
  const isPrismaWeb = webDeploy === "prisma";
  const isPrismaServer = serverDeploy === "prisma";
  const isDockerWeb = webDeploy === "docker";
  const isVercelWeb = webDeploy === "vercel";
  const isVercelServer = serverDeploy === "vercel";
  const isBackendSelf = backend === "self";

  const prismaWebsite = getPrismaWebsiteFramework(config);
  const usesPrismaCompute = isPrismaWeb && !prismaWebsite;
  if (prismaWebsite) {
    addPackageDependency({
      vfs,
      packagePath: "apps/web/package.json",
      devDependencies: ["@alchemy.run/frontend-frameworks"],
    });
  }

  if (
    !isCloudflareWeb &&
    !isCloudflareServer &&
    !isPrismaWeb &&
    !isPrismaServer &&
    !isDockerWeb &&
    !isVercelWeb &&
    !isVercelServer
  ) {
    return;
  }

  if (isPrismaWeb && frontend.includes("solid")) {
    addPackageDependency({
      vfs,
      packagePath: "apps/web/package.json",
      dependencies: ["nitro"],
    });
  }

  if (
    isCloudflareWeb &&
    isBackendSelf &&
    orm === "prisma" &&
    (["nuxt", "svelte", "solid", "tanstack-start"] as const).some((framework) =>
      frontend.includes(framework),
    )
  ) {
    addPackageDependency({
      vfs,
      packagePath: "apps/web/package.json",
      devDependencies: ["unwasm"],
    });
  }

  if (isVercelWeb || isVercelServer) {
    // Env file parsing uses node:util; the Vercel CLI runs through the package runner
    addPackageDependency({
      vfs,
      packagePath: "package.json",
      devDependencies: ["@types/node", "tsx"],
    });
  }

  if ((isDockerWeb || isVercelWeb || usesPrismaCompute) && frontend.includes("tanstack-start")) {
    // Nitro emits the standalone server artifact consumed by Docker, Compute and Vercel.
    const webPkgPath = "apps/web/package.json";
    if (vfs.exists(webPkgPath)) {
      addPackageDependency({ vfs, packagePath: webPkgPath, dependencies: ["nitro"] });
    }
  }

  if (
    isVercelWeb &&
    frontend.includes("astro") &&
    !addons.includes("electrobun") &&
    !addons.includes("tauri")
  ) {
    // Astro needs the Vercel adapter for SSR; the default @astrojs/node
    // standalone output is not served by Vercel's astro framework preset.
    const webPkgPath = "apps/web/package.json";
    if (vfs.exists(webPkgPath)) {
      addPackageDependency({
        vfs,
        packagePath: webPkgPath,
        dependencies: ["@astrojs/vercel"],
      });
    }
  }

  if (
    isVercelWeb &&
    frontend.includes("svelte") &&
    !addons.includes("electrobun") &&
    !addons.includes("tauri")
  ) {
    // Vercel docs recommend the explicit adapter over adapter-auto resolving it at build time
    const webPkgPath = "apps/web/package.json";
    if (vfs.exists(webPkgPath)) {
      addPackageDependency({
        vfs,
        packagePath: webPkgPath,
        devDependencies: ["@sveltejs/adapter-vercel"],
      });
    }
  }

  if ((isDockerWeb || usesPrismaCompute) && frontend.includes("svelte")) {
    addPackageDependency({
      vfs,
      packagePath: "apps/web/package.json",
      devDependencies: ["@sveltejs/adapter-node"],
    });
  }

  if (isCloudflareWeb || isCloudflareServer) {
    addPackageDependency({
      vfs,
      packagePath: "package.json",
      devDependencies: ["@cloudflare/workers-types"],
    });
  }

  if (isCloudflareServer && !isBackendSelf) {
    const serverPkgPath = "apps/server/package.json";
    if (vfs.exists(serverPkgPath)) {
      addPackageDependency({
        vfs,
        packagePath: serverPkgPath,
        devDependencies: ["@types/node", "@cloudflare/workers-types"],
      });
    }
  }

  if (isCloudflareWeb) {
    const webPkgPath = "apps/web/package.json";
    if (!vfs.exists(webPkgPath)) return;

    const needsWranglerLocalD1 = getLocalD1Owner(config) === "wrangler";

    if (frontend.includes("next")) {
      // Match Alchemy's Next.js example until OpenNext 1.21 is supported.
      // https://github.com/alchemy-run/alchemy/issues/4449
      addPackageDependency({
        vfs,
        packagePath: webPkgPath,
        dependencies: ["@opennextjs/cloudflare"],
        customDependencies: { next: "16.4.6" },
        devDependencies: ["wrangler", "@cloudflare/workers-types"],
      });
    } else if (frontend.includes("svelte") || frontend.includes("astro")) {
      addPackageDependency({
        vfs,
        packagePath: webPkgPath,
        devDependencies: ["@alchemy.run/frontend-frameworks", "@cloudflare/workers-types"],
      });
    } else if (frontend.includes("nuxt")) {
      addPackageDependency({
        vfs,
        packagePath: webPkgPath,
        devDependencies: ["@alchemy.run/frontend-frameworks"],
      });
    } else if (frontend.includes("solid") && needsWranglerLocalD1) {
      addPackageDependency({
        vfs,
        packagePath: webPkgPath,
        devDependencies: ["wrangler"],
      });
    }
  }
}
