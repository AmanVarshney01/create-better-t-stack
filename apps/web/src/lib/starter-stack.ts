import { FULLSTACK_FRONTENDS, isFeaturedStarter, type Starter } from "@better-t-stack/types";

import { TECH_OPTIONS, type StackState } from "./constant";
import { formatProjectName } from "./stack-utils";

const webFrontendIds = new Set<string>(TECH_OPTIONS.webFrontend.map((option) => option.id));
const nativeFrontendIds = new Set<string>(TECH_OPTIONS.nativeFrontend.map((option) => option.id));

// Keep variants that differ only in Expo styling out of the search index.
export function shouldIndexStarter(starter: Starter) {
  if (isFeaturedStarter(starter)) return true;
  const [frontend] = starter.config.frontend;
  return (
    !frontend.startsWith("native-") ||
    (frontend === "native-bare" && starter.config.backend !== "convex")
  );
}

export function toStackState(input: Starter["config"]): StackState {
  const webFrontend = input.frontend.filter((id) => webFrontendIds.has(id));
  const nativeFrontend = input.frontend.filter((id) => nativeFrontendIds.has(id));
  let backend = input.backend as StackState["backend"];
  if (input.backend === "self") {
    const fullstack = FULLSTACK_FRONTENDS.find((id) => webFrontend.includes(id));
    if (!fullstack) {
      throw new Error(
        `backend "self" requires a fullstack web frontend (${FULLSTACK_FRONTENDS.join(", ")}).`,
      );
    }
    backend = `self-${fullstack}`;
  }

  return {
    projectName: formatProjectName(input.projectName),
    webFrontend: (webFrontend.length ? webFrontend : ["none"]) as StackState["webFrontend"],
    nativeFrontend: (nativeFrontend.length
      ? nativeFrontend
      : ["none"]) as StackState["nativeFrontend"],
    backend,
    runtime: input.runtime,
    database: input.database,
    orm: input.orm,
    api: input.api,
    auth: input.auth,
    payments: input.payments,
    addons: input.addons.length ? input.addons : ["none"],
    examples: input.examples.length ? input.examples : ["none"],
    dbSetup: input.dbSetup,
    webDeploy: input.webDeploy,
    serverDeploy: input.serverDeploy,
    packageManager: input.packageManager,
    git: input.git ? "true" : "false",
    install: input.install ? "true" : "false",
    yolo: "false",
  } as StackState;
}
