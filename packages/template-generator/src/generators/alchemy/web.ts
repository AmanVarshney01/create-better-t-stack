import {
  prismaWebEnvEntries,
  selfCloudflareWebEnvEntries,
  splitCloudflareWebEnvEntries,
} from "./env";
import {
  getPrismaWebsiteFramework,
  assertNever,
  type AlchemyDeploymentPlan,
  type DeployedWebFramework,
} from "./plan";
import { writeLines, writeObject, type AlchemyWriter } from "./writer";

function writeEnv(writer: AlchemyWriter, entries: readonly string[]): void {
  writeObject(writer, "env: {", () => writeLines(writer, entries), "},");
}

function webDevPort(framework: DeployedWebFramework): number {
  if (framework === "react-router" || framework === "svelte") return 5173;
  if (framework === "astro") return 4321;
  return 3001;
}

function writeNextWebsite(
  writer: AlchemyWriter,
  plan: AlchemyDeploymentPlan,
  declaration: string,
  entries: readonly string[],
): void {
  writeObject(
    writer,
    `${declaration} Effect.gen(function* () {`,
    () => {
      writeObject(writer, "const env = {", () => writeLines(writer, entries), "};");
      writer.writeLine('const rootDir = "../../apps/web";');
      writer.writeLine("if ((yield* Alchemy.AlchemyContext).dev) {");
      writer.indent(() => {
        writer.writeLine('return yield* Cloudflare.Website.Nextjs("web", {');
        writer.indent(() => {
          writer.writeLine("rootDir,");
          writer.writeLine("env,");
          writer.writeLine(`dev: { mode: "hmr", port: ${webDevPort("next")} },`);
        });
        writer.writeLine("});");
      });
      writer.writeLine("}");
      // Alchemy's built-in Next.js runner omits the asset routing options required by OpenNext.
      writer.writeLine(
        "// Build with OpenNext's CLI so its asset routing checks use wrangler.jsonc.",
      );
      writeObject(
        writer,
        'return yield* Cloudflare.Website.StaticSite("web", {',
        () => {
          writer.writeLine("cwd: rootDir,");
          writer.writeLine(`command: "${plan.config.packageManager} run build:cloudflare",`);
          writer.writeLine("memo: false,");
          writer.writeLine('outdir: ".open-next/assets",');
          writer.writeLine("main: `${rootDir}/.open-next/bundle/worker.js`,");
          writer.writeLine("bundle: false,");
          writer.writeLine(
            'compatibility: { flags: ["nodejs_compat", "global_fetch_strictly_public"] },',
          );
          writer.writeLine(
            'assets: { runWorkerFirst: true, htmlHandling: "none", notFoundHandling: "none" },',
          );
          writer.writeLine("env: { ...env, WORKER_SELF_REFERENCE: Cloudflare.Workers.Self },");
        },
        "});",
      );
    },
    "});",
  );
}

function writeFrameworkWebsite(
  writer: AlchemyWriter,
  declaration: string,
  framework: "svelte" | "nuxt" | "astro",
  entries: readonly string[],
): void {
  const providers = { svelte: "SvelteKit", nuxt: "Nuxt", astro: "Astro" };
  writeObject(
    writer,
    `${declaration} Cloudflare.Website.${providers[framework]}("web", {`,
    () => {
      writer.writeLine('rootDir: "../../apps/web",');
      if (framework === "nuxt") {
        writer.writeLine(
          'compatibility: { flags: ["nodejs_compat", "global_fetch_strictly_public"] },',
        );
      }
      writeEnv(writer, entries);
      writer.writeLine(`dev: { port: ${webDevPort(framework)} },`);
    },
    "});",
  );
}

function writeVite(
  writer: AlchemyWriter,
  declaration: string,
  framework: "tanstack-router" | "react-router" | "tanstack-start" | "solid",
  entries: readonly string[],
): void {
  writeObject(
    writer,
    `${declaration} Cloudflare.Website.Vite("web", {`,
    () => {
      writer.writeLine('rootDir: "../../apps/web",');
      if (framework !== "tanstack-router") {
        writeObject(
          writer,
          "compatibility: {",
          () => {
            writer.writeLine(
              framework === "react-router"
                ? 'flags: ["nodejs_compat"],'
                : 'flags: ["nodejs_compat", "global_fetch_strictly_public"],',
            );
          },
          "},",
        );
      }
      if (framework === "tanstack-router") {
        writeObject(
          writer,
          "assets: {",
          () => {
            writer.writeLine('htmlHandling: "auto-trailing-slash",');
            writer.writeLine('notFoundHandling: "single-page-application",');
          },
          "},",
        );
      }
      writeEnv(writer, entries);
      writeObject(
        writer,
        "dev: {",
        () => writer.writeLine(`port: ${webDevPort(framework)},`),
        "},",
      );
    },
    "});",
  );
}

function writeCloudflareWeb(
  writer: AlchemyWriter,
  plan: AlchemyDeploymentPlan,
  framework: DeployedWebFramework,
  topology: "self" | "split",
): void {
  const declaration = topology === "self" ? "export const web =" : "const webWorker = yield*";
  const entries =
    topology === "self"
      ? selfCloudflareWebEnvEntries(plan, framework)
      : splitCloudflareWebEnvEntries(plan, framework);

  switch (framework) {
    case "next":
      writeNextWebsite(writer, plan, declaration, entries);
      break;
    case "svelte":
    case "nuxt":
    case "astro":
      writeFrameworkWebsite(writer, declaration, framework, entries);
      break;
    case "tanstack-router":
    case "react-router":
    case "tanstack-start":
    case "solid":
      writeVite(writer, declaration, framework, entries);
      break;
    default:
      assertNever(framework);
  }
}

function writePrismaWeb(writer: AlchemyWriter, plan: AlchemyDeploymentPlan): void {
  if (plan.web.target !== "prisma") return;
  const { framework, topology } = plan.web;
  const websiteFramework = getPrismaWebsiteFramework(plan.config);

  writer.writeLine("export const web = Effect.gen(function* () {");
  writer.indent(() => {
    if (topology === "self") {
      writer.writeLine("const resolvedDatabaseEnv = yield* databaseEnv;");
    } else if (plan.server.target !== "none") {
      writer.writeLine("const deployedServer = yield* server;");
    }
    if (plan.hasAxiomWebRuntime) {
      writer.writeLine("const resolvedObservabilityEnv = yield* observabilityEnv;");
    }
    writer.blankLine();
    writeObject(
      writer,
      "const webEnv = {",
      () => {
        writeLines(writer, prismaWebEnvEntries(plan, framework));
      },
      "};",
    );

    writer.blankLine();
    if (websiteFramework) {
      writer.writeLine(`return yield* Prisma.Website.${websiteFramework}("web", {`);
      writer.indent(() => {
        writer.writeLine("project: prismaProject,");
        writer.writeLine('rootDir: "../../apps/web",');
        writer.writeLine("env: webEnv,");
        writer.writeLine('compute: { healthCheck: { path: "/" }, destroyOldDeployment: true },');
        writer.writeLine(`dev: { port: ${webDevPort(framework)} },`);
      });
      writer.writeLine("});");
    } else {
      writer.writeLine('return yield* Prisma.Compute("web", {');
      writer.indent(() => {
        writer.writeLine("project: yield* prismaProject,");
        writer.writeLine('path: "../../apps/web",');
        if (framework === "solid" || framework === "svelte") {
          // Solid uses Nitro directly. SvelteKit uses adapter-node with provisioned secrets.
          const solid = framework === "solid";
          writeObject(
            writer,
            "build: {",
            () => {
              writer.writeLine(`command: "${plan.config.packageManager} run build",`);
              writer.writeLine(`outdir: "${solid ? ".output" : "build"}",`);
              writer.writeLine(`entrypoint: "${solid ? "server/index.mjs" : "index.js"}",`);
              writer.writeLine("env: webEnv,");
            },
            "},",
          );
          writer.writeLine("port: 3000,");
        } else {
          const name = framework === "next" ? "nextjs" : framework;
          writer.writeLine(`build: { type: "auto", framework: "${name}", env: webEnv },`);
        }
        writer.writeLine(
          framework === "astro" ? 'env: { ...webEnv, HOST: "0.0.0.0" },' : "env: webEnv,",
        );
        writer.writeLine('healthCheck: { path: "/" },');
        writer.writeLine("destroyOldDeployment: true,");
        writeObject(
          writer,
          "dev: {",
          () => {
            writer.writeLine(`command: "${plan.config.packageManager} run dev:bare",`);
            writer.writeLine(`port: ${webDevPort(framework)},`);
            writer.writeLine("env: webEnv,");
          },
          "},",
        );
      });
      writer.writeLine("});");
    }
  });
  writer.writeLine("});");
}

export function writeExportedWebResource(writer: AlchemyWriter, plan: AlchemyDeploymentPlan): void {
  if (plan.web.target === "prisma") {
    writePrismaWeb(writer, plan);
    return;
  }
  if (plan.web.target === "cloudflare" && plan.web.topology === "self") {
    writeCloudflareWeb(writer, plan, plan.web.framework, "self");
    writer.blankLine();
    writer.writeLine("export type WebEnv = Cloudflare.InferEnv<typeof web>;");
  }
}

export function writeStackWebResource(writer: AlchemyWriter, plan: AlchemyDeploymentPlan): void {
  if (plan.web.target === "none") return;
  if (plan.web.target === "cloudflare" && plan.web.topology === "split") {
    writeCloudflareWeb(writer, plan, plan.web.framework, "split");
  } else {
    writer.writeLine("const webWorker = yield* web;");
  }
}
