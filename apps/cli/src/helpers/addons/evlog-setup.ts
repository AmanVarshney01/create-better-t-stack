import path from "node:path";

import { EMBEDDED_TEMPLATES, processTemplateString } from "@better-t-stack/template-generator";
import { assertSafeWritePath } from "@better-t-stack/template-generator/fs-writer";
import { Result } from "better-result";
import fs from "fs-extra";
import { ts } from "ts-morph";

import type { Backend, Frontend, ProjectConfig } from "../../types";
import { AddonSetupError } from "../../utils/errors";
import { formatCode } from "../../utils/file-formatter";
import { replaceProjectFile } from "../../utils/replace-project-file";

type EvlogBackend = Extract<Backend, "hono" | "express" | "fastify" | "elysia">;
type EvlogWebFrontend = Extract<Frontend, "next" | "nuxt" | "svelte" | "tanstack-start" | "astro">;

const evlogBackends = ["hono", "express", "fastify", "elysia"] as const;
const evlogWebFrontends = ["next", "nuxt", "svelte", "tanstack-start", "astro"] as const;
const NODE_DEV_FS_DRAIN_EXPRESSION =
  'process.env.NODE_ENV === "production" ? undefined : createFsDrain()';
const SVELTE_DEV_FS_DRAIN_EXPRESSION = "dev ? createFsDrain() : undefined";
const ASTRO_DEV_FS_DRAIN_EXPRESSION = "import.meta.env.DEV ? createFsDrain() : undefined";

function isEvlogBackend(backend: Backend): backend is EvlogBackend {
  return (evlogBackends as readonly Backend[]).includes(backend);
}

function getEvlogWebFrontend(frontends: Frontend[]): EvlogWebFrontend | undefined {
  return frontends.find((frontend): frontend is EvlogWebFrontend =>
    (evlogWebFrontends as readonly Frontend[]).includes(frontend),
  );
}

function usesAxiom(config: ProjectConfig) {
  return config.addons.includes("axiom");
}

function shouldWireEvlogServerFsDrain(config: ProjectConfig) {
  return (
    !usesAxiom(config) &&
    isEvlogBackend(config.backend) &&
    config.runtime !== "workers" &&
    config.serverDeploy !== "cloudflare"
  );
}

function shouldWireEvlogWebFsDrain(config: ProjectConfig) {
  return (
    !usesAxiom(config) &&
    getEvlogWebFrontend(config.frontend) !== undefined &&
    config.webDeploy !== "cloudflare"
  );
}

export function supportsEvlogLocalLogs(config: ProjectConfig) {
  return shouldWireEvlogServerFsDrain(config) || shouldWireEvlogWebFsDrain(config);
}

function shouldIdentifyWebAuth(config: ProjectConfig) {
  return config.auth === "better-auth" && config.backend === "self";
}

function getEvlogServerMiddlewareMarker(backend: EvlogBackend, fsDrain: boolean, axiom = false) {
  const options = axiom
    ? "{ drain: createAxiomDrain() }"
    : fsDrain
      ? `{ drain: ${NODE_DEV_FS_DRAIN_EXPRESSION} }`
      : "";

  if (backend === "hono" || backend === "express") {
    return `app.use(evlog(${options}));`;
  }
  if (backend === "fastify") {
    return `fastify.register(evlog${options ? `, ${options}` : ""});`;
  }
  return `.use(evlog(${options}))`;
}

function findEvlogServerMiddlewareMarker(content: string, backend: EvlogBackend) {
  const axiomMarker = getEvlogServerMiddlewareMarker(backend, false, true);
  if (content.includes(axiomMarker)) return axiomMarker;
  const fsDrainMarker = getEvlogServerMiddlewareMarker(backend, true);
  return content.includes(fsDrainMarker)
    ? fsDrainMarker
    : getEvlogServerMiddlewareMarker(backend, false);
}

function prependMissingImports(content: string, imports: string[]) {
  const missingImports = imports.filter((line) => !content.includes(line));
  if (missingImports.length === 0) return content;

  const importBlock = `${missingImports.join("\n")}\n`;
  const referenceMatch = content.match(/^(?:\/\/\/ <reference[^\n]*>\n)+/);
  if (referenceMatch) {
    return `${referenceMatch[0]}${importBlock}${content.slice(referenceMatch[0].length)}`;
  }

  return `${importBlock}${content}`;
}

function addNamedImport(content: string, moduleName: string, names: string[]) {
  const importRegex = new RegExp(
    `import \\{([^}]+)\\} from "${moduleName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}";`,
  );
  const match = content.match(importRegex);

  if (!match) {
    return prependMissingImports(content, [`import { ${names.join(", ")} } from "${moduleName}";`]);
  }

  const existingNames = match[1]
    .split(",")
    .map((name) => name.trim())
    .filter(Boolean);
  const nextNames = [...existingNames];

  for (const name of names) {
    if (!nextNames.includes(name)) {
      nextNames.push(name);
    }
  }

  return content.replace(match[0], `import { ${nextNames.join(", ")} } from "${moduleName}";`);
}

function insertBeforeOnce(
  content: string,
  marker: string,
  snippet: string,
  alreadyPresent: string,
) {
  if (content.includes(alreadyPresent)) return content;
  if (!content.includes(marker)) return content;
  return content.replace(marker, `${snippet}${marker}`);
}

function insertAfterOnce(content: string, marker: string, snippet: string, alreadyPresent: string) {
  if (content.includes(alreadyPresent)) return content;
  if (!content.includes(marker)) return content;
  return content.replace(marker, `${marker}${snippet}`);
}

async function writeFileIfChanged(filePath: string, content: string) {
  const existing = (await fs.pathExists(filePath))
    ? await fs.readFile(filePath, "utf-8")
    : undefined;
  if (existing === content) return;
  await fs.ensureDir(path.dirname(filePath));
  await fs.writeFile(filePath, content);
}

async function updateFileIfExists(filePath: string, update: (content: string) => string) {
  if (!(await fs.pathExists(filePath))) return;
  const content = await fs.readFile(filePath, "utf-8");
  const nextContent = update(content);
  if (nextContent !== content) {
    await fs.writeFile(filePath, nextContent);
  }
}

function usesCreateAuthFactory(config: ProjectConfig) {
  return (
    config.runtime === "workers" ||
    config.serverDeploy === "cloudflare" ||
    (config.backend === "self" && config.webDeploy === "cloudflare")
  );
}

function getAuthImportLine(config: ProjectConfig, source: string) {
  return usesCreateAuthFactory(config)
    ? `import { createAuth } from "${source}";`
    : `import { auth } from "${source}";`;
}

function getAuthExpression(config: ProjectConfig) {
  return usesCreateAuthFactory(config) ? "(await createAuth())" : "auth";
}

function addAiSdkEvlogTelemetry(content: string, loggerExpression: string) {
  let nextContent = addNamedImport(content, "evlog/ai", [
    "createAILogger",
    "createEvlogIntegration",
  ]);

  if (!nextContent.includes("const ai = createAILogger(")) {
    nextContent = nextContent.replace(
      /^([ \t]*)const model = /m,
      (_match, indent: string) =>
        `${indent}const ai = createAILogger(${loggerExpression});\n${indent}const model = `,
    );
  }

  if (!nextContent.includes("model: ai.wrap(model)")) {
    nextContent = nextContent.replace(
      /(const result = streamText\({\n\s*)model,/,
      "$1model: ai.wrap(model),",
    );
  }

  if (!nextContent.includes("createEvlogIntegration(ai)")) {
    const telemetry = /telemetry:\s*\{\s*integrations,?\s*\}/;
    nextContent = telemetry.test(nextContent)
      ? nextContent.replace(
          telemetry,
          "telemetry: { integrations: [createEvlogIntegration(ai), ...integrations] }",
        )
      : nextContent.replace(
          /^([ \t]*)model: ai\.wrap\(model\),/m,
          "$&\n$1telemetry: { integrations: [createEvlogIntegration(ai)] },",
        );
  }

  return nextContent;
}

function addEvlogBetterAuthServerSetup(
  content: string,
  backend: EvlogBackend,
  authExpression: string,
) {
  let nextContent = addNamedImport(content, "evlog/better-auth", [
    "createAuthMiddleware",
    "type BetterAuthInstance",
  ]);
  const usesAuthFactory = authExpression.endsWith("()");
  const evlogAuthExpression = `${authExpression} as BetterAuthInstance`;
  const authOptions = '{ exclude: ["/api/auth/**"], maskEmail: true }';
  const identifySnippet = usesAuthFactory
    ? ""
    : `const identifyUser = createAuthMiddleware(${evlogAuthExpression}, ${authOptions});\n\n`;
  const identifyUserSetup = usesAuthFactory
    ? `\n\tconst identifyUser = createAuthMiddleware(${evlogAuthExpression}, ${authOptions});`
    : "";

  if (backend === "hono") {
    const evlogMarker = findEvlogServerMiddlewareMarker(nextContent, backend);
    nextContent = insertBeforeOnce(
      nextContent,
      "const app = new Hono",
      identifySnippet,
      "createAuthMiddleware(",
    );
    return insertAfterOnce(
      nextContent,
      evlogMarker,
      `\napp.use("*", async (c, next) => {${identifyUserSetup}\n\tawait identifyUser(c.get("log"), c.req.raw.headers, c.req.path);\n\tawait next();\n});`,
      'identifyUser(c.get("log")',
    );
  }

  if (backend === "express") {
    const evlogMarker = findEvlogServerMiddlewareMarker(nextContent, backend);
    nextContent = addNamedImport(nextContent, "evlog/express", ["useLogger"]);
    nextContent = insertBeforeOnce(
      nextContent,
      "const app = express();",
      identifySnippet,
      "createAuthMiddleware(",
    );
    return insertAfterOnce(
      nextContent,
      evlogMarker,
      `\napp.use(async (req, _res, next) => {${identifyUserSetup}\n\tawait identifyUser(useLogger(), req.headers, req.path);\n\tnext();\n});`,
      "identifyUser(useLogger()",
    );
  }

  if (backend === "fastify") {
    const evlogMarker = findEvlogServerMiddlewareMarker(nextContent, backend);
    nextContent = addNamedImport(nextContent, "evlog/fastify", ["useLogger"]);
    nextContent = insertBeforeOnce(
      nextContent,
      "const fastify = Fastify",
      identifySnippet,
      "createAuthMiddleware(",
    );
    return insertAfterOnce(
      nextContent,
      evlogMarker,
      `\nfastify.addHook("preHandler", async (request) => {${identifyUserSetup}\n\tawait identifyUser(useLogger(), request.headers, request.url);\n});`,
      "identifyUser(useLogger()",
    );
  }

  const elysiaMarker = nextContent.includes("const app = new Elysia")
    ? "const app = new Elysia"
    : "new Elysia";
  nextContent = insertBeforeOnce(
    nextContent,
    elysiaMarker,
    identifySnippet,
    "createAuthMiddleware(",
  );
  const evlogMarker = findEvlogServerMiddlewareMarker(nextContent, backend);
  return insertAfterOnce(
    nextContent,
    evlogMarker,
    `\n\t.derive(async ({ request, log }) => {${identifyUserSetup.replace(/\n\t/g, "\n\t\t")}\n\t\tawait identifyUser(log, request.headers, new URL(request.url).pathname);\n\t\treturn {};\n\t})`,
    "identifyUser(log",
  );
}

export function addEvlogServerSetup(
  content: string,
  backend: EvlogBackend,
  serviceName: string,
  fsDrain: boolean,
  axiom = false,
) {
  const initSnippet = `initLogger({\n\tenv: { service: "${serviceName}" },\n});\n\n`;
  const evlogMarker = getEvlogServerMiddlewareMarker(backend, fsDrain, axiom);
  const legacyEvlogMarker = getEvlogServerMiddlewareMarker(backend, false);

  if (backend === "hono") {
    let nextContent = prependMissingImports(content, [
      'import { initLogger } from "evlog";',
      'import { evlog, type EvlogVariables } from "evlog/hono";',
      ...(fsDrain ? ['import { createFsDrain } from "evlog/fs";'] : []),
      ...(axiom ? ['import { createAxiomDrain } from "evlog/axiom";'] : []),
    ]);
    nextContent = insertBeforeOnce(
      nextContent,
      "const app = new Hono",
      initSnippet,
      "initLogger({",
    );
    nextContent = nextContent.replace(
      "const app = new Hono();",
      "const app = new Hono<EvlogVariables>();",
    );
    nextContent = nextContent
      .replace('import { logger } from "hono/logger";\n', "")
      .replace(/\napp\.use\(logger\(\)\);/, "");
    if (fsDrain) {
      nextContent = nextContent.replace(legacyEvlogMarker, evlogMarker);
    }
    return insertAfterOnce(
      nextContent,
      "const app = new Hono<EvlogVariables>();",
      `\n\n${evlogMarker}`,
      evlogMarker,
    );
  }

  if (backend === "express") {
    let nextContent = prependMissingImports(content, [
      'import { initLogger } from "evlog";',
      'import { evlog } from "evlog/express";',
      ...(fsDrain ? ['import { createFsDrain } from "evlog/fs";'] : []),
      ...(axiom ? ['import { createAxiomDrain } from "evlog/axiom";'] : []),
    ]);
    nextContent = insertBeforeOnce(
      nextContent,
      "const app = express();",
      initSnippet,
      "initLogger({",
    );
    if (fsDrain) {
      nextContent = nextContent.replace(legacyEvlogMarker, evlogMarker);
    }
    return insertAfterOnce(
      nextContent,
      "const app = express();",
      `\n\n${evlogMarker}`,
      evlogMarker,
    );
  }

  if (backend === "fastify") {
    let nextContent = prependMissingImports(content, [
      'import { initLogger } from "evlog";',
      'import { evlog } from "evlog/fastify";',
      ...(fsDrain ? ['import { createFsDrain } from "evlog/fs";'] : []),
      ...(axiom ? ['import { createAxiomDrain } from "evlog/axiom";'] : []),
    ]);
    nextContent = insertBeforeOnce(
      nextContent,
      "const fastify = Fastify",
      initSnippet,
      "initLogger({",
    );
    if (fsDrain) {
      nextContent = nextContent.replace(legacyEvlogMarker, evlogMarker);
    }
    return insertBeforeOnce(
      nextContent,
      "fastify.register(fastifyCors",
      `${evlogMarker}\n`,
      evlogMarker,
    );
  }

  let nextContent = prependMissingImports(content, [
    'import { initLogger } from "evlog";',
    'import { evlog } from "evlog/elysia";',
    ...(fsDrain ? ['import { createFsDrain } from "evlog/fs";'] : []),
    ...(axiom ? ['import { createAxiomDrain } from "evlog/axiom";'] : []),
  ]);
  const elysiaMarker = nextContent.includes("const app = new Elysia")
    ? "const app = new Elysia"
    : "new Elysia";
  nextContent = insertBeforeOnce(nextContent, elysiaMarker, initSnippet, "initLogger({");
  if (fsDrain) {
    nextContent = nextContent.replace(legacyEvlogMarker, evlogMarker);
  }
  for (const marker of ["new Elysia({ adapter: node() })", "new Elysia()"]) {
    nextContent = insertAfterOnce(nextContent, marker, `\n\t${evlogMarker}`, evlogMarker);
  }
  return nextContent;
}

function addNuxtEvlogSetup(content: string, serviceName: string) {
  let nextContent = content;
  if (!nextContent.includes('"evlog/nuxt"') && !nextContent.includes("'evlog/nuxt'")) {
    nextContent = nextContent.replace(/modules:\s*\[/, (match) => `${match}\n    "evlog/nuxt",`);
  }

  if (!nextContent.includes("evlog:")) {
    nextContent = nextContent.replace(/\n\}\)\s*$/, (match) => {
      const contentBeforeConfigClose = nextContent.slice(0, -match.length);
      const needsComma = !/[,{]\s*$/.test(contentBeforeConfigClose);
      return `${needsComma ? "," : ""}\n  evlog: {\n    env: { service: "${serviceName}" },\n  },\n})`;
    });
  }

  return nextContent;
}

function addSvelteViteEvlogSetup(content: string, serviceName: string) {
  const nextContent = prependMissingImports(content, ['import evlog from "evlog/vite";']);
  if (nextContent.includes("evlog({")) return nextContent;

  const source = ts.createSourceFile("vite.config.ts", nextContent, ts.ScriptTarget.Latest, true);
  let insertion: number | undefined;
  let ssrInsertion: number | undefined;
  function visit(node: ts.Node) {
    if (insertion !== undefined) return;
    if (
      ts.isPropertyAssignment(node) &&
      node.name.getText(source) === "plugins" &&
      ts.isArrayLiteralExpression(node.initializer)
    ) {
      const kitPlugin = node.initializer.elements.find(
        (element) =>
          ts.isCallExpression(element) && element.expression.getText(source) === "sveltekit",
      );
      if (kitPlugin) {
        insertion = kitPlugin.getEnd();
        // Vite's define hook can only apply evlog's service config to bundled modules.
        // Prisma Compute already bundles all SSR dependencies.
        if (
          ts.isObjectLiteralExpression(node.parent) &&
          !node.parent.properties.some((property) => property.name?.getText(source) === "ssr")
        ) {
          ssrInsertion = node.getStart(source);
        }
        return;
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  if (insertion === undefined) return nextContent;
  const withPlugin = `${nextContent.slice(0, insertion)},\n    evlog({ service: ${JSON.stringify(serviceName)} })${nextContent.slice(insertion)}`;
  if (ssrInsertion === undefined) return withPlugin;
  return `${withPlugin.slice(0, ssrInsertion)}ssr: { noExternal: ["evlog"] },\n  ${withPlugin.slice(ssrInsertion)}`;
}

function getSvelteEvlogHooksCall(fsDrain: boolean, axiom = false) {
  if (axiom) return "createEvlogHooks({ drain: createAxiomDrain() })";
  return fsDrain
    ? `createEvlogHooks({ drain: ${SVELTE_DEV_FS_DRAIN_EXPRESSION} })`
    : "createEvlogHooks()";
}

function addSvelteHooksEvlogSetup(content: string, fsDrain: boolean, axiom: boolean) {
  let nextContent = prependMissingImports(content, [
    'import { createEvlogHooks } from "evlog/sveltekit";',
    ...(fsDrain ? ['import { createFsDrain } from "evlog/fs";'] : []),
    ...(axiom ? ['import { createAxiomDrain } from "evlog/axiom";'] : []),
  ]);
  if (fsDrain) {
    nextContent = addNamedImport(nextContent, "$app/env", ["dev"]);
  }
  const hooksCall = getSvelteEvlogHooksCall(fsDrain, axiom);
  if (fsDrain || axiom) {
    nextContent = nextContent.replaceAll("createEvlogHooks()", hooksCall);
  }

  if (!nextContent.includes("export const handle") && !nextContent.includes("const authHandle")) {
    if (!nextContent.includes("createEvlogHooks(")) {
      nextContent = `${nextContent.trimEnd()}\n\nexport const { handle, handleError } = ${hooksCall};\n`;
    }
    return nextContent;
  }

  nextContent = prependMissingImports(nextContent, [
    'import { sequence } from "@sveltejs/kit/hooks";',
  ]);
  if (!nextContent.includes("const { handle: evlogHandle, handleError }")) {
    nextContent = nextContent.replace(
      /((?:import .+\n)+)/,
      `$1\nconst { handle: evlogHandle, handleError } = ${hooksCall};\n\n`,
    );
  }
  nextContent = nextContent.replace(
    /export const handle(:\s*Handle)?\s*=\s*async/,
    (_match, typeAnnotation: string | undefined) =>
      `const authHandle${typeAnnotation ?? ""} = async`,
  );

  if (!nextContent.includes("sequence(evlogHandle, authHandle)")) {
    nextContent = `${nextContent.trimEnd()}\n\nexport const handle = sequence(evlogHandle, authHandle);\nexport { handleError };\n`;
  }

  return nextContent;
}

function addSvelteLocalsType(content: string) {
  let nextContent = prependMissingImports(content, ['import type { RequestLogger } from "evlog";']);

  if (nextContent.includes("log: RequestLogger")) return nextContent;

  if (nextContent.includes("// interface Locals {}")) {
    return nextContent.replace(
      "// interface Locals {}",
      "interface Locals {\n\t\t\tlog: RequestLogger;\n\t\t}",
    );
  }

  return nextContent.replace(
    "namespace App {",
    "namespace App {\n\t\tinterface Locals {\n\t\t\tlog: RequestLogger;\n\t\t}\n",
  );
}

function addTanstackStartRootEvlogSetup(content: string) {
  let nextContent = prependMissingImports(content, [
    'import { createMiddleware } from "@tanstack/react-start";',
    'import { evlogErrorHandler } from "evlog/nitro/v3";',
  ]);

  const middlewareEntry = "createMiddleware().server(evlogErrorHandler)";
  if (nextContent.includes(`middleware: [${middlewareEntry}]`)) {
    return nextContent;
  }

  if (nextContent.includes("middleware: [")) {
    return nextContent.replace("middleware: [", `middleware: [${middlewareEntry}, `);
  }

  if (/server:\s*{/.test(nextContent)) {
    return nextContent.replace(
      /server:\s*{\n/,
      `server: {\n    middleware: [${middlewareEntry}],\n`,
    );
  }

  return nextContent.replace(
    "head: () => ({",
    `server: {\n    middleware: [${middlewareEntry}],\n  },\n\n  head: () => ({`,
  );
}

function getInitLoggerSnippet(
  serviceName: string,
  fsDrain: boolean,
  indent: string,
  axiom = false,
) {
  const drain = axiom
    ? `\n${indent}drain: createAxiomDrain(),`
    : fsDrain
      ? `\n${indent}drain: ${ASTRO_DEV_FS_DRAIN_EXPRESSION},`
      : "";
  return `initLogger({\n${indent}env: { service: "${serviceName}" },${drain}\n});\n\n`;
}

function addAstroMiddlewareEvlogSetup(
  content: string,
  serviceName: string,
  fsDrain: boolean,
  axiom: boolean,
  cloudflare: boolean,
) {
  let nextContent = prependMissingImports(content, [
    'import { createRequestLogger, initLogger } from "evlog";',
    ...(fsDrain ? ['import { createFsDrain } from "evlog/fs";'] : []),
    ...(axiom ? ['import { createAxiomDrain } from "evlog/axiom";'] : []),
  ]);
  const initSnippet = getInitLoggerSnippet(serviceName, fsDrain, "  ", axiom);

  nextContent = insertBeforeOnce(
    nextContent,
    "export const onRequest",
    initSnippet,
    "initLogger({",
  );
  if (fsDrain && !nextContent.includes("drain:")) {
    nextContent = nextContent.replace(
      /initLogger\(\{\n(\s+env: \{ service: "[^"]+" \},)/,
      `initLogger({\n$1\n  drain: ${ASTRO_DEV_FS_DRAIN_EXPRESSION},`,
    );
  }

  if (nextContent.includes("createRequestLogger({")) return nextContent;

  const contextMarker = "export const onRequest = defineMiddleware(async (context, next) => {";
  if (nextContent.includes(contextMarker)) {
    nextContent = insertAfterOnce(
      nextContent,
      contextMarker,
      `\n  const url = new URL(context.request.url);\n  const log = createRequestLogger({\n    method: context.request.method,\n    path: url.pathname,\n${cloudflare ? "    waitUntil: context.locals.cfContext.waitUntil.bind(context.locals.cfContext),\n" : ""}  });\n\n  context.locals.log = log;\n`,
      "const log = createRequestLogger({",
    );

    return nextContent.replace(
      "return next();",
      "const response = await next();\n  log.set({ status: response.status });\n  log.emit();\n  return response;",
    );
  }

  const localsMarker =
    "export const onRequest = defineMiddleware(async ({ request, locals }, next) => {";
  if (nextContent.includes(localsMarker)) {
    nextContent = insertAfterOnce(
      nextContent,
      localsMarker,
      `\n  const url = new URL(request.url);\n  const log = createRequestLogger({\n    method: request.method,\n    path: url.pathname,\n${cloudflare ? "    waitUntil: locals.cfContext.waitUntil.bind(locals.cfContext),\n" : ""}  });\n\n  locals.log = log;\n`,
      "const log = createRequestLogger({",
    );

    return nextContent.replace(
      "return next();",
      "const response = await next();\n  log.set({ status: response.status });\n  log.emit();\n  return response;",
    );
  }

  return nextContent;
}

function addAstroLocalsType(content: string) {
  let nextContent = prependMissingImports(content, ['import type { RequestLogger } from "evlog";']);

  if (nextContent.includes("log: RequestLogger")) return nextContent;

  if (nextContent.includes("declare global {") && nextContent.includes("interface Locals {")) {
    return nextContent.replace(
      "interface Locals {",
      "interface Locals {\n      log: RequestLogger;",
    );
  }

  return `${nextContent.trimEnd()}\n\ndeclare global {\n  namespace App {\n    interface Locals {\n      log: RequestLogger;\n    }\n  }\n}\n`;
}

function addNextRouteWrappers(content: string) {
  let nextContent = prependMissingImports(content, ['import { withEvlog } from "@/lib/evlog";']);
  if (
    nextContent.includes("withEvlog(handler)") ||
    nextContent.includes("withEvlog(handleRequest)")
  ) {
    return nextContent;
  }

  nextContent = nextContent.replace(
    "export { handler as GET, handler as POST };",
    "export const GET = withEvlog(handler);\nexport const POST = withEvlog(handler);",
  );

  for (const method of ["GET", "POST", "PUT", "PATCH", "DELETE"]) {
    nextContent = nextContent.replace(
      `export const ${method} = handleRequest;`,
      `export const ${method} = withEvlog(handleRequest);`,
    );
  }

  return nextContent;
}

function addNextAiEvlogSetup(content: string) {
  let nextContent = addNamedImport(content, "@/lib/evlog", ["withEvlog", "useLogger"]);

  if (!nextContent.includes("withEvlog(async (req: Request)")) {
    nextContent = nextContent.replace(
      "export async function POST(req: Request) {",
      "export const POST = withEvlog(async (req: Request) => {",
    );
    if (nextContent.includes("export const POST = withEvlog(async (req: Request) => {")) {
      nextContent = nextContent.replace(/\n}\s*$/, "\n});\n");
    }
  }

  return addAiSdkEvlogTelemetry(nextContent, "useLogger()");
}

function addNuxtAiEvlogSetup(content: string) {
  const nextContent = addNamedImport(content, "evlog/nitro", ["useLogger"]);
  return addAiSdkEvlogTelemetry(nextContent, "useLogger(event)");
}

function addSvelteAiEvlogSetup(content: string) {
  const nextContent = content.replace(
    "export const POST: RequestHandler = async ({ request }) => {",
    "export const POST: RequestHandler = async ({ request, locals }) => {",
  );

  return addAiSdkEvlogTelemetry(nextContent, "locals.log");
}

function addTanstackStartAiEvlogSetup(content: string) {
  const nextContent = prependMissingImports(content, [
    'import { useLogger } from "evlog";',
    'import { useRequest } from "nitro/context";',
  ]);

  return addAiSdkEvlogTelemetry(nextContent, "useLogger({ context: useRequest().context ?? {} })");
}

function addBackendAiEvlogSetup(content: string, backend: EvlogBackend) {
  if (backend === "hono") {
    return addAiSdkEvlogTelemetry(content, 'c.get("log")');
  }

  if (backend === "express") {
    const nextContent = addNamedImport(content, "evlog/express", ["useLogger"]);
    return addAiSdkEvlogTelemetry(nextContent, "useLogger()");
  }

  if (backend === "fastify") {
    const nextContent = addNamedImport(content, "evlog/fastify", ["useLogger"]);
    return addAiSdkEvlogTelemetry(nextContent, "useLogger()");
  }

  return addAiSdkEvlogTelemetry(content, "context.log");
}

function addNextBetterAuthToRoute(content: string) {
  let nextContent = addNamedImport(content, "@/lib/evlog-auth", ["identifyEvlogUser"]);

  nextContent = nextContent.replace("function handler(req:", "async function handler(req:");

  for (const marker of [
    "async function handler(req: NextRequest) {",
    "async function handleRequest(req: NextRequest) {",
    "export const POST = withEvlog(async (req: Request) => {",
  ]) {
    nextContent = insertAfterOnce(
      nextContent,
      marker,
      "\n\tawait identifyEvlogUser(req);",
      "identifyEvlogUser(req)",
    );
  }

  return nextContent;
}

function addSvelteBetterAuthEvlogSetup(content: string, config: ProjectConfig) {
  if (!content.includes("authHandle") || content.includes("evlogAuthHandle")) {
    return content;
  }

  let nextContent = addNamedImport(content, "evlog/better-auth", ["createAuthMiddleware"]);
  if (!nextContent.includes('from "./services"')) {
    nextContent = prependMissingImports(nextContent, [getAuthImportLine(config, "./services")]);
  }
  let environmentBinding = "ENV";
  if (usesCreateAuthFactory(config) && config.webDeploy === "cloudflare") {
    const source = ts.createSourceFile("hooks.server.ts", nextContent, ts.ScriptTarget.Latest);
    const environmentImport = source.statements
      .filter(ts.isImportDeclaration)
      .filter(
        (statement) =>
          ts.isStringLiteral(statement.moduleSpecifier) &&
          statement.moduleSpecifier.text === "./env.server" &&
          !statement.importClause?.isTypeOnly,
      )
      .flatMap((statement) => {
        const bindings = statement.importClause?.namedBindings;
        return bindings && ts.isNamedImports(bindings) ? [...bindings.elements] : [];
      })
      .find(
        (specifier) =>
          !specifier.isTypeOnly &&
          ["ENV", "env"].includes((specifier.propertyName ?? specifier.name).text),
      );
    if (environmentImport) {
      environmentBinding = environmentImport.name.text;
    } else {
      nextContent = prependMissingImports(nextContent, ['import { ENV } from "./env.server";']);
    }
  }
  const authExpression = getAuthExpression(config);
  const authOptions = '{ exclude: ["/api/auth/**"], maskEmail: true }';
  const authHandleSnippet =
    usesCreateAuthFactory(config) && config.webDeploy === "cloudflare"
      ? `const evlogAuthHandle: Handle = async ({ event, resolve }) => {\n\tif (building) {\n\t\treturn resolve(event);\n\t}\n\n\tconst authEnv = ${environmentBinding};\n\tconst identifyUser = createAuthMiddleware(await createAuth(authEnv), ${authOptions});\n\tawait identifyUser(event.locals.log, event.request.headers, event.url.pathname);\n\treturn resolve(event);\n};\n\n`
      : `const identifyUser = createAuthMiddleware(${authExpression}, ${authOptions});\n\nconst evlogAuthHandle: Handle = async ({ event, resolve }) => {\n\tawait identifyUser(event.locals.log, event.request.headers, event.url.pathname);\n\treturn resolve(event);\n};\n\n`;

  const evlogHandleDeclaration = nextContent.match(
    /const \{ handle: evlogHandle, handleError \} = createEvlogHooks\([\s\S]*?\);\n\n/,
  )?.[0];
  if (evlogHandleDeclaration) {
    nextContent = insertAfterOnce(
      nextContent,
      evlogHandleDeclaration,
      authHandleSnippet,
      "evlogAuthHandle",
    );
  }

  return nextContent
    .replace(
      "sequence(evlogHandle as Handle, authHandle)",
      "sequence(evlogHandle, evlogAuthHandle, authHandle)",
    )
    .replace(
      "sequence(evlogHandle, authHandle)",
      "sequence(evlogHandle, evlogAuthHandle, authHandle)",
    );
}

function addAstroBetterAuthEvlogSetup(content: string, config: ProjectConfig) {
  if (content.includes("createAuthMiddleware(")) return content;

  let nextContent = addNamedImport(content, "evlog/better-auth", [
    "createAuthMiddleware",
    "type BetterAuthInstance",
  ]);
  if (!nextContent.includes('from "./services"')) {
    nextContent = prependMissingImports(nextContent, [getAuthImportLine(config, "./services")]);
  }
  const authExpression = getAuthExpression(config);
  const authOptions = '{ exclude: ["/api/auth/**"], maskEmail: true }';
  const usesFactory = usesCreateAuthFactory(config);
  if (!usesFactory) {
    nextContent = insertBeforeOnce(
      nextContent,
      "export const onRequest",
      `const identifyUser = createAuthMiddleware(${authExpression} as BetterAuthInstance, ${authOptions});\n\n`,
      "const identifyUser = createAuthMiddleware(",
    );
  }

  for (const marker of ["context.locals.log = log;", "locals.log = log;"]) {
    if (!nextContent.includes(marker)) continue;

    const requestExpression = marker.startsWith("context") ? "context.request" : "request";
    const identifySnippet = usesFactory
      ? `\n\n  const identifyUser = createAuthMiddleware(${authExpression} as BetterAuthInstance, ${authOptions});\n  await identifyUser(log, ${requestExpression}.headers, url.pathname);`
      : `\n\n  await identifyUser(log, ${requestExpression}.headers, url.pathname);`;

    return insertAfterOnce(nextContent, marker, identifySnippet, "identifyUser(log");
  }

  return nextContent;
}

function getNextEvlogFile(serviceName: string, fsDrain: boolean, axiom: boolean) {
  return `import { createEvlog } from "evlog/next";
import { createInstrumentation } from "evlog/next/instrumentation/create";
${fsDrain ? 'import { createFsDrain } from "evlog/fs";\n' : ""}
${axiom ? 'import { createAxiomDrain } from "evlog/axiom";\n' : ""}

export const { withEvlog, useLogger, log, createError } = createEvlog({
  service: "${serviceName}",
${axiom ? "  drain: createAxiomDrain(),\n" : fsDrain ? `  drain: ${NODE_DEV_FS_DRAIN_EXPRESSION},\n` : ""}});

export const { register, onRequestError } = createInstrumentation({
  service: "${serviceName}",
});
`;
}

const NITRO_V3_PLUGIN_IMPORT = 'import { definePlugin as defineNitroPlugin } from "nitro";\n';

function getNitroEvlogDrainFile(axiom = false, nitroV3 = false) {
  const pluginImport = nitroV3 ? NITRO_V3_PLUGIN_IMPORT : "";
  if (axiom)
    return `${pluginImport}import { createAxiomDrain } from "evlog/axiom";

export default defineNitroPlugin((nitroApp) => {
  nitroApp.hooks.hook("evlog:drain", createAxiomDrain());
});
`;

  return `${pluginImport}import { createFsDrain } from "evlog/fs";

export default defineNitroPlugin((nitroApp) => {
  if (!import.meta.dev) return;
  nitroApp.hooks.hook("evlog:drain", createFsDrain());
});
`;
}

function getNextInstrumentationFile() {
  return `import { defineNodeInstrumentation } from "evlog/next/instrumentation";

export const { register, onRequestError } = defineNodeInstrumentation(() => import("./src/lib/evlog"));
`;
}

function getNextProxyFile() {
  return `import { evlogMiddleware } from "evlog/next";

export const proxy = evlogMiddleware();

export const config = {
  matcher: ["/api/:path*"],
};
`;
}

function getNextEvlogAuthFile(config: ProjectConfig) {
  if (usesCreateAuthFactory(config)) {
    return `${getAuthImportLine(config, "../services")}
import { createAuthMiddleware, type BetterAuthInstance } from "evlog/better-auth";
import { useLogger } from "@/lib/evlog";

export async function identifyEvlogUser(request: Request) {
  const identifyUser = createAuthMiddleware(${getAuthExpression(config)} as BetterAuthInstance, {
    exclude: ["/api/auth/**"],
    maskEmail: true,
  });
  await identifyUser(useLogger(), request.headers, new URL(request.url).pathname);
}
`;
  }

  return `${getAuthImportLine(config, "../services")}
import { createAuthMiddleware, type BetterAuthInstance } from "evlog/better-auth";
import { useLogger } from "@/lib/evlog";

const identifyUser = createAuthMiddleware(${getAuthExpression(config)} as BetterAuthInstance, {
  exclude: ["/api/auth/**"],
  maskEmail: true,
});

export async function identifyEvlogUser(request: Request) {
  await identifyUser(useLogger(), request.headers, new URL(request.url).pathname);
}
`;
}

// evlog documents createAuthMiddleware in a server middleware: it runs before the route
// handler, so requests that throw are still tagged with the user.
function getTanstackStartEvlogAuthMiddlewareFile(config: ProjectConfig) {
  if (usesCreateAuthFactory(config)) {
    return `${getAuthImportLine(config, "../../src/services")}
import { createAuthMiddleware, type BetterAuthInstance } from "evlog/better-auth";
import { useLogger } from "evlog/nitro/v3";
import { defineHandler } from "nitro";

export default defineHandler(async (event) => {
  const identifyUser = createAuthMiddleware(${getAuthExpression(config)} as BetterAuthInstance, {
    exclude: ["/api/auth/**"],
    maskEmail: true,
  });
  await identifyUser(useLogger(event), event.req.headers, event.url.pathname);
});
`;
  }

  return `${getAuthImportLine(config, "../../src/services")}
import { createAuthMiddleware, type BetterAuthInstance } from "evlog/better-auth";
import { useLogger } from "evlog/nitro/v3";
import { defineHandler } from "nitro";

const identifyUser = createAuthMiddleware(${getAuthExpression(config)} as BetterAuthInstance, {
  exclude: ["/api/auth/**"],
  maskEmail: true,
});

export default defineHandler(async (event) => {
  await identifyUser(useLogger(event), event.req.headers, event.url.pathname);
});
`;
}

function getNuxtEvlogAuthMiddlewareFile(config: ProjectConfig) {
  if (usesCreateAuthFactory(config)) {
    const usesCloudflareRequestEnv = config.backend === "self" && config.webDeploy === "cloudflare";
    const authExpression = usesCloudflareRequestEnv
      ? "(await createAuth((event.context.cloudflare as { env: CloudflareEnv }).env))"
      : getAuthExpression(config);
    return `${getAuthImportLine(config, "../../src/services")}
${usesCloudflareRequestEnv ? `import type { CloudflareEnv } from "../../src/env.server";\n` : ""}
import { createAuthMiddleware, type BetterAuthInstance } from "evlog/better-auth";

export default defineEventHandler(async (event) => {
  if (!event.context.log) return;
  const identify = createAuthMiddleware(${authExpression} as BetterAuthInstance, {
    exclude: ["/api/auth/**"],
    maskEmail: true,
  });
  await identify(event.context.log, event.headers, event.path);
});
`;
  }

  return `${getAuthImportLine(config, "../../src/services")}
import { createAuthMiddleware, type BetterAuthInstance } from "evlog/better-auth";

const identify = createAuthMiddleware(${getAuthExpression(config)} as BetterAuthInstance, {
  exclude: ["/api/auth/**"],
  maskEmail: true,
});

export default defineEventHandler(async (event) => {
  if (!event.context.log) return;
  await identify(event.context.log, event.headers, event.path);
});
`;
}

function getTanstackNitroConfigFile(serviceName: string) {
  return `import { defineConfig } from "nitro";
import evlog from "evlog/nitro/v3";

export default defineConfig({
  serverDir: "./server",
  experimental: {
    asyncContext: true,
  },
  modules: [
    evlog({
      env: { service: "${serviceName}" },
    }),
  ],
});
`;
}

function getAstroMiddlewareFile(
  serviceName: string,
  fsDrain: boolean,
  axiom: boolean,
  cloudflare: boolean,
) {
  return `import { defineMiddleware } from "astro:middleware";
import { createRequestLogger, initLogger } from "evlog";
${fsDrain ? 'import { createFsDrain } from "evlog/fs";\n' : ""}
${axiom ? 'import { createAxiomDrain } from "evlog/axiom";\n' : ""}

${getInitLoggerSnippet(serviceName, fsDrain, "  ", axiom).trimEnd()}

export const onRequest = defineMiddleware(async ({ request, locals }, next) => {
  const url = new URL(request.url);
  const log = createRequestLogger({
    method: request.method,
    path: url.pathname,
${cloudflare ? "    waitUntil: locals.cfContext.waitUntil.bind(locals.cfContext),\n" : ""}  });

  locals.log = log;

  try {
    const response = await next();
    log.set({ status: response.status });
    log.emit();
    return response;
  } catch (error) {
    log.error(error instanceof Error ? error : new Error(String(error)));
    log.emit();
    throw error;
  }
});
`;
}

function getAstroEnvFile() {
  return `/// <reference types="astro/client" />

import type { RequestLogger } from "evlog";

declare global {
  namespace App {
    interface Locals {
      log: RequestLogger;
    }
  }
}
`;
}

async function setupNextEvlog(config: ProjectConfig, serviceName: string) {
  const webDir = path.join(config.projectDir, "apps/web");
  const fsDrain = shouldWireEvlogWebFsDrain(config);
  const axiom = usesAxiom(config);

  const evlogPath = path.join(webDir, "src/lib/evlog.ts");
  if (!(await fs.pathExists(evlogPath))) {
    await writeFileIfChanged(evlogPath, getNextEvlogFile(serviceName, fsDrain, axiom));
  }

  const identifyWebAuth = shouldIdentifyWebAuth(config);

  if (identifyWebAuth) {
    const evlogAuthPath = path.join(webDir, "src/lib/evlog-auth.ts");
    if (!(await fs.pathExists(evlogAuthPath))) {
      await writeFileIfChanged(evlogAuthPath, getNextEvlogAuthFile(config));
    }
  }

  const instrumentationPath = path.join(webDir, "instrumentation.ts");
  if (!(await fs.pathExists(instrumentationPath))) {
    await writeFileIfChanged(instrumentationPath, getNextInstrumentationFile());
  }

  const proxyPath = path.join(webDir, "src/proxy.ts");
  const rootProxyPath = path.join(webDir, "proxy.ts");
  if (!(await fs.pathExists(proxyPath)) && !(await fs.pathExists(rootProxyPath))) {
    await writeFileIfChanged(proxyPath, getNextProxyFile());
  }

  const updateNextApiRoute = (content: string) => {
    let nextContent = addNextRouteWrappers(content);
    if (identifyWebAuth) {
      nextContent = addNextBetterAuthToRoute(nextContent);
    }
    return nextContent;
  };

  await updateFileIfExists(
    path.join(webDir, "src/app/api/trpc/[trpc]/route.ts"),
    updateNextApiRoute,
  );
  await updateFileIfExists(
    path.join(webDir, "src/app/api/rpc/[[...rest]]/route.ts"),
    updateNextApiRoute,
  );

  if (config.examples.includes("ai")) {
    await updateFileIfExists(path.join(webDir, "src/app/api/ai/route.ts"), (content) => {
      let nextContent = addNextAiEvlogSetup(content);
      if (identifyWebAuth) {
        nextContent = addNextBetterAuthToRoute(nextContent);
      }
      return nextContent;
    });
  }
}

async function setupNuxtEvlog(config: ProjectConfig, serviceName: string) {
  const webDir = path.join(config.projectDir, "apps/web");
  const fsDrain = shouldWireEvlogWebFsDrain(config);
  await updateFileIfExists(path.join(webDir, "nuxt.config.ts"), (content) =>
    addNuxtEvlogSetup(content, serviceName),
  );

  if (fsDrain || usesAxiom(config)) {
    const drainPath = path.join(webDir, "server/plugins/evlog-drain.ts");
    if (!(await fs.pathExists(drainPath))) {
      await writeFileIfChanged(
        drainPath,
        getNitroEvlogDrainFile(usesAxiom(config), config.frontend.includes("tanstack-start")),
      );
    }
  }

  if (shouldIdentifyWebAuth(config)) {
    const authMiddlewarePath = path.join(webDir, "server/middleware/evlog-auth.ts");
    if (!(await fs.pathExists(authMiddlewarePath))) {
      await writeFileIfChanged(authMiddlewarePath, getNuxtEvlogAuthMiddlewareFile(config));
    }
  }

  if (config.examples.includes("ai")) {
    await updateFileIfExists(path.join(webDir, "server/api/ai.post.ts"), addNuxtAiEvlogSetup);
  }
}

async function setupSvelteEvlog(config: ProjectConfig, serviceName: string) {
  const webDir = path.join(config.projectDir, "apps/web");
  const fsDrain = shouldWireEvlogWebFsDrain(config);
  const axiom = usesAxiom(config);
  await updateFileIfExists(path.join(webDir, "vite.config.ts"), (content) =>
    addSvelteViteEvlogSetup(content, serviceName),
  );

  const hooksPath = path.join(webDir, "src/hooks.server.ts");
  if (await fs.pathExists(hooksPath)) {
    await updateFileIfExists(hooksPath, (content) =>
      addSvelteHooksEvlogSetup(content, fsDrain, axiom),
    );
  } else {
    await writeFileIfChanged(
      hooksPath,
      `import { createEvlogHooks } from "evlog/sveltekit";
${fsDrain ? 'import { createFsDrain } from "evlog/fs";\n' : ""}
${axiom ? 'import { createAxiomDrain } from "evlog/axiom";\n' : ""}
${fsDrain ? 'import { dev } from "$app/env";\n' : ""}

export const { handle, handleError } = ${getSvelteEvlogHooksCall(fsDrain, axiom)};
`,
    );
  }

  await updateFileIfExists(path.join(webDir, "src/app.d.ts"), addSvelteLocalsType);

  if (shouldIdentifyWebAuth(config)) {
    await updateFileIfExists(path.join(webDir, "src/hooks.server.ts"), (content) =>
      addSvelteBetterAuthEvlogSetup(content, config),
    );
  }

  if (config.examples.includes("ai")) {
    await updateFileIfExists(
      path.join(webDir, "src/routes/api/ai/+server.ts"),
      addSvelteAiEvlogSetup,
    );
  }
}

const workerLogger = "apps/web/src/lib/evlog.ts";
const workerAiRoute = "apps/web/src/routes/api/ai/$.ts";

export function usesEvlogWorker(config: ProjectConfig) {
  return (
    config.webDeploy === "cloudflare" &&
    config.frontend.includes("tanstack-start") &&
    config.addons.some((addon) => addon === "evlog" || addon === "axiom")
  );
}

export async function inspectEvlogWorker(config: ProjectConfig) {
  if (!usesEvlogWorker(config)) return { missing: false };

  let missing = false;
  for (const { file, content } of getTanstackWorkerFiles(config)) {
    const status = await workerFileStatus(config.projectDir, file, content);
    if (status === "conflict") {
      return {
        missing,
        conflict: `Cannot set up evlog without replacing ${file}. Move it aside before retrying, then merge your changes into the generated file.`,
      };
    }
    if (status === "missing") missing = true;
  }
  if (config.backend === "self" && config.examples.includes("ai")) {
    const safe = await Result.tryPromise({
      try: async () => {
        const route = path.join(config.projectDir, workerAiRoute);
        await assertSafeWritePath(config.projectDir, route);
        if ((await fs.pathExists(route)) && !(await fs.lstat(route)).isFile()) {
          throw new Error(`Expected a regular file at ${workerAiRoute}`);
        }
      },
      catch: (cause) => String(cause),
    });
    if (safe.isErr()) return { missing, conflict: safe.error };

    // Retry an interrupted installation only for the unmodified scaffold route.
    // A user-defined handler may intentionally have no telemetry.
    if (!missing) {
      const key = "examples/ai/fullstack/tanstack-start/src/routes/api/ai/$.ts.hbs";
      const template = EMBEDDED_TEMPLATES.get(key);
      if (template) {
        const route = processTemplateString(template, config, key);
        missing = (await workerFileStatus(config.projectDir, workerAiRoute, route)) === "unchanged";
      }
    }
  }
  return { missing };
}

async function workerFileStatus(projectDir: string, file: string, content: string) {
  const target = path.join(projectDir, file);
  const existing = await Result.tryPromise({
    try: async () => {
      await assertSafeWritePath(projectDir, target);
      const entry = await fs.lstat(target);
      if (!entry.isFile()) return false;
      const current = await fs.readFile(target, "utf8");
      if (current === content) return true;
      // create formats imports after setup. Never rewrite a matching file on retry.
      const formatted = await formatCode(file, content);
      return formatted !== null && formatted === (await formatCode(file, current));
    },
    catch: (cause) => cause as NodeJS.ErrnoException,
  });
  if (existing.isErr()) return existing.error.code === "ENOENT" ? "missing" : "conflict";
  return existing.value ? "unchanged" : "conflict";
}

function getTanstackWorkerFiles(config: ProjectConfig) {
  const serviceName = `${config.projectName}-web`;
  const files = [];
  // Create the logger before the Worker that imports it.
  if (config.backend === "self" && config.examples.includes("ai")) {
    files.push({
      file: workerLogger,
      content: `import { createLoggerStorage } from "evlog/toolkit/storage";

export const { storage, useLogger } = createLoggerStorage("Worker request", "${serviceName}");
`,
    });
  }
  files.push({
    file: "apps/web/src/server.ts",
    content: getTanstackWorkersEvlogFile(config, serviceName),
  });
  return files;
}

function getTanstackWorkersEvlogFile(config: ProjectConfig, serviceName: string) {
  const identify = shouldIdentifyWebAuth(config);
  const axiom = usesAxiom(config);
  const ai = config.backend === "self" && config.examples.includes("ai");
  return `import handler from "@tanstack/react-start/server-entry";
import { initWorkersLogger, withEvlog } from "evlog/workers";
${ai ? 'import { storage } from "./lib/evlog";' : ""}
${axiom ? 'import { createAxiomDrain } from "evlog/axiom";' : ""}
${identify ? `${getAuthImportLine(config, "./services")}\nimport { createAuthMiddleware, type BetterAuthInstance } from "evlog/better-auth";\n` : ""}
initWorkersLogger({ env: { service: "${serviceName}" } });

export default withEvlog(async (request${identify || ai ? ", _env, _ctx, log" : ""}) => {
${
  identify
    ? `  const identifyUser = createAuthMiddleware(${getAuthExpression(config)} as BetterAuthInstance, {
    exclude: ["/api/auth/**"],
    maskEmail: true,
  });
  await identifyUser(log, request.headers, new URL(request.url).pathname);
`
    : ""
}  return ${ai ? "storage.run(log, () => handler.fetch(request))" : "handler.fetch(request)"};
}${axiom ? ", { drain: createAxiomDrain() }" : ""});
`;
}

async function setupTanstackStartEvlog(config: ProjectConfig, serviceName: string) {
  const webDir = path.join(config.projectDir, "apps/web");
  const fsDrain = shouldWireEvlogWebFsDrain(config);
  if (config.webDeploy === "cloudflare") {
    // Recheck every destination after the scaffold write. Publish the Worker
    // last, once its logger exists and the AI route update has succeeded.
    const { conflict } = await inspectEvlogWorker(config);
    if (conflict) throw new Error(conflict);
    const files = getTanstackWorkerFiles(config);
    for (const { file, content } of files) {
      const target = path.join(config.projectDir, file);
      const status = await workerFileStatus(config.projectDir, file, content);
      if (status === "conflict") throw new Error(`Refusing to replace ${file}`);
      if (status === "missing") await fs.outputFile(target, content, { flag: "wx" });
      if (file === workerLogger) {
        const route = path.join(config.projectDir, workerAiRoute);
        await assertSafeWritePath(config.projectDir, route);
        if (!(await fs.pathExists(route))) continue;
        const content = await fs.readFile(route, "utf8");
        const patched = addAiSdkEvlogTelemetry(
          addNamedImport(content, "@/lib/evlog", ["useLogger"]),
          "useLogger()",
        );
        if (patched !== content) await replaceProjectFile(route, patched);
      }
    }
    return;
  }
  const nitroConfigPath = path.join(webDir, "nitro.config.ts");
  if (!(await fs.pathExists(nitroConfigPath))) {
    await writeFileIfChanged(nitroConfigPath, getTanstackNitroConfigFile(serviceName));
  }
  await updateFileIfExists(
    path.join(webDir, "src/routes/__root.tsx"),
    addTanstackStartRootEvlogSetup,
  );

  if (fsDrain || usesAxiom(config)) {
    const drainPath = path.join(webDir, "server/plugins/evlog-drain.ts");
    if (!(await fs.pathExists(drainPath))) {
      await writeFileIfChanged(
        drainPath,
        getNitroEvlogDrainFile(usesAxiom(config), config.frontend.includes("tanstack-start")),
      );
    }
  }

  if (shouldIdentifyWebAuth(config)) {
    const authMiddlewarePath = path.join(webDir, "server/middleware/evlog-auth.ts");
    if (!(await fs.pathExists(authMiddlewarePath))) {
      await writeFileIfChanged(authMiddlewarePath, getTanstackStartEvlogAuthMiddlewareFile(config));
    }
  }

  if (config.examples.includes("ai")) {
    await updateFileIfExists(
      path.join(webDir, "src/routes/api/ai/$.ts"),
      addTanstackStartAiEvlogSetup,
    );
  }
}

async function setupAstroEvlog(config: ProjectConfig, serviceName: string) {
  const webDir = path.join(config.projectDir, "apps/web");
  const fsDrain = shouldWireEvlogWebFsDrain(config);
  const axiom = usesAxiom(config);
  const middlewarePath = path.join(webDir, "src/middleware.ts");
  if (!(await fs.pathExists(middlewarePath))) {
    await writeFileIfChanged(
      middlewarePath,
      getAstroMiddlewareFile(serviceName, fsDrain, axiom, config.webDeploy === "cloudflare"),
    );
  } else {
    await updateFileIfExists(middlewarePath, (content) =>
      addAstroMiddlewareEvlogSetup(
        content,
        serviceName,
        fsDrain,
        axiom,
        config.webDeploy === "cloudflare",
      ),
    );
  }

  const envPath = path.join(webDir, "src/locals.d.ts");
  if (!(await fs.pathExists(envPath))) {
    await writeFileIfChanged(envPath, getAstroEnvFile());
  } else {
    await updateFileIfExists(envPath, addAstroLocalsType);
  }

  if (config.webDeploy === "cloudflare") {
    await updateFileIfExists(envPath, (content) => {
      if (content.includes("cfContext:")) return content;
      return `/// <reference types="@cloudflare/workers-types" />\n${content.replace("interface Locals {", "interface Locals {\n      cfContext: ExecutionContext;")}`;
    });
  }

  if (shouldIdentifyWebAuth(config)) {
    await updateFileIfExists(middlewarePath, (content) =>
      addAstroBetterAuthEvlogSetup(content, config),
    );
  }
}

async function setupEvlogWeb(config: ProjectConfig) {
  const frontend = getEvlogWebFrontend(config.frontend);
  if (!frontend) return;

  const serviceName = `${config.projectName}-web`;

  if (frontend === "next") {
    await setupNextEvlog(config, serviceName);
  } else if (frontend === "nuxt") {
    await setupNuxtEvlog(config, serviceName);
  } else if (frontend === "svelte") {
    await setupSvelteEvlog(config, serviceName);
  } else if (frontend === "tanstack-start") {
    await setupTanstackStartEvlog(config, serviceName);
  } else if (frontend === "astro") {
    await setupAstroEvlog(config, serviceName);
  }
}

export async function setupEvlog(config: ProjectConfig): Promise<Result<void, AddonSetupError>> {
  return Result.tryPromise({
    try: async () => {
      if (isEvlogBackend(config.backend)) {
        const serverIndexPath = path.join(config.projectDir, "apps/server/src/index.ts");
        if (await fs.pathExists(serverIndexPath)) {
          const content = await fs.readFile(serverIndexPath, "utf-8");
          let nextContent = addEvlogServerSetup(
            content,
            config.backend,
            `${config.projectName}-server`,
            shouldWireEvlogServerFsDrain(config),
            usesAxiom(config),
          );

          if (config.auth === "better-auth") {
            nextContent = addEvlogBetterAuthServerSetup(
              nextContent,
              config.backend,
              getAuthExpression(config),
            );
          }

          if (config.examples.includes("ai")) {
            nextContent = addBackendAiEvlogSetup(nextContent, config.backend);
          }

          if (nextContent !== content) {
            await fs.writeFile(serverIndexPath, nextContent);
          }
        }
      }

      await setupEvlogWeb(config);
    },
    catch: (error) =>
      new AddonSetupError({
        addon: "evlog",
        message: `Failed to set up evlog: ${error instanceof Error ? error.message : String(error)}`,
        cause: error,
      }),
  });
}
