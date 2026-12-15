import type { ProjectConfig } from "@better-t-stack/types";

import type { AlchemyDeploymentPlan, DeployedWebFramework } from "./plan";

function hasExample(
  plan: AlchemyDeploymentPlan,
  example: ProjectConfig["examples"][number],
): boolean {
  return plan.config.examples.includes(example);
}

export function databaseBindingEntries(plan: AlchemyDeploymentPlan): string[] {
  const { config } = plan;

  if (config.dbSetup === "d1") return ["DB: db,"];
  if (plan.hasAlchemyManagedDatabase) return ["...databaseBindings,"];
  if (config.database === "mysql" && config.orm === "drizzle" && config.dbSetup === "planetscale") {
    return [
      'DATABASE_HOST: Config.String("DATABASE_HOST"),',
      'DATABASE_USERNAME: Config.String("DATABASE_USERNAME"),',
      'DATABASE_PASSWORD: Config.Redacted("DATABASE_PASSWORD"),',
    ];
  }
  if (config.database !== "none") return ['DATABASE_URL: Config.Redacted("DATABASE_URL"),'];
  return [];
}

function commonRuntimeEntries(plan: AlchemyDeploymentPlan, includeCorsOrigin = true): string[] {
  const { auth, dbSetup, payments } = plan.config;
  const entries = [...databaseBindingEntries(plan)];

  if (includeCorsOrigin) {
    entries.push('CORS_ORIGIN: Config.String("CORS_ORIGIN"),');
  }

  if (auth === "better-auth") {
    entries.push(
      'BETTER_AUTH_SECRET: Config.Redacted("BETTER_AUTH_SECRET"),',
      "BETTER_AUTH_URL: Cloudflare.Worker.URL,",
    );
  }
  if (hasExample(plan, "ai")) {
    entries.push('GOOGLE_GENERATIVE_AI_API_KEY: Config.Redacted("GOOGLE_GENERATIVE_AI_API_KEY"),');
  }
  if (payments === "polar") {
    entries.push(
      'POLAR_ACCESS_TOKEN: Config.Redacted("POLAR_ACCESS_TOKEN"),',
      'POLAR_SUCCESS_URL: Config.String("POLAR_SUCCESS_URL"),',
    );
  }
  if (dbSetup === "turso") {
    entries.push('DATABASE_AUTH_TOKEN: Config.Redacted("DATABASE_AUTH_TOKEN"),');
  }
  if (plan.hasAxiomServerRuntime) {
    entries.push("...observabilityBindings,");
  }

  return entries;
}

export function cloudflareServerEnvEntries(plan: AlchemyDeploymentPlan): string[] {
  const { api, auth, backend } = plan.config;
  const entries = commonRuntimeEntries(plan);

  if (auth === "clerk") {
    const insertAt = entries.findIndex(
      (entry) => entry.startsWith("GOOGLE_") || entry.startsWith("POLAR_"),
    );
    const clerkEntries = ['CLERK_SECRET_KEY: Config.Redacted("CLERK_SECRET_KEY"),'];
    if (api !== "none" && ["self", "hono", "elysia"].includes(backend)) {
      clerkEntries.push('CLERK_PUBLISHABLE_KEY: Config.String("CLERK_PUBLISHABLE_KEY"),');
    }
    entries.splice(insertAt === -1 ? entries.length : insertAt, 0, ...clerkEntries);
  }

  return entries;
}

export function prismaServerEnvEntries(plan: AlchemyDeploymentPlan): string[] {
  const { api, auth, backend, dbSetup, payments } = plan.config;
  const entries = ["...resolvedDatabaseEnv,", 'CORS_ORIGIN: Config.String("CORS_ORIGIN"),'];

  if (auth === "better-auth") {
    entries.push(
      'BETTER_AUTH_SECRET: Config.Redacted("BETTER_AUTH_SECRET"),',
      'BETTER_AUTH_URL: Config.String("BETTER_AUTH_URL"),',
    );
  }
  if (auth === "clerk") {
    entries.push('CLERK_SECRET_KEY: Config.Redacted("CLERK_SECRET_KEY"),');
    if (
      ["express", "fastify"].includes(backend) ||
      (api !== "none" && ["hono", "elysia"].includes(backend))
    ) {
      entries.push('CLERK_PUBLISHABLE_KEY: Config.String("CLERK_PUBLISHABLE_KEY"),');
    }
  }
  if (hasExample(plan, "ai")) {
    entries.push('GOOGLE_GENERATIVE_AI_API_KEY: Config.Redacted("GOOGLE_GENERATIVE_AI_API_KEY"),');
  }
  if (payments === "polar") {
    entries.push(
      'POLAR_ACCESS_TOKEN: Config.Redacted("POLAR_ACCESS_TOKEN"),',
      'POLAR_SUCCESS_URL: Config.String("POLAR_SUCCESS_URL"),',
    );
  }
  if (dbSetup === "turso") {
    entries.push('DATABASE_AUTH_TOKEN: Config.Redacted("DATABASE_AUTH_TOKEN"),');
  }
  if (plan.hasAxiomServerRuntime) {
    entries.push("...resolvedObservabilityEnv,");
  }

  return entries;
}

export function selfCloudflareWebEnvEntries(
  plan: AlchemyDeploymentPlan,
  framework: DeployedWebFramework,
): string[] {
  const { api, auth } = plan.config;
  const entries: string[] = [];

  if (framework === "next") entries.push("IMAGES: Cloudflare.Images.Images(),");
  if (framework === "astro") {
    entries.push(
      'SESSION: Cloudflare.KV.Namespace("session"),',
      "IMAGES: Cloudflare.Images.Images(),",
    );
  }

  entries.push(...commonRuntimeEntries(plan, false));
  if (plan.hasAxiomWebRuntime) {
    entries.push("...observabilityBindings,");
  }

  if (auth === "clerk" && ["next", "solid", "tanstack-start"].includes(framework)) {
    entries.push("CORS_ORIGIN: Cloudflare.Worker.URL,");
    const insertAt = entries.findIndex(
      (entry) => entry.startsWith("GOOGLE_") || entry.startsWith("POLAR_"),
    );
    const clerkEntries = ['CLERK_SECRET_KEY: Config.Redacted("CLERK_SECRET_KEY"),'];
    if (api !== "none") {
      clerkEntries.push('CLERK_PUBLISHABLE_KEY: Config.String("CLERK_PUBLISHABLE_KEY"),');
    }
    clerkEntries.push(
      framework === "next"
        ? 'NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: Config.String("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY"),'
        : 'VITE_CLERK_PUBLISHABLE_KEY: Config.String("VITE_CLERK_PUBLISHABLE_KEY"),',
    );
    entries.splice(insertAt === -1 ? entries.length : insertAt, 0, ...clerkEntries);
  }

  return entries;
}

function prismaPublicEnvEntries(
  plan: AlchemyDeploymentPlan,
  framework: DeployedWebFramework,
): string[] {
  const { auth, backend } = plan.config;
  const deployedUrl = plan.server.target === "none" ? undefined : "deployedServer.url";
  const entries: string[] = [];

  if (framework === "next") {
    if (backend === "convex") {
      entries.push('NEXT_PUBLIC_CONVEX_URL: yield* Config.String("NEXT_PUBLIC_CONVEX_URL"),');
      if (auth === "better-auth") {
        entries.push(
          'NEXT_PUBLIC_CONVEX_SITE_URL: yield* Config.String("NEXT_PUBLIC_CONVEX_SITE_URL"),',
        );
      }
    } else if (backend !== "self" && backend !== "none") {
      entries.push(
        `NEXT_PUBLIC_SERVER_URL: ${deployedUrl ?? 'yield* Config.String("NEXT_PUBLIC_SERVER_URL")'},`,
      );
    }
    if (auth === "clerk") {
      entries.push(
        'NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: yield* Config.String("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY"),',
      );
    }
    return entries;
  }

  if (framework === "nuxt") {
    if (backend === "convex") {
      entries.push('NUXT_PUBLIC_CONVEX_URL: yield* Config.String("NUXT_PUBLIC_CONVEX_URL"),');
      if (auth === "better-auth") {
        entries.push(
          'NUXT_PUBLIC_CONVEX_SITE_URL: yield* Config.String("NUXT_PUBLIC_CONVEX_SITE_URL"),',
        );
      }
    } else if (backend !== "self" && backend !== "none") {
      entries.push(
        `NUXT_PUBLIC_SERVER_URL: ${deployedUrl ?? 'yield* Config.String("NUXT_PUBLIC_SERVER_URL")'},`,
      );
    }
    return entries;
  }

  if (framework === "astro" || framework === "svelte") {
    if (backend === "convex") {
      entries.push('PUBLIC_CONVEX_URL: yield* Config.String("PUBLIC_CONVEX_URL"),');
    } else if (backend !== "self" && backend !== "none") {
      entries.push(
        `PUBLIC_SERVER_URL: ${deployedUrl ?? 'yield* Config.String("PUBLIC_SERVER_URL")'},`,
      );
    }
    return entries;
  }

  if (backend === "convex") {
    entries.push('VITE_CONVEX_URL: yield* Config.String("VITE_CONVEX_URL"),');
    if (auth === "better-auth") {
      entries.push('VITE_CONVEX_SITE_URL: yield* Config.String("VITE_CONVEX_SITE_URL"),');
    }
  } else if (backend !== "self" && backend !== "none") {
    entries.push(`VITE_SERVER_URL: ${deployedUrl ?? 'yield* Config.String("VITE_SERVER_URL")'},`);
  }
  if (auth === "clerk") {
    entries.push('VITE_CLERK_PUBLISHABLE_KEY: yield* Config.String("VITE_CLERK_PUBLISHABLE_KEY"),');
  }
  return entries;
}

export function prismaWebEnvEntries(
  plan: AlchemyDeploymentPlan,
  framework: DeployedWebFramework,
): string[] {
  const { api, auth, dbSetup, payments } = plan.config;
  const entries: string[] = plan.config.addons.includes("varlock")
    ? [
        // Next.js builds freeze the env, encrypted with this key; Alchemy keeps the generated key in state.
        framework === "next"
          ? '_VARLOCK_ENV_KEY: yield* Alchemy.makeRandom("varlock-env-key"),'
          : "...(process.env._VARLOCK_ENV_KEY ? { _VARLOCK_ENV_KEY: Redacted.make(process.env._VARLOCK_ENV_KEY) } : {}),",
      ]
    : [];

  if (plan.web.target !== "none" && plan.web.topology === "self") {
    entries.push("...resolvedDatabaseEnv,");
    if (auth === "better-auth") {
      entries.push(
        'BETTER_AUTH_SECRET: yield* Config.Redacted("BETTER_AUTH_SECRET"),',
        'BETTER_AUTH_URL: yield* Config.String("BETTER_AUTH_URL"),',
      );
    }
    if (auth === "clerk") {
      entries.push('CLERK_SECRET_KEY: yield* Config.Redacted("CLERK_SECRET_KEY"),');
      if (api !== "none") {
        entries.push('CLERK_PUBLISHABLE_KEY: yield* Config.String("CLERK_PUBLISHABLE_KEY"),');
      }
    }
    if (hasExample(plan, "ai")) {
      entries.push(
        'GOOGLE_GENERATIVE_AI_API_KEY: yield* Config.Redacted("GOOGLE_GENERATIVE_AI_API_KEY"),',
      );
    }
    if (payments === "polar") {
      entries.push(
        'POLAR_ACCESS_TOKEN: yield* Config.Redacted("POLAR_ACCESS_TOKEN"),',
        'POLAR_SUCCESS_URL: yield* Config.String("POLAR_SUCCESS_URL"),',
      );
    }
    if (dbSetup === "turso") {
      entries.push('DATABASE_AUTH_TOKEN: yield* Config.Redacted("DATABASE_AUTH_TOKEN"),');
    }
  }

  if (plan.hasAxiomWebRuntime) {
    entries.push("...resolvedObservabilityEnv,");
  }
  entries.push(...prismaPublicEnvEntries(plan, framework));
  return entries;
}

export function splitCloudflareWebEnvEntries(
  plan: AlchemyDeploymentPlan,
  framework: DeployedWebFramework,
): string[] {
  const { auth, backend } = plan.config;
  const serverValue = plan.server.target === "none" ? undefined : "serverWorker.url.as<string>()";
  const entries: string[] = [];

  if (plan.hasAxiomWebRuntime) {
    entries.push("...observabilityBindings,");
  }

  if (framework === "next") entries.push("IMAGES: Cloudflare.Images.Images(),");
  if (framework === "astro") {
    entries.push(
      'SESSION: Cloudflare.KV.Namespace("session"),',
      "IMAGES: Cloudflare.Images.Images(),",
      ...(backend === "none"
        ? []
        : [`PUBLIC_SERVER_URL: ${serverValue ?? 'Config.String("PUBLIC_SERVER_URL")'},`]),
    );
    return entries;
  }

  const prefix =
    framework === "next"
      ? "NEXT_PUBLIC"
      : framework === "nuxt"
        ? "NUXT_PUBLIC"
        : framework === "svelte"
          ? "PUBLIC"
          : "VITE";
  if (backend === "convex") {
    entries.push(`${prefix}_CONVEX_URL: Config.String("${prefix}_CONVEX_URL"),`);
    if (auth === "better-auth") {
      entries.push(`${prefix}_CONVEX_SITE_URL: Config.String("${prefix}_CONVEX_SITE_URL"),`);
    }
  } else if (backend !== "none") {
    entries.push(
      `${prefix}_SERVER_URL: ${serverValue ?? `Config.String("${prefix}_SERVER_URL")`},`,
    );
  }

  if (auth === "clerk" && ["next", "tanstack-start", "react-router"].includes(framework)) {
    entries.push('CLERK_SECRET_KEY: Config.Redacted("CLERK_SECRET_KEY"),');
    entries.push(
      framework === "next"
        ? 'NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: Config.String("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY"),'
        : 'VITE_CLERK_PUBLISHABLE_KEY: Config.String("VITE_CLERK_PUBLISHABLE_KEY"),',
    );
  }

  return entries;
}
