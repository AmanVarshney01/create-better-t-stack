import { z } from "zod";

import { FULLSTACK_FRONTENDS, isFrontendAllowedWithBackend } from "./compatibility";
import type {
  Backend,
  Database,
  DatabaseSetup,
  Frontend,
  ORM,
  ProjectConfig,
  Runtime,
} from "./types";

type Stack = Omit<ProjectConfig, "projectDir" | "relativePath" | "addonOptions" | "dbSetupOptions">;

function starter<const S extends string>(
  slug: S,
  title: string,
  description: string,
  frontend: Stack["frontend"],
  options: Partial<Omit<Stack, "frontend" | "projectName">> = {},
) {
  const config: Stack = {
    projectName: "my-app",
    frontend,
    backend: "self",
    runtime: "none",
    database: "sqlite",
    orm: "drizzle",
    dbSetup: "none",
    auth: "better-auth",
    api: "orpc",
    payments: "none",
    examples: ["todo"],
    addons: [],
    git: false,
    install: false,
    webDeploy: "none",
    serverDeploy: "none",
    packageManager: "bun",
    ...options,
  };
  return { slug, title, description, config };
}

const postgres = { database: "postgres" } as const;
const hono = { backend: "hono", runtime: "bun" } as const;
const convex = {
  backend: "convex",
  database: "none",
  orm: "none",
  api: "none",
  auth: "none",
} as const;
const workers = {
  backend: "hono",
  runtime: "workers",
  serverDeploy: "cloudflare",
  dbSetup: "d1",
} as const;
const d1 = { webDeploy: "cloudflare", dbSetup: "d1" } as const;

export const featuredStarters = [
  starter(
    "tanstack-router-hono",
    "TanStack Router + Hono",
    "Pair a React single-page app with a Bun API. Follow a todo from a typed route through tRPC to a local SQLite database.",
    ["tanstack-router"],
    { ...hono, api: "trpc" },
  ),
  starter(
    "nextjs-better-auth",
    "Next.js + Better Auth",
    "Add email and password sign-in to an App Router project. Run auth and oRPC in Next.js and persist sessions in SQLite with Drizzle.",
    ["next"],
  ),
  starter(
    "nextjs-hono",
    "Next.js + Hono",
    "Give a Next.js frontend a separate Hono API on Bun. Use oRPC to share types and PostgreSQL to store users and todos.",
    ["next"],
    { ...hono, ...postgres },
  ),
  starter(
    "tanstack-start-drizzle",
    "TanStack Start + Drizzle + PostgreSQL",
    "Build a server-rendered React app with Better Auth, PostgreSQL and type-safe oRPC handlers inside TanStack Start.",
    ["tanstack-start"],
    postgres,
  ),
  starter(
    "tanstack-start-hono",
    "TanStack Start + Hono",
    "Keep React server rendering in TanStack Start and put the tRPC endpoints in a separately runnable Bun service.",
    ["tanstack-start"],
    { ...hono, api: "trpc" },
  ),
  starter(
    "tanstack-start-convex",
    "TanStack Start + Convex",
    "Render React routes on the server and subscribe to live todo updates from Convex functions without running a SQL server.",
    ["tanstack-start"],
    convex,
  ),
  starter(
    "nextjs-convex",
    "Next.js + Convex",
    "Connect an App Router page to reactive Convex queries. Try a mutation in one browser window and see another update.",
    ["next"],
    convex,
  ),
  starter(
    "tanstack-router-elysia",
    "TanStack Router + Elysia",
    "Serve a React SPA and an Elysia API independently. Use Bun for the backend and Drizzle for a file-backed SQLite database.",
    ["tanstack-router"],
    { backend: "elysia", runtime: "bun" },
  ),
  starter(
    "nextjs-prisma-postgres",
    "Next.js + Prisma + PostgreSQL",
    "Use Prisma Client for the data layer in a full-stack Next.js app with tRPC and Better Auth. Bring your own PostgreSQL connection.",
    ["next"],
    { ...postgres, orm: "prisma", api: "trpc" },
  ),
  starter(
    "nextjs-expo-monorepo",
    "Next.js + Expo monorepo",
    "Build browser and React Native clients against one Hono API. Share tRPC types across Next.js and Expo in a Turborepo workspace.",
    ["next", "native-uniwind"],
    { ...hono, api: "trpc", addons: ["turborepo"] },
  ),
  starter(
    "expo-convex",
    "Expo + Convex",
    "Start a mobile todo app with Uniwind styling and live data. Convex handles queries and mutations for your Expo client.",
    ["native-uniwind"],
    convex,
  ),
  starter(
    "expo-hono",
    "Expo + Hono",
    "Call a Bun API from a React Native app. Use oRPC types on the device while the Hono server owns the SQLite connection.",
    ["native-bare"],
    hono,
  ),
  starter(
    "sveltekit-better-auth",
    "SvelteKit + Better Auth",
    "Read sessions during server rendering, protect a SvelteKit route and persist users with Drizzle and SQLite.",
    ["svelte"],
  ),
  starter(
    "nuxt-postgres",
    "Nuxt + PostgreSQL",
    "Connect a Vue app to PostgreSQL through Nuxt server routes. Use Drizzle for queries and Better Auth for sessions.",
    ["nuxt"],
    postgres,
  ),
  starter(
    "astro-better-auth",
    "Astro + Better Auth",
    "Add authenticated server-rendered pages to an Astro site and keep database queries on the server with Drizzle.",
    ["astro"],
  ),
  starter(
    "solid-hono",
    "Solid + Hono",
    "Build a Solid client with a separate oRPC backend. Keep the Bun service and its local database independent of the frontend build.",
    ["solid"],
    hono,
  ),
  starter(
    "react-router-express",
    "React Router + Express",
    "Use React Router for the web app and Node.js for an Express API with PostgreSQL, Drizzle and Better Auth.",
    ["react-router"],
    { backend: "express", runtime: "node", ...postgres },
  ),
  starter(
    "hono-cloudflare-d1",
    "Hono + Cloudflare Workers + D1",
    "Deploy a Hono API to Workers with Alchemy. Connect a TanStack Router client to the API and store todos in Cloudflare D1.",
    ["tanstack-router"],
    workers,
  ),
  starter(
    "nextjs-cloudflare",
    "Next.js + Cloudflare D1",
    "Run Next.js routes on Workers with Alchemy and OpenNext. Access D1 through a Worker binding and use Better Auth for sessions.",
    ["next"],
    d1,
  ),
  starter(
    "sveltekit-cloudflare",
    "SvelteKit + Cloudflare D1",
    "Use Alchemy to supply D1 to SvelteKit during development and deployment. Keep database access scoped to each request.",
    ["svelte"],
    d1,
  ),
  starter(
    "astro-cloudflare",
    "Astro + Cloudflare Workers",
    "Render Astro pages at the edge and store todo data in D1. Use Alchemy to build the Worker and serve static assets.",
    ["astro"],
    { ...d1, auth: "none" },
  ),
  starter(
    "nuxt-cloudflare",
    "Nuxt + Cloudflare D1",
    "Run a Vue application and its Nitro routes on Cloudflare Workers with a D1 binding for Drizzle.",
    ["nuxt"],
    d1,
  ),
  starter(
    "tanstack-start-cloudflare",
    "TanStack Start + Cloudflare D1",
    "Ship a full-stack React app as a Worker with a D1 database. Keep the UI and oRPC routes on a single origin.",
    ["tanstack-start"],
    d1,
  ),
  starter(
    "nextjs-docker",
    "Next.js + Docker Compose",
    "Package Next.js as a standalone server and run PostgreSQL alongside it. Use the generated Compose configuration for local containers.",
    ["next"],
    { ...postgres, webDeploy: "docker", dbSetup: "docker" },
  ),
  starter(
    "tanstack-router-fastify",
    "TanStack Router + Fastify",
    "Build a React client against Fastify on Node.js. Use PostgreSQL with Prisma and share the contract through oRPC.",
    ["tanstack-router"],
    { ...postgres, orm: "prisma", runtime: "node", backend: "fastify" },
  ),
  starter(
    "nextjs-ai-sdk",
    "Next.js + AI SDK",
    "Stream a model response from a Next.js route using the AI SDK and Google Gemini. Keep the provider key on the server.",
    ["next"],
    { examples: ["ai"], auth: "none", database: "none", orm: "none" },
  ),
  starter(
    "tanstack-router-convex",
    "TanStack Router + Convex",
    "Create a client-rendered React app backed by Convex. Subscribe to todo queries without maintaining a separate HTTP API.",
    ["tanstack-router"],
    convex,
  ),
  starter(
    "hono-drizzle",
    "Hono + Drizzle API",
    "Start a backend-only TypeScript service on Bun. Expose typed oRPC procedures backed by Drizzle and PostgreSQL.",
    ["none"],
    { ...hono, ...postgres, auth: "none" },
  ),
  starter(
    "express-prisma",
    "Express + Prisma API",
    "Create a Node.js API without a frontend. Generate a Prisma Client for PostgreSQL and expose todo operations through tRPC.",
    ["none"],
    { ...postgres, backend: "express", runtime: "node", api: "trpc", orm: "prisma", auth: "none" },
  ),
  starter(
    "tanstack-router-tauri",
    "TanStack Router + Tauri",
    "Package a client-side React app as a desktop application. Share the same routes between the browser and the native window.",
    ["tanstack-router"],
    {
      backend: "none",
      api: "none",
      database: "none",
      orm: "none",
      auth: "none",
      examples: [],
      addons: ["tauri"],
    },
  ),
];

export type FeaturedStarter = (typeof featuredStarters)[number];

const clients = {
  "tanstack-router": ["tanstack-router", "TanStack Router"],
  "react-router": ["react-router", "React Router"],
  "tanstack-start": ["tanstack-start", "TanStack Start"],
  next: ["nextjs", "Next.js"],
  nuxt: ["nuxt", "Nuxt"],
  svelte: ["sveltekit", "SvelteKit"],
  solid: ["solid", "Solid"],
  astro: ["astro", "Astro"],
  "native-bare": ["expo", "Expo"],
  "native-uniwind": ["expo-uniwind", "Expo with Uniwind"],
  "native-unistyles": ["expo-unistyles", "Expo with Unistyles"],
} as const satisfies Record<Exclude<Frontend, "none">, [string, string]>;

const servers = {
  hono: ["Hono", "bun"],
  express: ["Express", "node"],
  fastify: ["Fastify", "node"],
  elysia: ["Elysia", "bun"],
} as const satisfies Record<Exclude<Backend, "none" | "self" | "convex">, [string, Runtime]>;

const databases = [
  ["sqlite", "SQLite", "sqlite", "drizzle", "none"],
  ["postgres", "PostgreSQL", "postgres", "drizzle", "none"],
  ["mysql", "MySQL", "mysql", "drizzle", "none"],
  ["mongodb", "MongoDB", "mongodb", "mongoose", "none"],
  ["prisma", "Prisma ORM", "postgres", "prisma", "none"],
  ["neon", "Neon", "postgres", "drizzle", "neon"],
  ["supabase", "Supabase", "postgres", "drizzle", "supabase"],
  ["hosted-prisma-postgres", "Prisma Postgres", "postgres", "prisma", "prisma-postgres"],
  ["planetscale", "PlanetScale", "mysql", "drizzle", "planetscale"],
  ["mongodb-atlas", "MongoDB Atlas", "mongodb", "mongoose", "mongodb-atlas"],
  ["turso", "Turso", "sqlite", "drizzle", "turso"],
  ["docker", "Docker Compose", "postgres", "drizzle", "docker"],
] as const satisfies readonly [string, string, Database, ORM, DatabaseSetup][];

function* combinations() {
  const serverIds = Object.keys(servers) as (keyof typeof servers)[];
  for (const id of Object.keys(clients) as (keyof typeof clients)[]) {
    const [slug, name] = clients[id];
    for (const backend of serverIds) {
      const [server, runtime] = servers[backend];
      yield starter(
        `${slug}-${backend}`,
        `${name} + ${server}`,
        `Connect ${name} to a separate ${server} service on ${runtime === "bun" ? "Bun" : "Node.js"}. Share oRPC types with the client and store todos in SQLite with Drizzle.`,
        [id],
        { backend, runtime },
      );
    }
    if (isFrontendAllowedWithBackend(id, "convex", convex.auth)) {
      // The original expo-convex guide uses Uniwind.
      yield starter(
        id === "native-bare" ? "expo-bare-convex" : `${slug}-convex`,
        id === "native-bare" ? "Expo (bare) + Convex" : `${name} + Convex`,
        `Subscribe to live todos in ${name}. Convex runs the queries and mutations and stores the data without a separate API service.`,
        [id],
        convex,
      );
    }
    if (!id.startsWith("native-")) {
      yield starter(
        `${slug}-expo-monorepo`,
        `${name} + Expo monorepo`,
        `Use one Hono API for ${name} and an Expo app styled with Uniwind. Share the oRPC router and Better Auth across both clients in a Turborepo workspace.`,
        [id, "native-uniwind"],
        { ...hono, addons: ["turborepo"] },
      );
    }
    const fullstack = FULLSTACK_FRONTENDS.some((frontend) => frontend === id);
    yield* databaseStarters(
      slug,
      name,
      id,
      fullstack ? { backend: "self", runtime: "none" } : hono,
    );
    yield starter(
      `${slug}-cloudflare`,
      `${name} + Cloudflare D1`,
      `Store todos in Cloudflare D1. Alchemy binds the database to ${fullstack ? `the ${name} Worker` : `a Hono Worker serving ${name}`}.`,
      [id],
      fullstack ? d1 : workers,
    );
  }
  for (const backend of serverIds) {
    const [name, runtime] = servers[backend];
    yield* databaseStarters(backend, name, "none", { backend, runtime });
  }
}

function* databaseStarters(
  slug: (typeof clients)[keyof typeof clients][0] | keyof typeof servers,
  name: string,
  frontend: Frontend,
  api: Pick<Stack, "backend" | "runtime">,
) {
  const location =
    frontend === "none"
      ? `a standalone ${name} API`
      : api.backend === "self"
        ? `${name} server routes`
        : `a Hono API for ${name}`;
  for (const [suffix, label, database, orm, dbSetup] of databases) {
    const engine = { sqlite: "SQLite", postgres: "PostgreSQL", mysql: "MySQL", mongodb: "MongoDB" }[
      database
    ];
    const driver = { drizzle: "Drizzle", prisma: "Prisma Client", mongoose: "Mongoose" }[orm];
    const storage =
      dbSetup === "none" ? engine : `${engine} ${dbSetup === "docker" ? "in" : "on"} ${label}`;
    yield starter(
      `${slug}-${suffix}`,
      `${name} + ${label}`,
      `Use ${driver} to read and write todos in ${storage} from ${location}. The oRPC router lives in packages/api.`,
      [frontend],
      { ...api, database, orm, dbSetup, auth: frontend === "none" ? "none" : "better-auth" },
    );
  }
}

// Prefer hand-written guides when a pairing or its exact configuration already exists.
const featuredSlugs = new Set<string>(featuredStarters.map(({ slug }) => slug));
const configs = new Set(featuredStarters.map(({ config }) => JSON.stringify(config)));
const additionalStarters = [...combinations()].filter(({ slug, config }) => {
  const key = JSON.stringify(config);
  if (featuredSlugs.has(slug) || configs.has(key)) return false;
  configs.add(key);
  return true;
});
export const starters = [...featuredStarters, ...additionalStarters];
export type Starter = (typeof starters)[number];
const starterBySlug = new Map<string, Starter>(starters.map((entry) => [entry.slug, entry]));

export function isFeaturedStarter(starter: Starter): starter is FeaturedStarter {
  return featuredSlugs.has(starter.slug);
}

export function findStarter(slug: string) {
  return starterBySlug.get(slug);
}

function normalize(text: string) {
  return text
    .toLowerCase()
    .replace(/\b(next|node|nuxt|solid)\.?js\b/g, "$1")
    .replace(/\breact native\b/g, "expo")
    .replace(/\bpostgresql\b/g, "postgres")
    .replace(/\bsveltekit\b/g, "svelte")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function searchStarters(query = "") {
  const exact = findStarter(query.trim().toLowerCase());
  if (exact) return [exact];
  const words = normalize(query)
    .split(" ")
    .filter((word) => !["typescript", "starter", "with", "and"].includes(word));
  if (!words[0]) return starters;
  const matches: Starter[] = [];
  const related: Starter[] = [];
  const matchesAll = (terms: string[]) =>
    words.every((word) => terms.some((term) => term.startsWith(word)));
  for (const item of starters) {
    const title = normalize(item.title).split(" ");
    if (matchesAll(title)) {
      matches.push(item);
      continue;
    }
    const terms = normalize([item.slug, ...Object.values(item.config)].join(" ")).split(" ");
    if (matchesAll([...title, ...terms])) related.push(item);
  }
  return [...matches, ...related];
}

export const starterSearchTool = {
  title: "Find Better T Stack starters",
  description:
    "Find up to five TypeScript starters by technology or slug. Review a result's config, set projectName and pass the config to bts_plan_project.",
  inputSchema: z.object({
    query: z
      .string()
      .trim()
      .max(120)
      .describe("Technology names or a slug, such as Next.js Expo or nextjs-expo-monorepo"),
  }),
  annotations: {
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  },
};

export function starterSearchResults(query: string) {
  return searchStarters(query)
    .slice(0, 5)
    .map((starter) => ({
      ...starter,
      url: `https://better-t-stack.dev/stacks/${starter.slug}`,
    }));
}
