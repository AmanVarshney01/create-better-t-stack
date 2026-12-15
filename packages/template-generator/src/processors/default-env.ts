import type { ProjectConfig } from "@better-t-stack/types";

import type { VirtualFileSystem } from "../core/virtual-fs";

export function writeDefaultPublicEnv(
  vfs: VirtualFileSystem,
  app: string,
  keys: Set<string>,
  config: ProjectConfig,
): void {
  if (app === "apps/server") return;

  const native = app === "apps/native";
  const next = !native && config.frontend.includes("next");
  const svelte = !native && config.frontend.includes("svelte");
  const nuxt = !native && config.frontend.includes("nuxt");
  const astro = !native && config.frontend.includes("astro");
  const prefix = native
    ? "EXPO_PUBLIC_"
    : next
      ? "NEXT_PUBLIC_"
      : svelte || astro
        ? "PUBLIC_"
        : nuxt
          ? "NUXT_PUBLIC_"
          : "VITE_";
  const publicKeys = [...keys].filter((key) => key.startsWith(prefix));
  const lines: string[] = [];
  if (svelte && publicKeys.length) {
    lines.push(`import { ${publicKeys.join(", ")} } from "$app/env/public";`, "");
  }
  if (nuxt && publicKeys.length) lines.push('import { useRuntimeConfig } from "#imports";', "");
  lines.push("export const ENV = {");
  for (const key of publicKeys) {
    if (svelte) lines.push(`  ${key},`);
    else if (nuxt) {
      const name = key
        .slice(prefix.length)
        .toLowerCase()
        .replace(/_([a-z])/g, (_, c) => c.toUpperCase());
      lines.push(`  get ${key}() { return useRuntimeConfig().public.${name}; },`);
    } else if (native || next) lines.push(`  ${key}: process.env.${key}!,`);
    else lines.push(`  ${key}: import.meta.env.${key} as string,`);
  }
  lines.push("};", "");
  const extension =
    !native && config.webDeploy === "cloudflare" ? ".public" : svelte ? ".generated" : "";
  vfs.writeFile(`${app}/src/env${extension}.ts`, lines.join("\n"));
}

export function writeDefaultServerEnv(
  vfs: VirtualFileSystem,
  app: string,
  keys: Set<string>,
  config: ProjectConfig,
): void {
  const vercel = (config.backend === "self" ? config.webDeploy : config.serverDeploy) === "vercel";
  const hasVercelOrigin = vercel && (keys.has("BETTER_AUTH_URL") || keys.has("CORS_ORIGIN"));
  const lines = [
    'import { config } from "dotenv";',
    "",
    'config({ path: [".env.local", ".env"], quiet: true });',
    "",
  ];
  if (hasVercelOrigin) {
    lines.push(
      'function vercelOrigin(path = "") {',
      '  const url = process.env.VERCEL_ENV === "production"',
      "    ? process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL",
      "    : process.env.VERCEL_URL || process.env.VERCEL_PROJECT_PRODUCTION_URL;",
      "  if (!url) return;",
      "  const origin = new URL(/^https?:\\/\\//i.test(url) ? url : `https://${url}`).origin;",
      "  return origin + path;",
      "}",
      "",
    );
  }
  if ([...keys].some((key) => !key.startsWith("AXIOM_"))) {
    lines.push(
      "function required(key: string, fallback?: () => string | undefined) {",
      "  const value = process.env[key] || fallback?.();",
      "  if (!value) throw new Error(`Missing environment variable: ${key}`);",
      "  return value;",
      "}",
      "",
    );
  }
  lines.push("export const ENV = {");
  for (const key of keys) {
    let value = `required("${key}")`;
    if (key.startsWith("AXIOM_")) value = `process.env.${key}`;
    else if (hasVercelOrigin && key === "CORS_ORIGIN")
      value = 'required("CORS_ORIGIN", vercelOrigin)';
    else if (hasVercelOrigin && key === "BETTER_AUTH_URL") {
      const combined = config.backend !== "self" && config.webDeploy === "vercel";
      value = combined
        ? 'required("BETTER_AUTH_URL", () => vercelOrigin("/api/auth"))'
        : 'required("BETTER_AUTH_URL", vercelOrigin)';
    }
    lines.push(`  get ${key}() { return ${value}; },`);
  }
  lines.push("};", "");
  vfs.writeFile(`${app}/src/env.runtime.ts`, lines.join("\n"));
}
