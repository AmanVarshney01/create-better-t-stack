import type { DesktopWebFrontend, WebFrontend } from "./types";

export const webFrontends = [
  "tanstack-router",
  "react-router",
  "tanstack-start",
  "next",
  "nuxt",
  "svelte",
  "solid",
  "astro",
] as const satisfies readonly Exclude<WebFrontend, "none">[];

export const desktopWebFrontends = [
  "tanstack-router",
  "react-router",
  "tanstack-start",
  "next",
  "nuxt",
  "svelte",
  "astro",
] as const satisfies readonly DesktopWebFrontend[];

export function getWebConvexUrlKey(frontend: readonly string[]) {
  if (frontend.includes("next")) return "NEXT_PUBLIC_CONVEX_URL";
  if (frontend.includes("nuxt")) return "NUXT_PUBLIC_CONVEX_URL";
  if (frontend.includes("svelte")) return "PUBLIC_CONVEX_URL";
  return "VITE_CONVEX_URL";
}
