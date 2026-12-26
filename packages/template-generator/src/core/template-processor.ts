import { type ProjectConfig, usesAlchemyManagedDatabase } from "@better-t-stack/types";
import Handlebars from "handlebars";
import isBinaryPath from "is-binary-path";

import { getPrismaWebsiteFramework } from "../generators/alchemy/plan";
import { usesAiDevTools } from "../processors/examples-deps";
import { PRECOMPILED_TEMPLATES, PRECOMPILED_PARTIALS } from "../templates-precompiled.generated";
import { templatePartials } from "./template-partials";

Handlebars.registerHelper("usesAiDevTools", usesAiDevTools);
Handlebars.registerHelper("eq", (a, b) => a === b);
Handlebars.registerHelper("ne", (a, b) => a !== b);
Handlebars.registerHelper("and", (...args) => args.slice(0, -1).every(Boolean));
Handlebars.registerHelper("or", (...args) => args.slice(0, -1).some(Boolean));
Handlebars.registerHelper("not", (a) => !a);
Handlebars.registerHelper("includes", (arr, val) => Array.isArray(arr) && arr.includes(val));
// Mirrors the sanitizers expo prebuild applies when it suggests identifiers.
const reservedAndroidSegments = new Set([
  "abstract",
  "assert",
  "boolean",
  "break",
  "byte",
  "case",
  "catch",
  "char",
  "class",
  "const",
  "continue",
  "default",
  "do",
  "double",
  "else",
  "enum",
  "extends",
  "final",
  "finally",
  "float",
  "for",
  "goto",
  "if",
  "implements",
  "import",
  "instanceof",
  "int",
  "interface",
  "long",
  "native",
  "new",
  "package",
  "private",
  "protected",
  "public",
  "return",
  "short",
  "static",
  "strictfp",
  "super",
  "switch",
  "synchronized",
  "this",
  "throw",
  "throws",
  "transient",
  "try",
  "void",
  "volatile",
  "while",
  "true",
  "false",
  "null",
]);

function sanitizeAndroidPackage(value: string) {
  const output = value
    .replace(/[^a-zA-Z0-9_.]/g, "")
    .replace(/\.+/g, ".")
    .replace(/^\.|\.$/g, "");
  return (output || "app")
    .split(".")
    .map((segment) => {
      const valid = /^[a-zA-Z]/.test(segment) ? segment : `x${segment}`;
      return reservedAndroidSegments.has(valid) ? `x${valid}` : valid;
    })
    .join(".");
}

function sanitizeIosBundleIdentifier(value: string) {
  return value.replace(/(^[^a-zA-Z.-]|[^a-zA-Z0-9-.])/g, "-");
}

Handlebars.registerHelper("usesPrismaWebsite", (config: ProjectConfig) =>
  Boolean(getPrismaWebsiteFramework(config)),
);
Handlebars.registerHelper("appId", (projectName: string, platform: "ios" | "android") => {
  const id = `com.anonymous.${projectName}`;
  return platform === "android" ? sanitizeAndroidPackage(id) : sanitizeIosBundleIdentifier(id);
});
Handlebars.registerHelper(
  "usesAlchemyDatabase",
  (backend, dbSetup, webDeploy, serverDeploy, dbSetupOptions) =>
    usesAlchemyManagedDatabase({ backend, dbSetup, webDeploy, serverDeploy, dbSetupOptions }),
);
// Vercel Services pass the original request path to the server service, so a
// server deployed alongside its web app serves the public /api paths directly
Handlebars.registerHelper("apiPrefix", (webDeploy, serverDeploy) =>
  webDeploy === "vercel" && serverDeploy === "vercel" ? "/api" : "",
);
Handlebars.registerHelper(
  "usesRequestScopedCloudflareEnv",
  (backend, webDeploy, frontend) =>
    backend === "self" &&
    webDeploy === "cloudflare" &&
    Array.isArray(frontend) &&
    (frontend.includes("nuxt") || frontend.includes("svelte")),
);

for (const [name, spec] of Object.entries(PRECOMPILED_PARTIALS)) {
  Handlebars.registerPartial(name, Handlebars.template(spec));
}

export function processTemplateString(
  content: string,
  context: ProjectConfig,
  templatePath?: string,
): string {
  if (!content.includes("{{")) return content;
  const prepared = templatePath ? PRECOMPILED_TEMPLATES.get(templatePath) : undefined;
  if (prepared?.[0] === content) return Handlebars.template(prepared[1])(context);
  return Handlebars.compile(content)(context, { partials: templatePartials });
}

export function isBinaryFile(filePath: string): boolean {
  return isBinaryPath(filePath);
}

export function transformFilename(filename: string): string {
  let result = filename.endsWith(".hbs") ? filename.slice(0, -4) : filename;

  const basename = result.split("/").pop() || result;
  if (basename === "_gitignore") result = result.replace(/_gitignore$/, ".gitignore");
  else if (basename === "_npmrc") result = result.replace(/_npmrc$/, ".npmrc");
  else if (basename === "_dockerignore") result = result.replace(/_dockerignore$/, ".dockerignore");
  else if (basename === "_vercelignore") result = result.replace(/_vercelignore$/, ".vercelignore");

  return result;
}

export function processFileContent(
  filePath: string,
  content: string,
  context: ProjectConfig,
): string {
  if (isBinaryFile(filePath)) return "[Binary file]";

  const originalPath = filePath.endsWith(".hbs") ? filePath : filePath + ".hbs";
  if (filePath !== originalPath || filePath.includes(".hbs")) {
    try {
      return processTemplateString(content, context);
    } catch (error) {
      console.warn(`Template processing failed for ${filePath}:`, error);
      return content;
    }
  }

  return content;
}

export { Handlebars };
