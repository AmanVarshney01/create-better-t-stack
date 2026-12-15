import {
  getLocalD1Owner,
  isAlchemyDeployTarget,
  usesAlchemyManagedDatabase,
  usesTursoDevServer,
  type ProjectConfig,
} from "@better-t-stack/types";

import type { VirtualFileSystem } from "../core/virtual-fs";
import { getDbScriptSupport } from "../utils/db-scripts";
import { isDatabaseConsumedByDocker } from "../utils/docker-database";

function getDesktopStaticBuildNote(frontend: ProjectConfig["frontend"]): string {
  const staticBuildFrontends = new Map([
    ["tanstack-start", "TanStack Start"],
    ["next", "Next.js"],
    ["nuxt", "Nuxt"],
    ["svelte", "SvelteKit"],
    ["astro", "Astro"],
  ]);

  const staticBuildFrontend = frontend.find((value) => staticBuildFrontends.has(value));
  if (!staticBuildFrontend) {
    return "";
  }

  return `Desktop builds package static web assets. ${staticBuildFrontends.get(
    staticBuildFrontend,
  )} needs a static/export build configuration before desktop packaging will work.`;
}

function getClerkQuickstartUrl(frontend: ProjectConfig["frontend"]): string {
  if (frontend.includes("next")) return "https://clerk.com/docs/nextjs/getting-started/quickstart";
  if (frontend.includes("react-router")) {
    return "https://clerk.com/docs/react-router/getting-started/quickstart";
  }
  if (frontend.includes("tanstack-start")) {
    return "https://clerk.com/docs/tanstack-react-start/getting-started/quickstart";
  }
  if (frontend.includes("tanstack-router")) {
    return "https://clerk.com/docs/react/getting-started/quickstart";
  }
  if (
    frontend.includes("native-bare") ||
    frontend.includes("native-uniwind") ||
    frontend.includes("native-unistyles")
  ) {
    return "https://clerk.com/docs/expo/getting-started/quickstart";
  }

  return "https://clerk.com/docs";
}

function getClerkFrontendEnvLines(frontend: ProjectConfig["frontend"]): string[] {
  const lines: string[] = [];

  if (frontend.includes("next")) {
    lines.push("- Set `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` in `apps/web/.env`");
  }

  if (
    frontend.some((value) => ["react-router", "tanstack-router", "tanstack-start"].includes(value))
  ) {
    lines.push("- Set `VITE_CLERK_PUBLISHABLE_KEY` in `apps/web/.env`");
  }

  if (
    frontend.some((value) => ["native-bare", "native-uniwind", "native-unistyles"].includes(value))
  ) {
    lines.push("- Set `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY` in `apps/native/.env`");
  }

  return lines;
}

function getClerkSetupLines(
  frontend: ProjectConfig["frontend"],
  backend: ProjectConfig["backend"],
  api: ProjectConfig["api"],
  isConvex: boolean,
): string[] {
  const lines = getClerkFrontendEnvLines(frontend);
  const hasClerkServerFrontend = frontend.some((value) =>
    ["next", "react-router", "tanstack-start"].includes(value),
  );

  if (isConvex) {
    return [
      "- Set `CLERK_JWT_ISSUER_DOMAIN` in Convex Dashboard",
      ...lines,
      ...(hasClerkServerFrontend
        ? ["- Set `CLERK_SECRET_KEY` in `apps/web/.env` for Clerk server middleware"]
        : []),
    ];
  }

  const serverEnvPath = backend === "self" ? "apps/web/.env" : "apps/server/.env";
  const needsServerSideClerkAuth = backend !== "none";
  const needsClerkBackendPublishableKey = ["express", "fastify"].includes(backend);
  const needsClerkRequestVerification =
    api !== "none" && ["self", "hono", "elysia"].includes(backend);

  if (hasClerkServerFrontend && backend === "self") {
    lines.push(
      "- Set `CLERK_SECRET_KEY` in `apps/web/.env` for Clerk server middleware and server-side Clerk auth",
    );
  } else {
    if (hasClerkServerFrontend) {
      lines.push("- Set `CLERK_SECRET_KEY` in `apps/web/.env` for Clerk server middleware");
    }

    if (needsServerSideClerkAuth) {
      lines.push(`- Set \`CLERK_SECRET_KEY\` in \`${serverEnvPath}\` for server-side Clerk auth`);
    }
  }

  if (needsClerkRequestVerification) {
    lines.push(
      `- Set \`CLERK_PUBLISHABLE_KEY\` in \`${serverEnvPath}\` for server-side Clerk request verification`,
    );
  }

  if (needsClerkBackendPublishableKey) {
    lines.push(
      `- Set \`CLERK_PUBLISHABLE_KEY\` in \`${serverEnvPath}\` for Clerk backend middleware`,
    );
  }

  return lines;
}

function hasNativeFrontend(frontend: ProjectConfig["frontend"]): boolean {
  return frontend.some((value) =>
    ["native-bare", "native-uniwind", "native-unistyles"].includes(value),
  );
}

function hasWebFrontend(frontend: ProjectConfig["frontend"]): boolean {
  return frontend.some((value) =>
    [
      "tanstack-router",
      "react-router",
      "tanstack-start",
      "next",
      "svelte",
      "nuxt",
      "solid",
      "astro",
    ].includes(value),
  );
}

export function processReadme(vfs: VirtualFileSystem, config: ProjectConfig): void {
  let content = generateReadmeContent(config);
  if (
    vfs.readJson<{ scripts?: Record<string, string> }>("package.json")?.scripts?.["auth:generate"]
  ) {
    content += `\n## Better Auth Schema Generation\n\nAfter changing auth plugins or schema options, run \`${config.packageManager} run auth:generate\` from the project root. The script runs the Better Auth CLI from the owning app directory, loading the auth instance from \`src/services.ts\`. Review the schema changes, then use your ORM's migration workflow to apply them.\n`;
  }
  vfs.writeFile("README.md", content);
}

function generateReadmeContent(options: ProjectConfig): string {
  const {
    projectName,
    packageManager,
    database,
    auth,
    addons = [],
    orm = "drizzle",
    runtime = "bun",
    frontend = ["tanstack-router"],
    backend = "hono",
    api = "trpc",
    dbSetup,
    webDeploy,
    serverDeploy,
  } = options;

  const isConvex = backend === "convex";
  const hasReactRouter = frontend.includes("react-router");
  const hasNative = hasNativeFrontend(frontend);
  const hasReactWeb = frontend.some((f) =>
    ["tanstack-router", "react-router", "tanstack-start", "next"].includes(f),
  );
  const hasSvelte = frontend.includes("svelte");
  const hasAstro = frontend.includes("astro");
  const packageManagerRunCmd = `${packageManager} run`;
  // TanStack Router/Start, Next, Nuxt and Solid all dev on 3001; only React Router and SvelteKit use Vite's default 5173.
  const webPort = hasReactRouter || hasSvelte ? "5173" : hasAstro ? "4321" : "3001";

  const stackDescription = generateStackDescription(frontend, backend, api, isConvex);

  return `# ${projectName}

This project was created with [Better-T-Stack](https://github.com/AmanVarshney01/create-better-t-stack), a modern TypeScript stack${
    stackDescription ? ` that combines ${stackDescription}` : ""
  }.

## Features

${generateFeaturesList(database, auth, addons, orm, runtime, frontend, backend, api, dbSetup)}

## Getting Started

First, install the dependencies:

\`\`\`bash
${packageManager} install
\`\`\`
${
  isConvex
    ? `
## Convex Setup

This project uses Convex as a backend. You'll need to set up Convex before running the app:

\`\`\`bash
${packageManagerRunCmd} dev:setup
\`\`\`

Follow the prompts to create a new Convex project and connect it to your application.

Copy environment variables from \`packages/backend/.env.local\` to \`apps/*/.env\`.
${
  auth === "clerk"
    ? `
### Clerk Authentication Setup

- Follow the guide: [Convex + Clerk](https://docs.convex.dev/auth/clerk)
${getClerkSetupLines(frontend, backend, api, true).join("\n")}`
    : ""
}`
    : generateDatabaseSetup(options, packageManagerRunCmd)
}
${
  !isConvex && auth === "clerk"
    ? `
## Clerk Authentication Setup

- Follow the guide: [Clerk Quickstart](${getClerkQuickstartUrl(frontend)})
${getClerkSetupLines(frontend, backend, api, false).join("\n")}`
    : ""
}

Then, run the development server:

\`\`\`bash
${packageManagerRunCmd} dev
\`\`\`

${generateRunningInstructions(frontend, backend, webPort, hasNative, isConvex)}
${generateReactUiSection(hasReactWeb, projectName)}
## Environment Configuration

${
  addons.includes("varlock")
    ? `Each app owns its environment schema in \`.env.schema\`. Varlock generates \`src/env.ts\`${hasSvelte ? " (`src/env.generated.ts` for SvelteKit)" : ""} during installation. Run \`${packageManagerRunCmd} env:generate\` after changing a schema. Commit schemas, and keep secrets in ignored env files or your deployment platform.

Import the generated \`ENV\` accessor in application code. Shared database and auth packages receive configuration or initialized clients from the application. See [Varlock's monorepo guide](https://varlock.dev/guides/monorepos/).

${webDeploy === "cloudflare" || serverDeploy === "cloudflare" ? "For Cloudflare, Alchemy loads and validates deployment inputs with `varlock/auto-load` in its Node/Bun deployment process. Worker code reads native bindings; web clients use the framework's public env API through `src/env.public.ts` where needed. Alchemy supplies resource URLs and managed database credentials. In-Worker Varlock protections are deferred until an official Alchemy integration is available; see [the non-Wrangler deployment guidance](https://varlock.dev/integrations/cloudflare/#non-wrangler-deploy-tools-alchemy-sst-pulumi).\n" : ""}

Bun's automatic env loading is disabled in \`bunfig.toml\`. ${serverDeploy === "prisma" ? "Local server scripts use `varlock run`. During deployment, Varlock validates the infrastructure inputs and Prisma Compute supplies the server environment." : "The framework integration or server bootstrap loads Varlock. Node deployments must include Varlock and its dependencies alongside the app schema."}

Run standalone Node/Bun tools that use Varlock from the owning app directory so they load that app's schema and env files. \`env:generate\` only generates TypeScript files; it does not initialize environment values in a subsequent command.`
    : "Each app owns its environment variables. Use its `.env.example` as a reference and put local values in the ignored `.env` file. Browser values use the framework’s public env API. Supply server values through your deployment environment or the app’s env files."
}

${
  addons.includes("pwa") && hasReactRouter
    ? "\n## PWA Support with React Router\n\nVerify PWA behavior with a production build on HTTPS or localhost. Offline navigation shows a precached fallback page; server-rendered pages require a connection. Authenticated HTML and API responses are not runtime-cached.\n"
    : ""
}
${generateDeploymentCommands(
  packageManagerRunCmd,
  webDeploy,
  serverDeploy,
  backend,
  auth,
  frontend,
  database,
  dbSetup,
  addons,
)}
${generateGitHooksSection(packageManagerRunCmd, addons)}

## Project Structure

\`\`\`
${generateProjectStructure(options)}
\`\`\`

## Available Scripts

${generateScriptsList(packageManagerRunCmd, options, hasNative)}
`;
}

function hasOwnKey<T extends object>(object: T, key: PropertyKey): key is keyof T {
  return Object.hasOwn(object, key);
}

function generateStackDescription(
  frontend: ProjectConfig["frontend"],
  backend: ProjectConfig["backend"],
  api: ProjectConfig["api"],
  isConvex: boolean,
): string {
  const parts: string[] = [];

  const frontendMap = {
    "tanstack-router": "React, TanStack Router",
    "react-router": "React, React Router",
    next: "Next.js",
    "tanstack-start": "React, TanStack Start",
    svelte: "SvelteKit",
    nuxt: "Nuxt",
    solid: "Solid",
    astro: "Astro",
    "native-bare": "React Native, Expo",
    "native-uniwind": "React Native, Expo",
    "native-unistyles": "React Native, Expo",
  } satisfies Record<string, string>;

  for (const fe of frontend) {
    if (hasOwnKey(frontendMap, fe)) {
      parts.push(frontendMap[fe]);
      break;
    }
  }

  if (backend !== "none") {
    parts.push((backend[0]?.toUpperCase() ?? "") + backend.slice(1));
  }

  if (!isConvex && api !== "none") {
    parts.push(api.toUpperCase());
  }

  return parts.length > 0 ? `${parts.join(", ")}, and more` : "";
}

/** Describe the selected app servers and native development-build workflow. */
function generateRunningInstructions(
  frontend: ProjectConfig["frontend"],
  backend: ProjectConfig["backend"],
  webPort: string,
  hasNative: boolean,
  isConvex: boolean,
): string {
  const instructions: string[] = [];
  const hasAppWebFrontend = hasWebFrontend(frontend);
  const isBackendSelf = backend === "self";

  if (hasAppWebFrontend) {
    const desc = isBackendSelf ? "fullstack application" : "web application";
    instructions.push(
      `Open [http://localhost:${webPort}](http://localhost:${webPort}) in your browser to see the ${desc}.`,
    );
  }

  if (hasNative) {
    instructions.push(
      "From `apps/native`, run the `ios` script for iOS or the `android` script for Android to build and launch the app. See [Expo development builds](https://docs.expo.dev/develop/development-builds/introduction/) for device setup.",
    );
  }

  if (isConvex) {
    instructions.push("Your app will connect to the Convex cloud backend automatically.");
  } else if (backend !== "none" && !isBackendSelf) {
    instructions.push("The API is running at [http://localhost:3000](http://localhost:3000).");
  }

  return instructions.join("\n");
}

function generateReactUiSection(hasReactWeb: boolean, projectName: string): string {
  if (!hasReactWeb) return "";

  return `
## UI Customization

React web apps in this stack share shadcn/ui primitives through \`packages/ui\`.

- Change design tokens and global styles in \`packages/ui/src/styles/globals.css\`
- Update shared primitives in \`packages/ui/src/components/*\`
- Adjust shadcn aliases or style config in \`packages/ui/components.json\` and \`apps/web/components.json\`

### Add more shared components

Run this from the project root to add more primitives to the shared UI package:

\`\`\`bash
npx shadcn@latest add accordion dialog popover sheet table -c packages/ui
\`\`\`

Import shared components like this:

\`\`\`tsx
import { Button } from "@${projectName}/ui/components/button"
\`\`\`

### Add app-specific blocks

If you want to add app-specific blocks instead of shared primitives, run the shadcn CLI from \`apps/web\`.
`;
}

function generateProjectStructure(config: ProjectConfig): string {
  const { projectName, frontend, backend, addons, api, auth, database, orm } = config;
  const isConvex = backend === "convex";
  const structure: string[] = [`${projectName}/`, "├── apps/"];
  const hasAppWebFrontend = hasWebFrontend(frontend);
  const isBackendSelf = backend === "self";
  const hasReactWeb = frontend.some((f) =>
    ["tanstack-router", "react-router", "tanstack-start", "next"].includes(f),
  );
  const hasNative = hasNativeFrontend(frontend);
  const hasDbPackage = !isConvex && database !== "none" && orm !== "none";

  if (hasAppWebFrontend) {
    const frontendTypes = {
      "tanstack-router": "React + TanStack Router",
      "react-router": "React + React Router",
      next: "Next.js",
      "tanstack-start": "React + TanStack Start",
      svelte: "SvelteKit",
      nuxt: "Nuxt",
      solid: "Solid",
      astro: "Astro",
    } satisfies Record<string, string>;
    let frontendType = "";
    for (const selectedFrontend of frontend) {
      if (hasOwnKey(frontendTypes, selectedFrontend)) {
        frontendType = frontendTypes[selectedFrontend];
        break;
      }
    }

    const prefix = isBackendSelf ? "└──" : "├──";
    const desc = isBackendSelf ? "Fullstack application" : "Frontend application";
    structure.push(`│   ${prefix} web/         # ${desc} (${frontendType})`);
  }

  if (hasNative) {
    structure.push("│   ├── native/      # Mobile application (React Native, Expo)");
  }

  if (addons.includes("starlight")) {
    structure.push("│   ├── docs/        # Documentation site (Astro Starlight)");
  }

  if (!isBackendSelf && backend !== "none" && !isConvex) {
    const backendName = (backend[0]?.toUpperCase() ?? "") + backend.slice(1);
    const apiName = api !== "none" ? api.toUpperCase() : "";
    const desc = apiName ? `${backendName}, ${apiName}` : backendName;
    structure.push(`│   └── server/      # Backend API (${desc})`);
  }

  if (isConvex || backend !== "none" || hasReactWeb) {
    structure.push("├── packages/");

    if (hasReactWeb) {
      structure.push("│   ├── ui/          # Shared shadcn/ui components and styles");
    }

    if (isConvex) {
      structure.push("│   ├── backend/     # Convex backend functions and schema");
      if (auth === "clerk") {
        structure.push(
          "│   │   ├── convex/    # Convex functions and schema",
          "│   │   └── .env.local # Convex environment variables",
        );
      }
    }

    if (!isConvex) {
      if (api !== "none") {
        structure.push("│   ├── api/         # API layer / business logic");
      }
      if (auth === "better-auth") {
        structure.push("│   ├── auth/        # Authentication configuration & logic");
      }
      if (hasDbPackage) {
        structure.push("│   └── db/          # Database schema & queries");
      }
    }
  }

  return structure.join("\n");
}

function generateFeaturesList(
  database: ProjectConfig["database"],
  auth: ProjectConfig["auth"],
  addons: ProjectConfig["addons"],
  orm: ProjectConfig["orm"],
  runtime: ProjectConfig["runtime"],
  frontend: ProjectConfig["frontend"],
  backend: ProjectConfig["backend"],
  api: ProjectConfig["api"],
  dbSetup: ProjectConfig["dbSetup"],
): string {
  const isConvex = backend === "convex";
  const hasNative = hasNativeFrontend(frontend);
  const hasAppWebFrontend = hasWebFrontend(frontend);
  const hasReactWeb = frontend.some((f) =>
    ["tanstack-router", "react-router", "tanstack-start", "next"].includes(f),
  );
  const usesTailwind = hasAppWebFrontend || frontend.includes("native-uniwind");

  const features = ["- **TypeScript** - For type safety and improved developer experience"];

  const frontendFeatures = {
    "tanstack-router": "- **TanStack Router** - File-based routing with full type safety",
    "react-router": "- **React Router** - Declarative routing for React",
    next: "- **Next.js** - Full-stack React framework",
    "tanstack-start": "- **TanStack Start** - SSR framework with TanStack Router",
    svelte: "- **SvelteKit** - Web framework for building Svelte apps",
    nuxt: "- **Nuxt** - The Intuitive Vue Framework",
    solid: "- **Solid** - Solid application with file-based routing and SSR",
    astro: "- **Astro** - The web framework for content-driven websites",
  } satisfies Record<string, string>;

  for (const fe of frontend) {
    if (hasOwnKey(frontendFeatures, fe)) {
      features.push(frontendFeatures[fe]);
      break;
    }
  }

  if (hasNative) {
    features.push(
      "- **React Native** - Build mobile apps using React",
      "- **Expo** - Tools for React Native development",
    );
  }

  if (usesTailwind) {
    features.push("- **TailwindCSS** - Utility-first CSS for rapid UI development");
  }

  if (hasReactWeb) {
    features.push("- **Shared UI package** - shadcn/ui primitives live in `packages/ui`");
  }

  const backendFeatures = {
    convex: "- **Convex** - Reactive backend-as-a-service platform",
    hono: "- **Hono** - Lightweight, performant server framework",
    express: "- **Express** - Fast, unopinionated web framework",
    fastify: "- **Fastify** - Fast, low-overhead web framework",
    elysia: "- **Elysia** - Type-safe, high-performance framework",
  } satisfies Record<string, string>;

  if (hasOwnKey(backendFeatures, backend)) {
    features.push(backendFeatures[backend]);
  }

  if (!isConvex && api === "trpc") {
    features.push("- **tRPC** - End-to-end type-safe APIs");
  } else if (!isConvex && api === "orpc") {
    features.push("- **oRPC** - End-to-end type-safe APIs with OpenAPI integration");
  }

  if (!isConvex && backend !== "none" && runtime !== "none") {
    const runtimeName = runtime === "bun" ? "Bun" : runtime === "node" ? "Node.js" : runtime;
    features.push(`- **${runtimeName}** - Runtime environment`);
  }

  if (database !== "none" && !isConvex) {
    const ormNames = {
      drizzle: "Drizzle",
      prisma: "Prisma",
      mongoose: "Mongoose",
    } satisfies Record<string, string>;
    const dbNames = {
      sqlite: dbSetup === "d1" ? "Cloudflare D1" : "SQLite/Turso",
      postgres: "PostgreSQL",
      mysql: "MySQL",
      mongodb: "MongoDB",
    } satisfies Record<string, string>;
    const ormName = hasOwnKey(ormNames, orm) ? ormNames[orm] : "ORM";
    const dbName = hasOwnKey(dbNames, database) ? dbNames[database] : "Database";
    features.push(`- **${ormName}** - TypeScript-first ORM`, `- **${dbName}** - Database engine`);
  }

  if (auth !== "none") {
    const authLabel = auth === "clerk" ? "Clerk" : "Better-Auth";
    features.push(`- **Authentication** - ${authLabel}`);
  }

  const addonFeatures = {
    pwa: "- **PWA** - Progressive Web App support",
    tauri: "- **Tauri** - Build native desktop applications",
    electrobun: "- **Electrobun** - Lightweight desktop shell for web frontends",
    biome: "- **Biome** - Linting and formatting",
    oxlint: "- **Oxlint** - Oxlint + Oxfmt (linting & formatting)",
    husky: "- **Husky** - Git hooks for code quality",
    starlight: "- **Starlight** - Documentation site with Astro",
    turborepo: "- **Turborepo** - Optimized monorepo build system",
    nx: "- **Nx** - Smart monorepo task orchestration and caching",
    "vite-plus":
      "- **Vite+** - Unified Vite toolchain, workspace task runner, linting, and formatting",
  } satisfies Record<string, string>;

  for (const addon of addons) {
    if (hasOwnKey(addonFeatures, addon)) {
      features.push(addonFeatures[addon]);
    }
  }

  return features.join("\n");
}

function generateDatabaseSetup(config: ProjectConfig, packageManagerRunCmd: string): string {
  const { database, orm, dbSetup, backend } = config;
  if (database === "none") return "";

  const isBackendSelf = backend === "self";
  const envPath = isBackendSelf ? "apps/web/.env" : "apps/server/.env";
  const ormLabels = {
    drizzle: "Drizzle ORM",
    prisma: "Prisma",
    mongoose: "Mongoose",
    none: "ORM",
  } satisfies Record<ProjectConfig["orm"], string>;
  const ormDesc = orm === "none" ? "" : ` with ${ormLabels[orm] || orm}`;
  const dbSupport = getDbScriptSupport(config);
  const isD1Alchemy = dbSupport.isD1Alchemy;
  const isAlchemyManagedDatabase = usesAlchemyManagedDatabase(config);

  let setup = "## Database Setup\n\n";

  if (orm === "prisma" && !isD1Alchemy) {
    setup += `Generate the Prisma client before development, typechecking, or building, including in CI and deployment builds. Run this again after changing the Prisma schema:\n
\`\`\`bash
${packageManagerRunCmd} db:generate
\`\`\`\n\n`;
  }

  if (isAlchemyManagedDatabase) {
    const provider =
      dbSetup === "prisma-postgres"
        ? "Prisma Postgres"
        : dbSetup === "planetscale"
          ? "PlanetScale"
          : "Neon";
    const migrationWorkflow =
      orm === "prisma"
        ? `The scaffold includes an initial Prisma migration when generated models need one. Create and commit later migrations with \`${packageManagerRunCmd} db:migrate\`; deployment applies checked-in migrations with \`prisma migrate deploy\`.`
        : `Generate and commit migration SQL with \`${packageManagerRunCmd} db:generate\`. Deployment applies checked-in migrations after provisioning the database.`;
    const costNote =
      dbSetup === "planetscale"
        ? "\n\nThe generated PlanetScale resource uses the `PS_DEV` size. PlanetScale may charge for this database; adjust `clusterSize` in `packages/infra/alchemy.run.ts` before deployment if needed."
        : "";

    return `${setup}Alchemy provisions ${provider}, passes its connection credentials directly to the deployed application, and manages database deployment in the same stack as the consuming app. You do not need to copy a hosted \`DATABASE_URL\` into the app environment.

${migrationWorkflow}${costNote}

Run \`${packageManagerRunCmd} dev\` or \`${packageManagerRunCmd} deploy\` from the project root to let Alchemy supply the connection. For standalone type checks and builds outside Alchemy, export the database settings from the app's \`${config.addons.includes("varlock") ? ".env.schema" : ".env.example"}\` using a local database. Migration generation with Drizzle and Prisma client generation work before provisioning.
`;
  }

  if (isD1Alchemy) {
    const steps: string[] = [];

    if (dbSupport.hasDbGenerate) {
      steps.push(
        `${steps.length + 1}. ${
          orm === "prisma" ? "Generate the Prisma client" : "Generate migration files"
        }:
\`\`\`bash
${packageManagerRunCmd} db:generate
\`\`\``,
      );
    }

    if (dbSupport.hasDbMigrate) {
      steps.push(`${steps.length + 1}. Create and apply Prisma migrations locally:
\`\`\`bash
${packageManagerRunCmd} db:migrate
\`\`\``);
    }

    const localOwner = getLocalD1Owner(config);
    if (localOwner === "wrangler") {
      steps.push(`${steps.length + 1}. Apply the migrations to the local development database:
\`\`\`bash
${packageManagerRunCmd} db:migrate:local
\`\`\`
Wrangler applies migrations to the local D1 database using \`apps/web/wrangler.jsonc\`. Alchemy migrates the deployed database during \`deploy\`.`);
    } else if (localOwner === "alchemy-provider") {
      steps.push(
        `${steps.length + 1}. Run \`${packageManagerRunCmd} dev\` to apply migrations to local D1 and start the app with its \`DB\` binding.`,
      );
    }

    return `${setup}This project uses Cloudflare D1 (SQLite)${ormDesc}.

Runtime database access uses the Cloudflare \`DB\` binding from \`packages/infra/alchemy.run.ts\`. If a local \`DATABASE_URL\` is present, it is only for database tooling.

Alchemy provisions the D1 database and applies migrations during \`deploy\`.

${steps.join("\n\n")}
`;
  }

  const sqliteEnvStep = `Update your \`.env\` file in the \`${isBackendSelf ? "apps/web" : "apps/server"}\` directory with the appropriate connection details if needed.`;
  const sqliteSetup =
    dbSetup === "d1"
      ? `1. D1 local development and migrations are handled automatically by Alchemy during dev and deploy.

2. ${sqliteEnvStep}`
      : usesTursoDevServer(config)
        ? `1. Start the local SQLite database${dbSetup === "turso" ? " (optional)" : ""}:
\`\`\`bash
${packageManagerRunCmd} db:local
\`\`\`

2. ${sqliteEnvStep}`
        : `1. SQLite stores data in a local file, so no database server is needed. Applying the schema creates the file \`DATABASE_URL\` points to.

2. ${sqliteEnvStep}`;

  const dbDescriptions = {
    sqlite: `This project uses SQLite${ormDesc}.

${sqliteSetup}`,

    postgres: `This project uses PostgreSQL${ormDesc}.

1. Make sure you have a PostgreSQL database set up.
2. Update your \`${envPath}\` file with your PostgreSQL connection details.`,

    mysql: `This project uses MySQL${ormDesc}.

1. Make sure you have a MySQL database set up.
2. Update your \`${envPath}\` file with your MySQL connection details.`,

    mongodb: `This project uses MongoDB ${ormDesc.replace(" with ", "with ")}.

1. Make sure you have MongoDB set up.
2. Update your \`${envPath}\` file with your MongoDB connection URI.`,
  } satisfies Record<string, string>;

  setup += dbDescriptions[database] || "";

  if (dbSupport.hasDbPush) {
    setup += `

3. Apply the schema to your database:
\`\`\`bash
${packageManagerRunCmd} db:push
\`\`\`
`;
  }

  return setup;
}

function generateScriptsList(
  packageManagerRunCmd: string,
  config: ProjectConfig,
  hasNative: boolean,
): string {
  const { addons, backend, frontend, webDeploy, serverDeploy } = config;
  const isConvex = backend === "convex";
  const isBackendSelf = backend === "self";
  const hasWeb = frontend.some((f) =>
    [
      "tanstack-router",
      "react-router",
      "tanstack-start",
      "next",
      "nuxt",
      "svelte",
      "solid",
      "astro",
    ].includes(f),
  );
  const dbSupport = getDbScriptSupport(config);
  const hasAxiom = addons.includes("axiom");
  const hasAxiomWebRuntime =
    hasAxiom &&
    frontend.some((item) => ["next", "tanstack-start", "nuxt", "svelte", "astro"].includes(item));
  const hasAxiomServerRuntime =
    hasAxiom && ["hono", "express", "fastify", "elysia"].includes(backend);

  let scripts = `- \`${packageManagerRunCmd} dev\`: Start all applications in development mode
- \`${packageManagerRunCmd} build\`: Build all applications`;

  if (hasWeb && !hasAxiomWebRuntime) {
    scripts += `\n- \`${packageManagerRunCmd} dev:web\`: Start only the web application`;
  }

  if (isConvex) {
    scripts += `\n- \`${packageManagerRunCmd} dev:setup\`: Setup and configure your Convex project`;
  } else if (backend !== "none" && !isBackendSelf && !hasAxiomServerRuntime) {
    scripts += `\n- \`${packageManagerRunCmd} dev:server\`: Start only the server`;
  }

  scripts += `\n- \`${packageManagerRunCmd} check-types\`: Check TypeScript types across all apps`;

  if (hasNative) {
    scripts += `\n- \`${packageManagerRunCmd} dev:native\`: Start the React Native/Expo development server`;
  }

  if (dbSupport.hasDbScripts) {
    if (dbSupport.hasDbPush) {
      scripts += `\n- \`${packageManagerRunCmd} db:push\`: Push schema changes to database`;
    }
    if (dbSupport.hasDbGenerate) {
      scripts += `\n- \`${packageManagerRunCmd} db:generate\`: Generate database client/types`;
    }
    if (dbSupport.hasDbMigrate) {
      scripts += `\n- \`${packageManagerRunCmd} db:migrate\`: Run database migrations`;
    }
    if (dbSupport.hasDbStudio) {
      scripts += `\n- \`${packageManagerRunCmd} db:studio\`: Open database studio UI`;
    }
  }

  if (usesTursoDevServer(config) && dbSupport.hasDbScripts) {
    scripts += `\n- \`${packageManagerRunCmd} db:local\`: Start the local SQLite database`;
  }

  if (addons.includes("vite-plus")) {
    const hasVitePlusNativeHooks = !addons.includes("husky") && !addons.includes("lefthook");

    scripts += `\n- \`${packageManagerRunCmd} check\`: Run Vite+ format/lint checks and workspace TypeScript checks
- \`${packageManagerRunCmd} lint\`: Run Vite+ lint checks
- \`${packageManagerRunCmd} format\`: Run Vite+ formatting
- \`${packageManagerRunCmd} staged\`: Run Vite+ checks against staged files`;

    if (hasVitePlusNativeHooks) {
      scripts += `\n- \`${packageManagerRunCmd} hooks:setup\`: Install Vite+ native Git hooks with \`vp config\``;
    }
  } else if (addons.includes("biome")) {
    scripts += `\n- \`${packageManagerRunCmd} check\`: Run Biome formatting and linting`;
  } else if (addons.includes("oxlint")) {
    scripts += `\n- \`${packageManagerRunCmd} check\`: Run Oxlint and Oxfmt`;
  }

  if (addons.includes("pwa")) {
    scripts += `\n- \`cd apps/web && ${packageManagerRunCmd} generate-pwa-assets\`: Generate PWA assets`;
  }

  if (addons.includes("tauri")) {
    scripts += `\n- \`cd apps/web && ${packageManagerRunCmd} desktop:dev\`: Start Tauri desktop app in development
- \`cd apps/web && ${packageManagerRunCmd} desktop:build\`: Build Tauri desktop app`;
    const staticBuildNote = getDesktopStaticBuildNote(frontend);
    if (staticBuildNote) {
      scripts += `\n- Note: ${staticBuildNote}`;
    }
  }

  if (addons.includes("electrobun")) {
    scripts += `\n- \`${packageManagerRunCmd} dev:desktop\`: Start the Electrobun desktop app with HMR
- \`${packageManagerRunCmd} build:desktop\`: Build the stable Electrobun desktop app
- \`${packageManagerRunCmd} build:desktop:canary\`: Build the canary Electrobun desktop app`;
    const staticBuildNote = getDesktopStaticBuildNote(frontend);
    if (staticBuildNote) {
      scripts += `\n- Note: ${staticBuildNote}`;
    }
  }

  if (addons.includes("starlight")) {
    scripts += `\n- \`cd apps/docs && ${packageManagerRunCmd} dev\`: Start documentation site
- \`cd apps/docs && ${packageManagerRunCmd} build\`: Build documentation site`;
  }

  if (webDeploy === "docker" || serverDeploy === "docker") {
    scripts += `\n- \`${packageManagerRunCmd} docker:build\`: Build the Docker Compose images
- \`${packageManagerRunCmd} docker:up\`: Build and start the Docker Compose stack
- \`${packageManagerRunCmd} docker:logs\`: Tail logs from the Docker Compose stack
- \`${packageManagerRunCmd} docker:down\`: Stop the Docker Compose stack`;
  }

  if (webDeploy === "vercel" || serverDeploy === "vercel") {
    const v = getVercelScriptNames(webDeploy, serverDeploy);
    scripts += `\n- \`${packageManagerRunCmd} ${v.setup}\`: Link this repo to a Vercel project (first-time setup)
- \`${packageManagerRunCmd} dev:vercel\`: Run the Vercel Services dev environment locally
- \`${packageManagerRunCmd} ${v.envPreview}\`: Sync local env files to the Vercel preview environment
- \`${packageManagerRunCmd} ${v.envProduction}\`: Sync local env files to the Vercel production environment
- \`${packageManagerRunCmd} ${v.deploy}\`: Create a Vercel preview deployment
- \`${packageManagerRunCmd} ${v.deployProd}\`: Deploy to Vercel production
- \`${packageManagerRunCmd} ${v.deployCheck}\`: Dry-run a deploy to preview framework detection and included files without uploading`;
  }

  return scripts;
}

function generateDeploymentCommands(
  packageManagerRunCmd: string,
  webDeploy: ProjectConfig["webDeploy"],
  serverDeploy: ProjectConfig["serverDeploy"],
  backend: ProjectConfig["backend"],
  auth: ProjectConfig["auth"],
  frontend: ProjectConfig["frontend"],
  database: ProjectConfig["database"],
  dbSetup: ProjectConfig["dbSetup"],
  addons: ProjectConfig["addons"],
): string {
  const hasCloudflare = webDeploy === "cloudflare" || serverDeploy === "cloudflare";
  const hasPrismaCompute = webDeploy === "prisma" || serverDeploy === "prisma";
  const hasAxiom = addons.includes("axiom");
  const hasAlchemyCompute = hasCloudflare || hasPrismaCompute;
  const hasAlchemy = hasAlchemyCompute || hasAxiom;
  const hasDocker = webDeploy === "docker" || serverDeploy === "docker";
  const hasVercel = webDeploy === "vercel" || serverDeploy === "vercel";

  if (!hasAlchemy && !hasDocker && !hasVercel) {
    return "";
  }

  const lines: string[] = ["## Deployment"];

  if (hasAlchemy) {
    const targetLabel = [
      ...(isAlchemyDeployTarget(webDeploy)
        ? [`web on ${webDeploy === "cloudflare" ? "Cloudflare" : "Prisma"}`]
        : []),
      ...(isAlchemyDeployTarget(serverDeploy) && backend !== "self"
        ? [`server on ${serverDeploy === "cloudflare" ? "Cloudflare" : "Prisma"}`]
        : []),
      ...(hasAxiom ? ["Axiom observability"] : []),
    ].join(" + ");
    const alchemyDeployScript =
      !hasAlchemyCompute && (hasVercel || hasDocker)
        ? "deploy:infra"
        : hasVercel
          ? isAlchemyDeployTarget(webDeploy)
            ? "deploy:web"
            : "deploy:server"
          : "deploy";
    const alchemyExec = packageManagerRunCmd.startsWith("npm")
      ? "npx"
      : packageManagerRunCmd.startsWith("pnpm")
        ? "pnpm exec"
        : "bunx";

    lines.push(
      "",
      "### Alchemy",
      "",
      `- Target: ${targetLabel}`,
      `- Configure provider accounts: \`cd packages/infra && ${alchemyExec} alchemy profile edit\``,
      `- Dev: ${packageManagerRunCmd} dev`,
      `- Deploy: ${packageManagerRunCmd} ${alchemyDeployScript}`,
      `- Destroy: ${packageManagerRunCmd} destroy`,
      "",
      "`alchemy profile edit` stores the selected Axiom, Cloudflare, Neon, PlanetScale, and/or Prisma provider profiles under `~/.alchemy`; no provider-specific setup command is required by this scaffold.",
      "",
      "Development defaults to `dev_<username>`. Deploy and destroy default to `live_<username>`. Set `ALCHEMY_STAGE` to override the default. For production, run the deploy with an explicit stage from `packages/infra`:",
      "",
      "```bash",
      `cd packages/infra && ${alchemyExec} alchemy deploy --stage production`,
      "```",
    );

    if (addons.includes("varlock") && webDeploy === "prisma" && frontend.includes("next")) {
      lines.push(
        "",
        "Alchemy generates the Varlock encryption key for Prisma Compute. For a standalone Next.js build outside Alchemy, generate a local key with `varlock generate-key` and set `_VARLOCK_ENV_KEY` to the same value at build time and runtime. Keep this key out of version control.",
      );
    }

    if (hasAxiom) {
      lines.push(
        "",
        "Alchemy creates a stage-specific Axiom dataset and a least-privilege ingest token. `dev` injects the credentials into the observed apps without writing the token to an env file.",
      );
      if (hasVercel) {
        lines.push(
          "Link the Vercel project before the Alchemy deploy. Deploy from `packages/infra` with `alchemy deploy --stage preview` or `alchemy deploy --stage production` to sync Axiom credentials to the matching Vercel environment. Personal stages do not change shared Vercel credentials.",
        );
      }
      if (hasDocker) {
        lines.push(
          "For a deployed Docker image, pass `AXIOM_API_KEY`, `AXIOM_DATASET`, and `AXIOM_EDGE_URL` through the target platform's secret manager. Local observed development runs through Alchemy with the credentials injected in memory.",
        );
      }
    }

    const hasWeb = hasWebFrontend(frontend);
    const needsCorsOrigin = backend !== "self" && isAlchemyDeployTarget(serverDeploy) && hasWeb;
    const prismaAuthTarget =
      auth === "better-auth" && backend === "self" && webDeploy === "prisma"
        ? { envPath: "apps/web/.env", label: "web" }
        : auth === "better-auth" && backend !== "self" && serverDeploy === "prisma"
          ? { envPath: "apps/server/.env", label: "server" }
          : undefined;

    if (needsCorsOrigin || prismaAuthTarget) {
      lines.push("", "### Production origins", "");
    }
    if (needsCorsOrigin) {
      lines.push(
        "- Required after the first deploy: set `CORS_ORIGIN` in `apps/server/.env` to the exact deployed web origin, such as `https://app.example.com`, then deploy the server again.",
      );
    }
    if (prismaAuthTarget) {
      lines.push(
        `- Prisma + Better Auth: after the first deploy, set \`BETTER_AUTH_URL\` in \`${prismaAuthTarget.envPath}\` to the returned ${prismaAuthTarget.label} URL, then deploy again.`,
      );
    }
  }

  if (hasDocker) {
    const targetLabel =
      webDeploy === "docker" && (serverDeploy === "docker" || backend === "self")
        ? "web + server"
        : webDeploy === "docker"
          ? "web"
          : "server";

    lines.push(
      "",
      "### Docker Compose",
      "",
      `- Target: ${targetLabel}`,
      "- Config: `docker-compose.yml` (app Dockerfiles live in `apps/*/Dockerfile`)",
      `- Build images: ${packageManagerRunCmd} docker:build`,
      `- Start: ${packageManagerRunCmd} docker:up`,
      `- Logs: ${packageManagerRunCmd} docker:logs`,
      `- Stop: ${packageManagerRunCmd} docker:down`,
      "",
      "Environment variables are read from each app's `.env` file (baked into web builds for public variables) and overridden in `docker-compose.yml` for container networking.",
    );

    if (
      database === "sqlite" &&
      dbSetup === "none" &&
      isDatabaseConsumedByDocker({ backend, serverDeploy, webDeploy })
    ) {
      lines.push(
        "",
        `Docker Compose uses the local \`./.data/local.db\` file. Run \`${packageManagerRunCmd} db:push\` before starting the stack.`,
      );
    }

    lines.push(
      "",
      "For more details, see the guide on [Deploying with Docker Compose](https://www.better-t-stack.dev/docs/guides/docker).",
    );
  }

  if (hasVercel) {
    const vercelNames = getVercelScriptNames(webDeploy, serverDeploy);
    const targetLabel =
      webDeploy === "vercel" && (serverDeploy === "vercel" || backend === "self")
        ? "web + server"
        : webDeploy === "vercel"
          ? "web"
          : "server";

    lines.push(
      "",
      "### Vercel Services",
      "",
      `- Target: ${targetLabel}`,
      "- Config: `vercel.json`",
      `- Link the project first: ${packageManagerRunCmd} ${vercelNames.setup}`,
      `- Local Vercel dev: ${packageManagerRunCmd} dev:vercel`,
      `- Sync preview env: ${packageManagerRunCmd} ${vercelNames.envPreview}`,
      `- Sync production env: ${packageManagerRunCmd} ${vercelNames.envProduction}`,
      `- Dry-run check (no upload): ${packageManagerRunCmd} ${vercelNames.deployCheck}`,
      `- Preview deploy: ${packageManagerRunCmd} ${vercelNames.deploy}`,
      `- Production deploy: ${packageManagerRunCmd} ${vercelNames.deployProd}`,
    );

    if (webDeploy === "vercel" && serverDeploy === "vercel" && backend !== "self") {
      lines.push(
        "- Web requests under `/api/*` route to the server service, which serves those paths directly. Local server URLs include `/api` too.",
      );
    }

    lines.push(
      "Vercel Services share project environment variables, but deploys do not upload local `.env` files automatically. Link the project with `vercel link`, then run the env sync command before your first deploy (otherwise the deployment starts with no env vars), or pass one-off envs with `vercel deploy -e KEY=value`.",
      `Pass Vercel CLI flags to the env sync command directly, for example: \`${packageManagerRunCmd} ${vercelNames.envProduction} --scope your-team\`.`,
    );
    if (addons.includes("varlock") && webDeploy === "vercel" && frontend.includes("next")) {
      lines.push(
        "Next.js builds on Vercel freeze the env into the bundle, encrypted with `_VARLOCK_ENV_KEY`. The env sync command sets a fresh key for that environment, so run it before deploying.",
      );
    }
    lines.push(
      "",
      "For more details, see the guide on [Deploying to Vercel](https://www.better-t-stack.dev/docs/guides/vercel).",
    );
  }

  return `${lines.join("\n")}\n`;
}

function generateGitHooksSection(
  packageManagerRunCmd: string,
  addons: ProjectConfig["addons"],
): string {
  const hasHusky = addons.includes("husky");
  const hasLefthook = addons.includes("lefthook");
  const hasVitePlus = addons.includes("vite-plus");
  const hasVitePlusNativeHooks = hasVitePlus && !hasHusky && !hasLefthook;
  const hasLinting = addons.includes("biome") || addons.includes("oxlint") || hasVitePlus;

  if (!hasHusky && !hasLinting) {
    return "";
  }

  const lines: string[] = ["## Git Hooks and Formatting", ""];

  if (hasHusky) {
    lines.push(`- Initialize hooks: \`${packageManagerRunCmd} prepare\``);
  }

  if (hasVitePlusNativeHooks) {
    lines.push(
      `- Optional native Vite+ hooks: \`${packageManagerRunCmd} hooks:setup\``,
      "- Docs: [Vite+ commit hooks](https://viteplus.dev/guide/commit-hooks)",
    );
  }

  if (hasLinting) {
    lines.push(`- Run checks: \`${packageManagerRunCmd} check\``);
  }

  return `${lines.join("\n")}\n\n`;
}

function getVercelScriptNames(
  webDeploy: ProjectConfig["webDeploy"] | undefined,
  serverDeploy: ProjectConfig["serverDeploy"] | undefined,
) {
  const mixedCloud = isAlchemyDeployTarget(webDeploy) || isAlchemyDeployTarget(serverDeploy);
  const target = webDeploy === "vercel" ? "web" : "server";
  const deploy = mixedCloud ? `deploy:${target}` : "deploy";
  return {
    setup: "deploy:setup",
    envPreview: "env:preview",
    envProduction: "env:production",
    deploy,
    deployProd: `${deploy}:prod`,
    deployCheck: "deploy:check",
  };
}
