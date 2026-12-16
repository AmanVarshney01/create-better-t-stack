import {
  findStarter,
  TEMPLATE_VALUES,
  type CreateInput,
  type Template,
  type Starter,
} from "../types";

type Builtin = Exclude<Template, Starter["slug"]>;

export const TEMPLATE_PRESETS = {
  mern: {
    database: "mongodb",
    orm: "mongoose",
    backend: "express",
    runtime: "node",
    frontend: ["react-router"],
    api: "orpc",
    auth: "better-auth",
    payments: "none",
    addons: ["turborepo"],
    examples: ["todo"],
    dbSetup: "mongodb-atlas",
    webDeploy: "none",
    serverDeploy: "none",
  },
  pern: {
    database: "postgres",
    orm: "drizzle",
    backend: "express",
    runtime: "node",
    frontend: ["tanstack-router"],
    api: "trpc",
    auth: "better-auth",
    payments: "none",
    addons: ["turborepo"],
    examples: ["todo"],
    dbSetup: "none",
    webDeploy: "none",
    serverDeploy: "none",
  },
  t3: {
    database: "postgres",
    orm: "prisma",
    backend: "self",
    runtime: "none",
    frontend: ["next"],
    api: "trpc",
    auth: "better-auth",
    payments: "none",
    addons: ["biome", "turborepo"],
    examples: ["none"],
    dbSetup: "none",
    webDeploy: "none",
    serverDeploy: "none",
  },
  uniwind: {
    database: "none",
    orm: "none",
    backend: "none",
    runtime: "none",
    frontend: ["native-uniwind"],
    api: "none",
    auth: "none",
    payments: "none",
    addons: ["none"],
    examples: ["none"],
    dbSetup: "none",
    webDeploy: "none",
    serverDeploy: "none",
  },
  none: null,
} satisfies Record<Builtin, CreateInput | null>;

export function getTemplateConfig(template: Template): CreateInput | null {
  if (template === "none" || !template) {
    return null;
  }

  const recipe = findStarter(template);
  if (recipe) {
    const { projectName: _, ...stack } = recipe.config;
    return stack;
  }
  const config = TEMPLATE_PRESETS[template as Builtin];
  if (!config) {
    throw new Error(`Unknown template: ${template}`);
  }

  return config;
}

export function getTemplateDescription(template: Template) {
  const descriptions = {
    mern: "MongoDB + Express + React + Node.js - Classic MERN stack",
    pern: "PostgreSQL + Express + React + Node.js - Popular PERN stack",
    t3: "T3 Stack - Next.js + tRPC + Prisma + PostgreSQL + Better Auth",
    uniwind: "Expo + Uniwind native app with no backend services",
    none: "No template - Full customization",
  } satisfies Record<Builtin, string>;

  return findStarter(template)?.description ?? descriptions[template as Builtin] ?? "";
}

export function listAvailableTemplates() {
  return TEMPLATE_VALUES.filter((t) => t !== "none");
}
