import {
  isAlchemyDeployTarget,
  usesAlchemyManagedDatabase,
  webFrontends,
  type Frontend,
  type ProjectConfig,
  type WebFrontend,
} from "@better-t-stack/types";

export type DeployedWebFramework = Exclude<WebFrontend, "none">;

export type ManagedDatabasePlan =
  | { kind: "none" }
  | { kind: "neon"; orm: "drizzle" | "prisma" }
  | {
      kind: "planetscale-postgres";
      orm: "drizzle" | "prisma";
    }
  | {
      kind: "planetscale-mysql";
      orm: "drizzle" | "prisma";
    }
  | {
      kind: "prisma-postgres";
      orm: "drizzle" | "prisma";
    };

export type AlchemyWebPlan =
  | { target: "none" }
  | {
      target: "cloudflare" | "prisma";
      framework: DeployedWebFramework;
      topology: "self" | "split";
    };

export type AlchemyServerPlan = { target: "none" } | { target: "cloudflare" | "prisma" };

export type AlchemyDeploymentPlan = {
  config: ProjectConfig;
  managedDatabase: ManagedDatabasePlan;
  web: AlchemyWebPlan;
  server: AlchemyServerPlan;
  hasCloudflare: boolean;
  hasPrismaDeploy: boolean;
  hasAlchemyManagedDatabase: boolean;
  hasD1Resource: boolean;
  hasAxiom: boolean;
  hasAxiomServerRuntime: boolean;
  hasAxiomWebRuntime: boolean;
  hasAxiomVercelRuntime: boolean;
  needsStandaloneServerDev: boolean;
  needsStandaloneWebDev: boolean;
};

const AXIOM_SERVER_BACKENDS: readonly ProjectConfig["backend"][] = [
  "hono",
  "express",
  "fastify",
  "elysia",
];

const AXIOM_WEB_FRONTENDS: readonly Frontend[] = [
  "next",
  "tanstack-start",
  "nuxt",
  "svelte",
  "astro",
];

function isDeployedWebFramework(frontend: Frontend): frontend is DeployedWebFramework {
  return (webFrontends as readonly Frontend[]).includes(frontend);
}

function getDeployedWebFramework(config: ProjectConfig): DeployedWebFramework {
  const framework = config.frontend.find(isDeployedWebFramework);

  if (!framework) {
    throw new Error(
      `Alchemy web deployment requires a web framework, received: ${config.frontend}`,
    );
  }

  return framework;
}

function createManagedDatabasePlan(config: ProjectConfig): ManagedDatabasePlan {
  if (!usesAlchemyManagedDatabase(config)) return { kind: "none" };
  if (config.orm !== "drizzle" && config.orm !== "prisma") {
    throw new Error(`Alchemy managed databases require Drizzle or Prisma, received: ${config.orm}`);
  }

  if (config.dbSetup === "neon") {
    return { kind: "neon", orm: config.orm };
  }

  if (config.dbSetup === "prisma-postgres") {
    return { kind: "prisma-postgres", orm: config.orm };
  }

  if (config.dbSetup === "planetscale" && config.database === "postgres") {
    return { kind: "planetscale-postgres", orm: config.orm };
  }

  if (config.dbSetup === "planetscale" && config.database === "mysql") {
    return { kind: "planetscale-mysql", orm: config.orm };
  }

  throw new Error(
    `Unsupported Alchemy managed database combination: ${config.dbSetup}/${config.database}`,
  );
}

export function createAlchemyDeploymentPlan(config: ProjectConfig): AlchemyDeploymentPlan {
  const hasCloudflare = config.webDeploy === "cloudflare" || config.serverDeploy === "cloudflare";
  const hasPrismaDeploy = config.webDeploy === "prisma" || config.serverDeploy === "prisma";
  const hasAlchemyManagedDatabase = usesAlchemyManagedDatabase(config);
  const hasAxiom = config.addons.includes("axiom");
  const hasAxiomServerRuntime = hasAxiom && AXIOM_SERVER_BACKENDS.includes(config.backend);
  const hasAxiomWebRuntime =
    hasAxiom && config.frontend.some((frontend) => AXIOM_WEB_FRONTENDS.includes(frontend));
  const hasAxiomVercelRuntime =
    (hasAxiomWebRuntime && config.webDeploy === "vercel") ||
    (hasAxiomServerRuntime && config.serverDeploy === "vercel");

  const web: AlchemyWebPlan = isAlchemyDeployTarget(config.webDeploy)
    ? {
        target: config.webDeploy,
        framework: getDeployedWebFramework(config),
        topology: config.backend === "self" ? "self" : "split",
      }
    : { target: "none" };

  const server: AlchemyServerPlan = isAlchemyDeployTarget(config.serverDeploy)
    ? { target: config.serverDeploy }
    : { target: "none" };

  return {
    config,
    managedDatabase: createManagedDatabasePlan(config),
    web,
    server,
    hasCloudflare,
    hasPrismaDeploy,
    hasAlchemyManagedDatabase,
    hasD1Resource:
      config.dbSetup === "d1" &&
      (config.serverDeploy === "cloudflare" ||
        (config.backend === "self" && config.webDeploy === "cloudflare")),
    hasAxiom,
    hasAxiomServerRuntime,
    hasAxiomWebRuntime,
    hasAxiomVercelRuntime,
    needsStandaloneServerDev: hasAxiomServerRuntime && server.target === "none",
    needsStandaloneWebDev: hasAxiomWebRuntime && web.target === "none",
  };
}

// Alchemy ships each provider in its own @alchemy.run package
export const ALCHEMY_PROVIDER_PACKAGES = {
  Axiom: "@alchemy.run/axiom",
  Neon: "@alchemy.run/neon",
  Planetscale: "@alchemy.run/planetscale",
  Prisma: "@alchemy.run/prisma",
  Cloudflare: "@alchemy.run/cloudflare",
} as const;

export type AlchemyProvider = keyof typeof ALCHEMY_PROVIDER_PACKAGES;

export function getAlchemyProviders(plan: AlchemyDeploymentPlan): AlchemyProvider[] {
  const { kind } = plan.managedDatabase;
  const providers: AlchemyProvider[] = [];
  if (plan.hasAxiom) providers.push("Axiom");
  if (kind === "neon") providers.push("Neon");
  if (kind === "planetscale-postgres" || kind === "planetscale-mysql") {
    providers.push("Planetscale");
  }
  if (plan.hasPrismaDeploy || kind === "prisma-postgres") providers.push("Prisma");
  if (plan.hasCloudflare) providers.push("Cloudflare");
  return providers;
}

export function assertNever(value: never): never {
  throw new Error(`Unhandled Alchemy plan variant: ${JSON.stringify(value)}`);
}

export function getPrismaWebsiteFramework(config: ProjectConfig): string | undefined {
  if (config.webDeploy !== "prisma") return;
  // Website accepts redacted values, but not Output<Redacted<string>>.
  // Provisioned database and Axiom secrets need Compute.
  if (
    (config.backend === "self" && usesAlchemyManagedDatabase(config)) ||
    (config.addons.includes("axiom") &&
      config.frontend.some((f) => AXIOM_WEB_FRONTENDS.includes(f)))
  )
    return;

  for (const frontend of config.frontend) {
    switch (frontend) {
      case "next":
        // Only Varlock needs the generated encryption key at build and runtime.
        return config.addons.includes("varlock") ? undefined : "Nextjs";
      case "astro":
        return "Astro";
      case "nuxt":
        return "Nuxt";
      case "svelte":
        return "SvelteKit";
      case "react-router":
        return "ReactRouter";
      case "tanstack-start":
        return "TanStackStart";
      case "tanstack-router":
        return "Vite";
    }
  }
}
