import type { CreateInput } from "../../src";

export type PackageManager = NonNullable<CreateInput["packageManager"]>;

/**
 * Checks beyond install, typecheck and build that a sample opts into by name.
 * Checks that follow from the stack itself (PWA, Solid, Axiom, Prisma hosting,
 * Clerk on TanStack Start, oRPC types) run for every sample whose config needs them.
 */
export type SampleCheck =
  /** Run `auth:generate` and keep the generated Better Auth schema in the build. */
  | "auth-generate"
  /** Boot TanStack Start and exercise sign-up, sessions and protected routes. */
  | "start-auth-runtime"
  /** Boot Nuxt and check server-rendered sessions and private oRPC calls. */
  | "nuxt-auth-runtime"
  /** Boot the standalone server bundle with only the runtime variables Compute supplies. */
  | "prisma-server"
  /** Generate before provisioning and build with a local connection. */
  | "managed-database"
  /** Stage and run the Prisma Website artifact with Alchemy's framework builder. */
  | "prisma-website"
  /** Boot the built Solid app and check rendering and RPC calls. */
  | "solid-runtime"
  /** Boot the Solid dev server and check it serves the app. */
  | "solid-dev-runtime"
  /** Typecheck the scaffold as generated, without the oRPC inference fixtures. */
  | "scaffold-types-only"
  /** Resolve explicit and platform-provided auth origins in a generated Vercel server. */
  | "vercel-server-env";

type BuildSample = {
  name: string;
  packageManagers?: readonly PackageManager[];
  checks?: readonly SampleCheck[];
  config: Omit<CreateInput, "packageManager" | "projectName">;
};

export type SelectedBuildSample = {
  name: string;
  packageManager: PackageManager;
  checks: readonly SampleCheck[];
  config: Omit<CreateInput, "projectName">;
};

const baseConfig = {
  git: false,
  install: false,
  dbSetup: "none",
  webDeploy: "none",
  serverDeploy: "none",
  directoryConflict: "overwrite",
  disableAnalytics: true,
} satisfies Partial<CreateInput>;

const buildSamples: BuildSample[] = [
  ...(["none", "vercel"] as const).map(
    (webDeploy) =>
      ({
        name: webDeploy === "none" ? "vercel-server-only-env" : "vercel-combined-env",
        checks: ["vercel-server-env"],
        config: {
          ...baseConfig,
          frontend: ["tanstack-router"],
          backend: "hono",
          runtime: "node",
          database: "sqlite",
          orm: "drizzle",
          api: "orpc",
          auth: "better-auth",
          payments: "none",
          addons: [],
          examples: [],
          webDeploy,
          serverDeploy: "vercel",
        },
      }) satisfies BuildSample,
  ),
  ...(["tanstack-router", "svelte"] as const).map(
    (frontend) =>
      ({
        name: `${frontend}-biome`,
        config: {
          ...baseConfig,
          frontend: [frontend],
          backend: "hono",
          runtime: "bun",
          database: "none",
          orm: "none",
          api: "orpc",
          auth: "none",
          payments: "none",
          addons: ["biome", "turborepo"],
          examples: [],
        },
      }) satisfies BuildSample,
  ),
  ...(["none", "cloudflare"] as const).map(
    (webDeploy) =>
      ({
        name: `nuxt-self-orpc-auth${webDeploy === "cloudflare" ? "-cloudflare-d1" : ""}`,
        config: {
          ...baseConfig,
          frontend: ["nuxt"],
          backend: "self",
          runtime: "none",
          database: "sqlite",
          orm: "drizzle",
          api: "orpc",
          auth: "better-auth",
          payments: "none",
          addons: [],
          examples: ["todo"],
          webDeploy,
          dbSetup: webDeploy === "cloudflare" ? "d1" : "none",
        },
      }) satisfies BuildSample,
  ),
  {
    name: "sveltekit-auth-evlog",
    config: {
      ...baseConfig,
      frontend: ["svelte"],
      backend: "self",
      runtime: "none",
      database: "sqlite",
      orm: "drizzle",
      api: "orpc",
      auth: "better-auth",
      payments: "none",
      addons: ["evlog"],
      examples: ["todo"],
    },
  },
  {
    name: "next-cloudflare-d1",
    checks: ["scaffold-types-only"],
    config: {
      ...baseConfig,
      frontend: ["next"],
      backend: "self",
      runtime: "none",
      database: "sqlite",
      orm: "drizzle",
      dbSetup: "d1",
      api: "orpc",
      auth: "none",
      payments: "none",
      addons: [],
      examples: ["todo"],
      webDeploy: "cloudflare",
    },
  },
  {
    name: "sveltekit-cloudflare-d1",
    config: {
      ...baseConfig,
      frontend: ["svelte"],
      backend: "self",
      runtime: "none",
      database: "sqlite",
      orm: "drizzle",
      dbSetup: "d1",
      api: "orpc",
      auth: "none",
      payments: "none",
      addons: [],
      examples: ["todo"],
      webDeploy: "cloudflare",
    },
  },
  ...(
    [
      { name: "sveltekit-default", packageManagers: ["bun", "npm", "pnpm"] },
      { name: "sveltekit-vercel", webDeploy: "vercel" },
      { name: "sveltekit-cloudflare", webDeploy: "cloudflare" },
      { name: "sveltekit-desktop", addons: ["tauri"] },
      { name: "sveltekit-convex", backend: "convex" },
      { name: "sveltekit-fullstack", backend: "self", api: "orpc", addons: ["evlog"] },
    ] satisfies Array<{
      name: string;
      packageManagers?: BuildSample["packageManagers"];
      webDeploy?: CreateInput["webDeploy"];
      addons?: CreateInput["addons"];
      backend?: CreateInput["backend"];
      api?: CreateInput["api"];
    }>
  ).map(
    (sample) =>
      ({
        name: sample.name,
        packageManagers: "packageManagers" in sample ? sample.packageManagers : ["bun"],
        config: {
          ...baseConfig,
          frontend: ["svelte"],
          backend: "backend" in sample ? sample.backend : "none",
          runtime: "none",
          database: "none",
          orm: "none",
          api: "api" in sample ? sample.api : "none",
          auth: "none",
          payments: "none",
          addons: "addons" in sample ? sample.addons : [],
          examples: [],
          webDeploy: "webDeploy" in sample ? sample.webDeploy : "none",
        },
      }) satisfies BuildSample,
  ),
  {
    name: "react-router-server-auth-polar-types",
    packageManagers: ["bun"],
    config: {
      ...baseConfig,
      frontend: ["react-router"],
      backend: "hono",
      runtime: "node",
      database: "sqlite",
      orm: "drizzle",
      api: "orpc",
      auth: "better-auth",
      payments: "polar",
      addons: [],
      examples: [],
      webDeploy: "docker",
      serverDeploy: "docker",
    },
  },
  {
    name: "svelte-server-auth-polar-types",
    packageManagers: ["bun"],
    config: {
      ...baseConfig,
      frontend: ["svelte"],
      backend: "self",
      runtime: "none",
      database: "sqlite",
      orm: "drizzle",
      api: "orpc",
      auth: "better-auth",
      payments: "polar",
      addons: [],
      examples: [],
    },
  },
  ...(["native-bare", "native-uniwind", "native-unistyles"] as const).map(
    (frontend) =>
      ({
        name: `${frontend}-polar-types`,
        config: {
          ...baseConfig,
          frontend: [frontend],
          backend: "hono",
          runtime: "node",
          database: "sqlite",
          orm: "drizzle",
          api: "orpc",
          auth: "better-auth",
          payments: "polar",
          addons: [],
          examples: ["todo"],
        },
      }) satisfies BuildSample,
  ),
  ...(["react-router", "nuxt", "svelte"] as const).map(
    (frontend) =>
      ({
        name: `${frontend}-polar-types`,
        config: {
          ...baseConfig,
          frontend: [frontend],
          backend: "hono",
          runtime: "node",
          database: "sqlite",
          orm: "drizzle",
          api: "orpc",
          auth: "better-auth",
          payments: "polar",
          addons: [],
          examples: ["todo"],
        },
      }) satisfies BuildSample,
  ),
  {
    name: "next-self-orpc-prisma-polar",
    config: {
      ...baseConfig,
      frontend: ["next"],
      backend: "self",
      runtime: "none",
      database: "sqlite",
      orm: "prisma",
      api: "orpc",
      auth: "better-auth",
      payments: "polar",
      addons: ["none"],
      examples: ["todo"],
    },
  },
  ...(
    [
      ["tanstack-start", "vercel"],
      ["nuxt", "none"],
      ["svelte", "none"],
    ] as const
  ).map(
    ([frontend, webDeploy]) =>
      ({
        name: `${frontend}-self-polar`,
        config: {
          ...baseConfig,
          frontend: [frontend],
          backend: "self",
          runtime: "none",
          database: "sqlite",
          orm: "drizzle",
          api: "orpc",
          auth: "better-auth",
          payments: "polar",
          addons: ["none"],
          examples: [],
          webDeploy,
        },
      }) satisfies BuildSample,
  ),
  {
    name: "expo-orpc-auth-todo",
    config: {
      ...baseConfig,
      frontend: ["native-bare"],
      backend: "hono",
      runtime: "bun",
      database: "sqlite",
      orm: "drizzle",
      api: "orpc",
      auth: "better-auth",
      payments: "none",
      addons: ["none"],
      examples: ["todo"],
    },
  },
  {
    name: "tanstack-start-self-auth-todo",
    checks: ["auth-generate", "start-auth-runtime"],
    config: {
      ...baseConfig,
      frontend: ["tanstack-start"],
      backend: "self",
      runtime: "none",
      database: "sqlite",
      orm: "drizzle",
      api: "orpc",
      auth: "better-auth",
      payments: "none",
      addons: ["none"],
      examples: ["todo"],
      webDeploy: "docker",
    },
  },
  {
    name: "tanstack-start-self-auth-evlog",
    config: {
      ...baseConfig,
      frontend: ["tanstack-start"],
      backend: "self",
      runtime: "none",
      database: "sqlite",
      orm: "drizzle",
      api: "orpc",
      auth: "better-auth",
      payments: "none",
      addons: ["evlog"],
      examples: ["todo"],
      webDeploy: "docker",
    },
  },
  {
    name: "tanstack-start-axiom-pnpm",
    packageManagers: ["pnpm"],
    config: {
      ...baseConfig,
      frontend: ["tanstack-start"],
      backend: "self",
      runtime: "none",
      database: "none",
      orm: "none",
      api: "none",
      auth: "none",
      payments: "none",
      addons: ["axiom"],
      examples: [],
    },
  },
  ...(["nuxt", "tanstack-start"] as const).map(
    (frontend) =>
      ({
        name: `${frontend}-axiom`,
        packageManagers: ["bun"] as const,
        config: {
          ...baseConfig,
          frontend: [frontend],
          backend: "self",
          runtime: "none",
          database: "none",
          orm: "none",
          api: "none",
          auth: "none",
          payments: "none",
          addons: ["axiom", "vite-plus"],
          examples: [],
          webDeploy: "docker",
        },
      }) satisfies BuildSample,
  ),
  ...(["tanstack-router", "react-router", "next"] as const).map(
    (frontend) =>
      ({
        name: `${frontend}-pwa`,
        config: {
          ...baseConfig,
          frontend: [frontend],
          backend: "none",
          runtime: "none",
          database: "none",
          orm: "none",
          api: "none",
          auth: "none",
          payments: "none",
          addons: ["pwa"],
          examples: [],
        },
      }) satisfies BuildSample,
  ),
  ...(["astro"] as const).map(
    (frontend) =>
      ({
        name: `${frontend}-frontend-only`,
        config: {
          ...baseConfig,
          frontend: [frontend],
          backend: "none",
          runtime: "none",
          database: "none",
          orm: "none",
          api: "none",
          auth: "none",
          payments: "none",
          addons: ["none"],
          examples: [],
        },
      }) satisfies BuildSample,
  ),
  ...(["svelte", "nuxt", "next", "native-bare", "native-uniwind", "native-unistyles"] as const).map(
    (frontend) =>
      ({
        name: `${frontend}-auth-todo-ai`,
        checks: frontend === "nuxt" ? ["nuxt-auth-runtime"] : [],
        config: {
          ...baseConfig,
          frontend: [frontend],
          backend: "hono",
          runtime: "bun",
          database: "sqlite",
          orm: "drizzle",
          api: frontend === "next" ? "trpc" : "orpc",
          auth: "better-auth",
          payments: "none",
          addons: ["turborepo"],
          examples: ["todo", "ai"],
        },
      }) satisfies BuildSample,
  ),
  {
    name: "react-convex-ai",
    config: {
      ...baseConfig,
      frontend: ["tanstack-router"],
      backend: "convex",
      runtime: "none",
      database: "none",
      orm: "none",
      api: "none",
      auth: "better-auth",
      payments: "none",
      addons: ["turborepo"],
      examples: ["ai"],
    },
  },

  {
    name: "hono-trpc-drizzle-todo",
    packageManagers: ["bun", "npm", "pnpm"],
    config: {
      ...baseConfig,
      frontend: ["tanstack-router"],
      backend: "hono",
      runtime: "bun",
      database: "sqlite",
      orm: "drizzle",
      api: "trpc",
      auth: "better-auth",
      payments: "none",
      addons: ["turborepo"],
      examples: ["todo"],
    },
  },
  {
    name: "next-self-prisma",
    checks: ["auth-generate"],
    config: {
      ...baseConfig,
      frontend: ["next"],
      backend: "self",
      runtime: "none",
      database: "sqlite",
      orm: "prisma",
      api: "trpc",
      auth: "better-auth",
      payments: "none",
      addons: ["turborepo"],
      examples: [],
    },
  },
  {
    name: "hono-prisma-server",
    checks: ["prisma-server"],
    config: {
      ...baseConfig,
      frontend: ["none"],
      backend: "hono",
      runtime: "bun",
      database: "none",
      orm: "none",
      api: "orpc",
      auth: "none",
      payments: "none",
      addons: [],
      examples: [],
      serverDeploy: "prisma",
    },
  },
  {
    name: "tanstack-start-prisma-website",
    checks: ["scaffold-types-only", "prisma-website"],
    packageManagers: ["bun"],
    config: {
      ...baseConfig,
      frontend: ["tanstack-start"],
      backend: "self",
      runtime: "none",
      database: "none",
      orm: "none",
      webDeploy: "prisma",
      auth: "none",
      api: "orpc",
      payments: "none",
      addons: [],
      examples: [],
    },
  },
  ...([false, true] as const).map(
    (varlock) =>
      ({
        name: varlock ? "next-prisma-compute-varlock" : "next-prisma-website",
        checks: varlock ? ["scaffold-types-only"] : ["scaffold-types-only", "prisma-website"],
        packageManagers: ["bun"],
        config: {
          ...baseConfig,
          frontend: ["next"],
          backend: "self",
          runtime: "none",
          database: "none",
          orm: "none",
          webDeploy: "prisma",
          auth: "none",
          api: "orpc",
          payments: "none",
          addons: varlock ? ["varlock"] : [],
          examples: [],
        },
      }) satisfies BuildSample,
  ),
  {
    name: "astro-prisma-compute-artifact",
    checks: ["scaffold-types-only", "prisma-website"],
    packageManagers: ["bun"],
    config: {
      ...baseConfig,
      frontend: ["astro"],
      backend: "self",
      runtime: "none",
      database: "none",
      orm: "none",
      webDeploy: "prisma",
      auth: "none",
      api: "orpc",
      payments: "none",
      addons: [],
      examples: [],
    },
  },
  ...(["trpc", "orpc"] as const).map(
    (api) =>
      ({
        name: `next-hono-${api}-auth`,
        config: {
          ...baseConfig,
          frontend: ["next"],
          backend: "hono",
          runtime: "bun",
          database: "sqlite",
          orm: "drizzle",
          api,
          auth: "better-auth",
          payments: "none",
          addons: [],
          examples: ["todo"],
          webDeploy: api === "trpc" ? "docker" : "none",
          serverDeploy: api === "trpc" ? "docker" : "none",
        },
      }) satisfies BuildSample,
  ),
  {
    name: "nuxt-orpc",
    config: {
      ...baseConfig,
      frontend: ["nuxt"],
      backend: "hono",
      runtime: "bun",
      database: "sqlite",
      orm: "drizzle",
      api: "orpc",
      auth: "none",
      payments: "none",
      addons: ["turborepo"],
      examples: [],
    },
  },
  {
    name: "solid-v2-frontend-only",
    packageManagers: ["bun", "npm", "pnpm"],
    config: {
      ...baseConfig,
      frontend: ["solid"],
      backend: "none",
      runtime: "none",
      database: "none",
      orm: "none",
      api: "none",
      auth: "none",
      payments: "none",
      addons: ["none"],
      examples: [],
    },
  },
  {
    name: "solid-v2-hono-bun-auth-todo",
    config: {
      ...baseConfig,
      frontend: ["solid"],
      backend: "hono",
      runtime: "bun",
      database: "sqlite",
      orm: "drizzle",
      api: "orpc",
      auth: "better-auth",
      payments: "none",
      addons: ["turborepo"],
      examples: ["todo"],
    },
  },
  {
    name: "solid-v2-express-node-mongoose-auth",
    config: {
      ...baseConfig,
      frontend: ["solid"],
      backend: "express",
      runtime: "node",
      database: "mongodb",
      orm: "mongoose",
      api: "orpc",
      auth: "better-auth",
      payments: "none",
      addons: ["turborepo"],
      examples: [],
    },
  },
  {
    name: "solid-v2-fastify-node-prisma-polar",
    config: {
      ...baseConfig,
      frontend: ["solid"],
      backend: "fastify",
      runtime: "node",
      database: "postgres",
      orm: "prisma",
      api: "orpc",
      auth: "better-auth",
      payments: "polar",
      addons: ["turborepo"],
      examples: [],
    },
  },
  {
    name: "solid-v2-elysia-bun",
    config: {
      ...baseConfig,
      frontend: ["solid"],
      backend: "elysia",
      runtime: "bun",
      database: "sqlite",
      orm: "drizzle",
      api: "orpc",
      auth: "none",
      payments: "none",
      addons: ["turborepo"],
      examples: [],
    },
  },
  {
    name: "solid-v2-hono-workers-cloudflare",
    config: {
      ...baseConfig,
      frontend: ["solid"],
      backend: "hono",
      runtime: "workers",
      database: "sqlite",
      orm: "drizzle",
      api: "orpc",
      auth: "none",
      payments: "none",
      addons: ["turborepo"],
      examples: [],
      serverDeploy: "cloudflare",
    },
  },
  {
    name: "solid-v2-self-orpc-no-auth",
    checks: ["solid-runtime", "solid-dev-runtime"],
    config: {
      ...baseConfig,
      frontend: ["solid"],
      backend: "self",
      runtime: "none",
      database: "sqlite",
      orm: "drizzle",
      api: "orpc",
      auth: "none",
      payments: "none",
      addons: ["turborepo"],
      examples: [],
    },
  },
  {
    name: "solid-v2-self-orpc-auth-todo",
    checks: ["solid-runtime"],
    config: {
      ...baseConfig,
      frontend: ["solid"],
      backend: "self",
      runtime: "none",
      database: "sqlite",
      orm: "drizzle",
      api: "orpc",
      auth: "better-auth",
      payments: "none",
      addons: ["turborepo"],
      examples: ["todo"],
    },
  },
  {
    name: "solid-v2-self-cloudflare",
    config: {
      ...baseConfig,
      frontend: ["solid"],
      backend: "self",
      runtime: "none",
      database: "sqlite",
      orm: "drizzle",
      api: "orpc",
      auth: "better-auth",
      payments: "none",
      addons: ["turborepo"],
      examples: ["todo"],
      dbSetup: "d1",
      webDeploy: "cloudflare",
    },
  },
  {
    name: "solid-v2-self-docker-pnpm",
    packageManagers: ["pnpm"],
    config: {
      ...baseConfig,
      frontend: ["solid"],
      backend: "self",
      runtime: "none",
      database: "sqlite",
      orm: "prisma",
      api: "orpc",
      auth: "better-auth",
      payments: "none",
      addons: ["turborepo"],
      examples: [],
      webDeploy: "docker",
    },
  },
  {
    name: "solid-v2-self-vercel-npm",
    packageManagers: ["npm"],
    config: {
      ...baseConfig,
      frontend: ["solid"],
      backend: "self",
      runtime: "none",
      database: "postgres",
      orm: "drizzle",
      api: "orpc",
      auth: "better-auth",
      payments: "polar",
      addons: ["turborepo"],
      examples: [],
      webDeploy: "vercel",
    },
  },
  {
    name: "solid-v2-prisma-web",
    config: {
      ...baseConfig,
      frontend: ["solid"],
      backend: "none",
      runtime: "none",
      database: "none",
      orm: "none",
      api: "none",
      auth: "none",
      payments: "none",
      addons: ["none"],
      examples: [],
      webDeploy: "prisma",
    },
  },
  {
    name: "solid-v2-pwa",
    config: {
      ...baseConfig,
      frontend: ["solid"],
      backend: "none",
      runtime: "none",
      database: "none",
      orm: "none",
      api: "none",
      auth: "none",
      payments: "none",
      addons: ["pwa"],
      examples: [],
    },
  },
  {
    name: "solid-v2-vite-plus",
    config: {
      ...baseConfig,
      frontend: ["solid"],
      backend: "hono",
      runtime: "bun",
      database: "none",
      orm: "none",
      api: "orpc",
      auth: "none",
      payments: "none",
      addons: ["vite-plus"],
      examples: [],
    },
  },
  {
    name: "convex-clerk-react",
    config: {
      ...baseConfig,
      frontend: ["tanstack-router"],
      backend: "convex",
      runtime: "none",
      database: "none",
      orm: "none",
      api: "none",
      auth: "clerk",
      payments: "none",
      addons: ["turborepo"],
      examples: [],
    },
  },
  {
    name: "prisma-react-router-web",
    checks: ["prisma-website"],
    packageManagers: ["bun", "npm"],
    config: {
      ...baseConfig,
      frontend: ["react-router"],
      backend: "none",
      runtime: "none",
      database: "none",
      orm: "none",
      api: "none",
      auth: "none",
      payments: "none",
      addons: ["none"],
      examples: [],
      webDeploy: "prisma",
    },
  },
  ...(
    [
      { name: "prisma-sveltekit-auth", frontend: "svelte", dbSetup: "none" },
      { name: "prisma-sveltekit-managed", frontend: "svelte", dbSetup: "prisma-postgres" },
      { name: "prisma-astro-managed", frontend: "astro", dbSetup: "prisma-postgres" },
      { name: "prisma-nuxt-managed", frontend: "nuxt", dbSetup: "prisma-postgres" },
    ] as const
  ).map(
    ({ name, frontend, dbSetup }) =>
      ({
        name,
        checks: dbSetup === "none" ? ["prisma-website"] : ["managed-database"],
        config: {
          ...baseConfig,
          dbSetup,
          dbSetupOptions: dbSetup === "prisma-postgres" ? { mode: "alchemy" } : undefined,
          frontend: [frontend],
          backend: "self",
          runtime: "none",
          database: "postgres",
          orm: "drizzle",
          api: "orpc",
          auth: frontend === "svelte" ? "better-auth" : "none",
          payments: "none",
          addons: [],
          examples: ["todo"],
          webDeploy: "prisma",
        },
      }) satisfies BuildSample,
  ),
  {
    name: "prisma-sveltekit-web",
    checks: ["prisma-website"],
    packageManagers: ["bun", "pnpm"],
    config: {
      ...baseConfig,
      frontend: ["svelte"],
      backend: "none",
      runtime: "none",
      database: "none",
      orm: "none",
      api: "none",
      auth: "none",
      payments: "none",
      addons: ["none"],
      examples: [],
      webDeploy: "prisma",
    },
  },
  {
    name: "react-router-clerk-fastify",
    config: {
      ...baseConfig,
      frontend: ["react-router"],
      backend: "fastify",
      runtime: "node",
      database: "sqlite",
      orm: "drizzle",
      api: "orpc",
      auth: "clerk",
      payments: "none",
      addons: ["turborepo"],
      examples: [],
    },
  },
  {
    name: "next-clerk-self",
    config: {
      ...baseConfig,
      frontend: ["next"],
      backend: "self",
      runtime: "none",
      database: "sqlite",
      orm: "drizzle",
      api: "orpc",
      auth: "clerk",
      payments: "none",
      addons: [],
      examples: [],
    },
  },
  {
    name: "next-clerk-convex",
    config: {
      ...baseConfig,
      frontend: ["next"],
      backend: "convex",
      runtime: "none",
      database: "none",
      orm: "none",
      api: "none",
      auth: "clerk",
      payments: "none",
      addons: [],
      examples: [],
    },
  },
  {
    name: "tanstack-start-clerk-hono",
    config: {
      ...baseConfig,
      frontend: ["tanstack-start"],
      backend: "hono",
      runtime: "bun",
      database: "sqlite",
      orm: "drizzle",
      api: "trpc",
      auth: "clerk",
      payments: "none",
      addons: ["turborepo"],
      examples: [],
    },
  },
  {
    name: "tanstack-start-convex-clerk",
    config: {
      ...baseConfig,
      frontend: ["tanstack-start"],
      backend: "convex",
      runtime: "none",
      database: "none",
      orm: "none",
      api: "none",
      auth: "clerk",
      payments: "none",
      addons: [],
      examples: [],
    },
  },
  {
    name: "expo-clerk-express",
    config: {
      ...baseConfig,
      frontend: ["native-uniwind"],
      backend: "express",
      runtime: "node",
      database: "sqlite",
      orm: "drizzle",
      api: "trpc",
      auth: "clerk",
      payments: "none",
      addons: ["turborepo"],
      examples: [],
    },
  },
  {
    name: "expo-convex-better-auth-polar",
    config: {
      ...baseConfig,
      frontend: ["native-bare"],
      backend: "convex",
      runtime: "none",
      database: "none",
      orm: "none",
      api: "none",
      auth: "better-auth",
      payments: "polar",
      addons: ["turborepo"],
      examples: ["todo"],
    },
  },
  {
    name: "next-expo-convex-better-auth",
    config: {
      ...baseConfig,
      frontend: ["next", "native-uniwind"],
      backend: "convex",
      runtime: "none",
      database: "none",
      orm: "none",
      api: "none",
      auth: "better-auth",
      payments: "none",
      addons: ["turborepo"],
      examples: [],
    },
  },
  {
    name: "workers-clerk-hono",
    config: {
      ...baseConfig,
      frontend: ["tanstack-router"],
      backend: "hono",
      runtime: "workers",
      database: "sqlite",
      orm: "drizzle",
      api: "trpc",
      auth: "clerk",
      payments: "none",
      addons: ["turborepo"],
      examples: [],
      serverDeploy: "cloudflare",
    },
  },
  {
    name: "workers-d1",
    config: {
      ...baseConfig,
      frontend: ["tanstack-router"],
      backend: "hono",
      runtime: "workers",
      database: "sqlite",
      orm: "drizzle",
      api: "trpc",
      auth: "none",
      payments: "none",
      addons: ["turborepo"],
      examples: [],
      dbSetup: "d1",
      serverDeploy: "cloudflare",
    },
  },
  {
    name: "workers-postgres-js",
    config: {
      ...baseConfig,
      frontend: ["tanstack-router"],
      backend: "hono",
      runtime: "workers",
      database: "postgres",
      orm: "drizzle",
      api: "orpc",
      auth: "better-auth",
      payments: "none",
      addons: ["turborepo"],
      examples: ["todo"],
      serverDeploy: "cloudflare",
    },
  },
  {
    name: "mcp-addon-next",
    config: {
      ...baseConfig,
      frontend: ["next"],
      backend: "hono",
      runtime: "bun",
      database: "sqlite",
      orm: "drizzle",
      api: "trpc",
      auth: "none",
      payments: "none",
      addons: ["turborepo", "mcp"],
      examples: [],
    },
  },
];

function expandBuildSample(sample: BuildSample): SelectedBuildSample[] {
  const packageManagers = sample.packageManagers ?? ["bun"];
  return packageManagers.map((packageManager) => ({
    name: packageManagers.length > 1 ? `${sample.name}-${packageManager}` : sample.name,
    packageManager,
    checks: sample.checks ?? [],
    config: {
      ...sample.config,
      packageManager,
    },
  }));
}

const varlockSamples = new Set([
  "tanstack-start-self-auth-todo",
  "nuxt-auth-todo-ai",
  "sveltekit-default-pnpm",
  "prisma-sveltekit-web-bun",
  "prisma-sveltekit-managed",
  "hono-prisma-server",
  "next-cloudflare-d1",
  "sveltekit-cloudflare-d1",
  "solid-v2-self-docker-pnpm",
  "solid-v2-self-vercel-npm",
  "workers-d1",
  "expo-orpc-auth-todo",
  "astro-prisma-compute-artifact",
]);

export function getSelectedBuildSamples() {
  const sampleFilter = process.env.BTS_BUILD_SAMPLE_FILTER;
  const defaultSamples = buildSamples.flatMap(expandBuildSample);
  const samples = [
    ...defaultSamples,
    ...defaultSamples
      .filter((sample) => varlockSamples.has(sample.name))
      .map((sample) => ({
        ...sample,
        name: `${sample.name}-varlock`,
        config: {
          ...sample.config,
          addons: [
            ...(sample.config.addons ?? []).filter((addon) => addon !== "none"),
            "varlock" as const,
          ],
        },
      })),
  ];
  let selected = sampleFilter
    ? samples.filter((sample) => sample.name.includes(sampleFilter))
    : samples;
  if (selected.length === 0) {
    throw new Error(`No generated build samples matched BTS_BUILD_SAMPLE_FILTER=${sampleFilter}`);
  }
  const shard = process.env.BTS_BUILD_SAMPLE_SHARD;
  if (shard) {
    const match = /^(\d+)\/(\d+)$/.exec(shard);
    const index = Number(match?.[1]);
    const total = Number(match?.[2]);
    if (!match || index < 1 || index > total || total > samples.length) {
      throw new Error(`Invalid BTS_BUILD_SAMPLE_SHARD=${shard}; expected 1/N through N/N`);
    }
    selected = selected.filter((_, position) => position % total === index - 1);
  }
  return selected;
}
