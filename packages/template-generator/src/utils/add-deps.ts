/**
 * Add dependencies to a package.json in the virtual filesystem
 */

import type { JsonValue } from "../core/json-types";
import type { VirtualFileSystem } from "../core/virtual-fs";

type PackageJson = {
  name?: string;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  [key: string]: JsonValue | undefined;
};

export const dependencyVersionMap = {
  // vue-tsc still loads typescript/lib/tsc, which TypeScript 7 no longer exports.
  typescript: "^6.0.3",

  "better-auth": "1.7.32",
  "@better-auth/core": "1.7.32",
  "@better-auth/drizzle-adapter": "1.7.32",
  "@better-auth/expo": "1.7.32",

  "@clerk/backend": "^3.41.0",
  "@clerk/express": "^2.1.112",
  "@clerk/fastify": "^3.1.122",
  "@clerk/nextjs": "^7.15.3",
  "@clerk/react": "^6.22.4",
  "@clerk/react-router": "^3.7.24",
  "@clerk/tanstack-react-start": "^1.8.1",
  "@clerk/expo": "^4.18.11",

  "drizzle-orm": "1.0.0-rc.6",
  "drizzle-kit": "1.0.0-rc.6",
  // Intentional: drizzle-orm's planetscale-serverless driver still passes query params, which
  // @planetscale/database 2.0 rejects (drizzle-team/drizzle-orm#6398).
  "@planetscale/database": "^1.20.1",

  "@libsql/client": "0.18.0",
  libsql: "0.5.29",

  "@neondatabase/serverless": "^1.2.2",
  pg: "^8.23.1",
  postgres: "^4.3.0",
  "@types/pg": "^8.23.1",
  "@types/ws": "^8.18.2",
  ws: "^8.23.4",

  mysql2: "^3.27.0",

  // Prisma 8 uses a different schema and CLI. These templates rely on generate, db push and migrate dev.
  "@prisma/client": "^7.10.1",
  prisma: "^7.10.1",
  "@prisma/adapter-d1": "^7.10.1",
  "@prisma/adapter-neon": "^7.10.1",
  "@prisma/adapter-mariadb": "^7.10.1",
  "@prisma/adapter-libsql": "^7.10.1",
  "@prisma/adapter-better-sqlite3": "^7.10.1",
  "@prisma/adapter-pg": "^7.10.1",
  "@prisma/adapter-ppg": "^7.10.1",
  "@prisma/adapter-planetscale": "^7.10.1",

  mongoose: "^9.13.6",

  "vite-plugin-pwa": "^2.0.0",
  "@vite-pwa/assets-generator": "^2.0.0",
  "workbox-window": "^7.4.1",

  "@tauri-apps/cli": "^2.13.1",

  "@biomejs/biome": "^2.6.12",

  oxlint: "^1.99.0",
  oxfmt: "^0.84.0",

  husky: "^9.1.7",
  lefthook: "^2.3.3",
  "lint-staged": "^17.7.1",

  tsx: "^4.23.16",
  "@types/node": "^26.6.12",

  "@types/bun": "^1.5.0",

  "@elysiajs/node": "^1.4.5",

  "@elysiajs/cors": "^1.4.3",
  "@elysiajs/trpc": "^1.1.0",
  elysia: "^1.4.34",
  // Peer dep of elysia; Bun isolated linker won't install peers, so Node/tsx fails without it.
  "@sinclair/typebox": "^0.34.52",

  "@hono/node-server": "^2.2.0",
  "@hono/trpc-server": "^0.4.3",
  hono: "^5.0.5",

  cors: "^2.8.6",
  express: "^5.3.0",
  "@types/express": "^5.0.6",
  "@types/cors": "^2.8.19",

  fastify: "^5.12.10",
  "@fastify/cors": "^11.4.3",

  turbo: "^2.11.17",
  nx: "^24.2.1",
  "vite-plus": "1.12.0",
  "@voidzero-dev/vite-plus-core": "8.4.5000",
  rolldown: "1.6.0",
  unwasm: "^0.6.5",

  ai: "^7.1.20",
  "@ai-sdk/google": "^4.0.149",
  "@ai-sdk/vue": "^4.0.210",
  "@ai-sdk/svelte": "^5.0.210",
  "@ai-sdk/react": "^4.0.216",
  "@ai-sdk/devtools": "^1.0.114",
  streamdown: "^2.8.4",
  shiki: "^4.8.2",

  "@orpc/server": "^1.17.4",
  "@orpc/client": "^1.17.4",
  "@orpc/openapi": "^1.17.4",
  "@orpc/zod": "^1.17.4",
  "@orpc/tanstack-query": "^1.17.4",

  "@trpc/tanstack-react-query": "^11.37.2",
  "@trpc/server": "^11.37.2",
  "@trpc/client": "^11.37.2",

  next: "^16.5.3",
  nitro: "3.0.26122300",

  convex: "^1.52.0",
  "@convex-dev/react-query": "^0.1.0",
  "@convex-dev/agent": "^0.7.14",
  "@convex-dev/polar": "^0.10.0",
  "convex-revenuecat": "^0.3.2",
  "convex-svelte": "^0.15.1",
  "convex-nuxt": "0.1.5",
  "convex-vue": "^0.1.5",
  "@convex-dev/better-auth": "^0.13.1",

  "@tanstack/svelte-query": "^6.4.13",
  "@tanstack/svelte-query-devtools": "^6.4.13",

  "@tanstack/vue-query-devtools": "^6.4.13",
  "@tanstack/vue-query": "^5.108.10",

  "@tanstack/react-query-devtools": "^5.108.10",
  "@tanstack/react-query": "^5.108.10",
  "@tanstack/react-form": "^1.33.6",
  "@tanstack/react-router-ssr-query": "^1.167.4",
  "@tanstack/svelte-form": "^1.33.6",

  // Keep this RC set and its exact Query Core dependency aligned (private class types).
  "@tanstack/solid-query": "6.0.0-rc.7",
  "@tanstack/query-core": "5.107.1",

  wrangler: "^4.177.0",
  "@cloudflare/vite-plugin": "2.2.3",
  // Match the exact peer in @alchemy.run/frontend-frameworks when updating Alchemy.
  "@opennextjs/cloudflare": "1.20.13",
  "@sveltejs/adapter-node": "^6.0.8",
  "@sveltejs/adapter-vercel": "^7.0.5",
  "@cloudflare/workers-types": "^5.20261223.1",
  "@alchemy.run/frontend-frameworks": "2.0.0-beta.88",
  "@astrojs/node": "^11.2.2",
  "@astrojs/vercel": "^12.0.3",

  // exact pins: caret ranges on prereleases can resolve to stray npm test tags
  "@vercel/nft": "^1.11.23",
  alchemy: "2.0.0-beta.88",
  "@alchemy.run/axiom": "2.0.0-beta.88",
  "@alchemy.run/cloudflare": "2.0.0-beta.88",
  "@alchemy.run/neon": "2.0.0-beta.88",
  "@alchemy.run/planetscale": "2.0.0-beta.88",
  "@alchemy.run/prisma": "2.0.0-beta.88",
  effect: "4.2.2",
  "@effect/platform-node": "4.2.2",
  "@effect/platform-bun": "4.2.2",

  "babel-preset-expo": "~58.0.32",
  varlock: "1.26.0",
  "@varlock/vite-integration": "1.5.7",
  "@varlock/nextjs-integration": "2.0.1",
  "@varlock/nuxt-integration": "0.1.7",
  "@varlock/astro-integration": "1.4.7",
  "@varlock/expo-integration": "1.2.2",
  "@varlock/cloudflare-integration": "1.6.5",
  tsdown: "^0.23.12",
  zod: "^4.6.7",

  "@polar-sh/better-auth": "^3.0.3",
  "@polar-sh/checkout": "^0.6.2",
  "@polar-sh/sdk": "^1.9.0",
  "@stripe/react-stripe-js": "^8.0.1",
  "@stripe/stripe-js": "^10.5.1",
  // Expo uses CocoaPods. RevenueCat 12 requires SwiftPM for iOS.
  "react-native-purchases": "^11.1.1",

  evlog: "^2.41.0",
} as const;

export type AvailableDependencies = keyof typeof dependencyVersionMap;

export type AddDepsOptions = {
  vfs: VirtualFileSystem;
  packagePath: string;
  dependencies?: AvailableDependencies[];
  devDependencies?: AvailableDependencies[];
  updateExisting?: boolean;
  customDependencies?: Record<string, string>;
  customDevDependencies?: Record<string, string>;
};

/**
 * Add dependencies to a package.json file in the VFS
 */
export function addPackageDependency(options: AddDepsOptions): void {
  const {
    vfs,
    packagePath,
    dependencies = [],
    devDependencies = [],
    updateExisting = false,
    customDependencies = {},
    customDevDependencies = {},
  } = options;

  const pkgJson = vfs.readJson<PackageJson>(packagePath);
  if (!pkgJson) return;

  // Initialize if not present
  pkgJson.dependencies = pkgJson.dependencies || {};
  pkgJson.devDependencies = pkgJson.devDependencies || {};

  // Add regular dependencies
  for (const dep of dependencies) {
    if (updateExisting || !pkgJson.dependencies[dep]) {
      const version = dependencyVersionMap[dep as AvailableDependencies];
      if (!version) {
        throw new Error(
          `Missing version for dependency: ${dep}. Add it to dependencyVersionMap in add-deps.ts`,
        );
      }
      pkgJson.dependencies[dep] = version;
      // A package must not appear in both sections; runtime wins
      delete pkgJson.devDependencies[dep];
    }
  }

  // Add dev dependencies
  for (const dep of devDependencies) {
    const section: Record<string, string> = pkgJson.dependencies[dep]
      ? pkgJson.dependencies
      : pkgJson.devDependencies;
    if (updateExisting || !section[dep]) {
      const version = dependencyVersionMap[dep as AvailableDependencies];
      if (!version) {
        throw new Error(
          `Missing version for devDependency: ${dep}. Add it to dependencyVersionMap in add-deps.ts`,
        );
      }
      section[dep] = version;
      if (section === pkgJson.dependencies) delete pkgJson.devDependencies[dep];
    }
  }

  // Add custom dependencies (with specific versions)
  for (const [dep, version] of Object.entries(customDependencies)) {
    pkgJson.dependencies[dep] = version;
  }

  // Add custom dev dependencies (with specific versions)
  for (const [dep, version] of Object.entries(customDevDependencies)) {
    pkgJson.devDependencies[dep] = version;
  }

  vfs.writeJson(packagePath, pkgJson);
}
