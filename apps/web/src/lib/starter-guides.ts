import type { Starter } from "@better-t-stack/types";

import { SITE_URL } from "./site";
import { generateStackCommand, generateStackUrlFromState } from "./stack-utils";
import { toStackState } from "./starter-stack";

const firstChanges = {
  "tanstack-router-hono": [
    "apps/web/src/routes/todos.tsx",
    "Add an open-todo count above the list. Toggle an item and check that the count follows the refreshed tRPC query.",
  ],
  "nextjs-better-auth": [
    "apps/web/src/app/dashboard/page.tsx",
    "Show the signed-in email beside the dashboard heading. Visit /dashboard in a private window to check the server redirects you to /login.",
  ],
  "nextjs-hono": [
    "apps/server/src/index.ts",
    "Add a GET /health route to Hono. Stop Next.js and request the route on port 3000 to check the API runs independently.",
  ],
  "tanstack-start-drizzle": [
    "packages/db/src/schema/todo.ts",
    "Add an optional due date to the Drizzle table. Push the schema, then expose the field on the todo form.",
  ],
  "tanstack-start-hono": [
    "apps/web/src/routes/todos.tsx",
    "Add a retry action to the todo query. Stop the Hono service to exercise the error state while the Start app stays online.",
  ],
  "tanstack-start-convex": [
    "packages/backend/convex/todos.ts",
    "Trim the text in the create mutation and reject empty input. Test both paths from the Start todo page.",
  ],
  "nextjs-convex": [
    "apps/web/src/app/todos/page.tsx",
    "Display a completed count derived from the live query. Toggle a todo in another tab and watch the count change.",
  ],
  "tanstack-router-elysia": [
    "apps/server/src/index.ts",
    "Add an Elysia route returning a small JSON status object. Fetch it from the React home route and handle an offline server.",
  ],
  "nextjs-prisma-postgres": [
    "packages/db/prisma/schema/todo.prisma",
    "Add a priority field with a default so existing rows stay valid. Regenerate Prisma Client, push the schema and sort the tRPC query by priority.",
  ],
  "nextjs-expo-monorepo": [
    "packages/api/src/routers/todo.ts",
    "Limit the length of a new todo in the shared tRPC input schema. Submit a longer title from both the web and mobile forms.",
  ],
  "expo-convex": [
    "apps/native/app/(drawer)/todos.tsx",
    "Add a filter for unfinished items. Change a todo from a second device to check that the filtered list stays in sync.",
  ],
  "expo-hono": [
    "apps/native/app/(drawer)/todos.tsx",
    "Disable the submit button while the oRPC mutation runs. Test rapid taps with a slow network connection.",
  ],
  "sveltekit-better-auth": [
    "apps/web/src/routes/dashboard/+page.server.ts",
    "Return a display name from the server load function. Render it on the dashboard and test the signed-out redirect.",
  ],
  "nuxt-postgres": [
    "apps/web/app/pages/todos.vue",
    "Add an empty state when the first query finishes with no rows. Create an item and reload the page to check persistence.",
  ],
  "astro-better-auth": [
    "apps/web/src/pages/dashboard.astro",
    "Render a greeting using the server-side session. Verify that signing out prevents the dashboard from rendering.",
  ],
  "solid-hono": [
    "apps/web/src/routes/todos.tsx",
    "Derive a remaining count with a Solid memo. Toggle a checkbox to see the count update after the oRPC mutation.",
  ],
  "react-router-express": [
    "apps/web/src/routes/todos.tsx",
    "Show a retry button when the Express API is unavailable. Restart the Node service and retry without navigating away.",
  ],
  "hono-cloudflare-d1": [
    "packages/infra/alchemy.run.ts",
    "Trace the D1 resource to the API Worker binding. Add a todo through the React client and check that it survives a local restart.",
  ],
  "nextjs-cloudflare": [
    "packages/db/src/schema/todo.ts",
    "Add a defaulted column, generate a migration and restart local development. Verify the Next.js todo page can read existing D1 rows.",
  ],
  "sveltekit-cloudflare": [
    "apps/web/src/routes/todos/+page.svelte",
    "Display a completed count and reload the SvelteKit page after toggling an item. Check that the value persists in local D1.",
  ],
  "astro-cloudflare": [
    "apps/web/src/pages/rpc/[...rest].ts",
    "Trace how the Astro endpoint builds the request context. Add a response header and inspect it on a todo request to the Worker.",
  ],
  "nuxt-cloudflare": [
    "apps/web/server/routes/rpc/[...].ts",
    "Follow a todo request through the Nitro handler. Add timing around the RPC call and inspect the local Worker logs.",
  ],
  "tanstack-start-cloudflare": [
    "apps/web/src/routes/api/rpc/$.ts",
    "Trace a same-origin RPC request from the Start client. Add timing to the handler and compare the first local D1 read with a second read.",
  ],
  "nextjs-docker": [
    "docker-compose.yml",
    "Change the host port for the web service and update the public auth origin to match. Keep the container port and internal PostgreSQL hostname unchanged.",
  ],
  "tanstack-router-fastify": [
    "apps/server/src/index.ts",
    "Add a Fastify health route that runs a lightweight database query. Test its response before and after stopping the development database.",
  ],
  "nextjs-ai-sdk": [
    "apps/web/src/app/api/ai/route.ts",
    "Give the model a system instruction to answer in one sentence. Send a message from /ai and inspect the streamed response.",
  ],
  "tanstack-router-convex": [
    "apps/web/src/routes/todos.tsx",
    "Show distinct loading and empty states for the subscription. Try a fresh Convex deployment, then add its first todo.",
  ],
  "hono-drizzle": [
    "packages/api/src/routers/todo.ts",
    "Add a Drizzle filter to return only incomplete rows from a new procedure. Compare its response with getAll after completing a todo.",
  ],
  "express-prisma": [
    "packages/api/src/routers/todo.ts",
    "Add a tRPC query that uses Prisma to count completed items. Compare the count with the list after a mutation.",
  ],
  "tanstack-router-tauri": [
    "apps/web/src/routes/index.tsx",
    "Add a keyboard shortcut to the home route. Run the same screen in the browser and the Tauri window to check for shortcut conflicts.",
  ],
} satisfies Record<Starter["slug"], [string, string]>;

function setupSteps(config: Starter["config"]) {
  const steps = ["With Bun installed, run `cd my-app` and `bun install`."];
  const native = config.frontend.some((id) => id.startsWith("native-"));
  const env = config.backend === "self" ? "apps/web/.env" : "apps/server/.env";
  if (config.runtime === "node") steps.push("Install Node.js to run the API service.");
  if (config.backend === "convex") {
    const variable = native
      ? "EXPO_PUBLIC_CONVEX_URL"
      : config.frontend.includes("next")
        ? "NEXT_PUBLIC_CONVEX_URL"
        : "VITE_CONVEX_URL";
    steps.push(
      `Run \`bun run dev:setup\` and connect a Convex project. Set \`${variable}\` in \`apps/${native ? "native" : "web"}/.env\` to the deployment URL from \`packages/backend/.env.local\`.`,
    );
  } else if (config.dbSetup === "d1") {
    steps.push(
      "Run `bun run db:generate` to create D1 migrations. Alchemy supplies the local `DB` binding. Deployment requires a Cloudflare account.",
    );
  } else if (config.database !== "none") {
    if (config.dbSetup === "docker")
      steps.push(
        "Start Docker and run `bun run db:start`. Wait for PostgreSQL to accept connections.",
      );
    if (config.database === "postgres")
      steps.push(`Set \`DATABASE_URL\` in \`${env}\` to a development PostgreSQL database.`);
    if (config.orm === "prisma") steps.push("Run `bun run db:generate` to generate Prisma Client.");
    steps.push("Run `bun run db:push` to apply the schema to the development database.");
  }
  if (config.examples.includes("ai"))
    steps.push(
      "Set `GOOGLE_GENERATIVE_AI_API_KEY` in `apps/web/.env`. Model requests may incur charges.",
    );
  if (native && config.backend !== "convex")
    steps.push(
      "On a physical device, point `EXPO_PUBLIC_SERVER_URL` in `apps/native/.env` at the API's reachable LAN address.",
    );
  if (config.addons.includes("tauri")) {
    steps.push(
      "Install Rust and the Tauri system prerequisites. Run `cd apps/web` and `bun run desktop:dev` to launch the desktop window.",
    );
  } else {
    steps.push(
      "Run `bun run dev` from the project root." +
        (native ? " Open the Expo app on a simulator or device." : ""),
    );
  }
  return steps;
}

export function starterGuide(starter: Starter, baseUrl = SITE_URL) {
  const stack = toStackState(starter.config);
  const [file, task] = firstChanges[starter.slug];
  return {
    ...starter,
    url: `${SITE_URL}/stacks/${starter.slug}`,
    command: generateStackCommand(stack),
    builderUrl: generateStackUrlFromState(stack, baseUrl),
    steps: setupSteps(starter.config),
    firstChange: { file, task },
  };
}
