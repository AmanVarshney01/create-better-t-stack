import { createLoader } from "nuqs/server";

import { sanitizeStackState } from "./sanitize-stack-addons";
import { resolveStackCompatibility } from "./stack-compatibility";
import { stackParsers } from "./stack-parsers";
import { stackUrlKeys } from "./stack-url-keys";
import { formatProjectName } from "./stack-utils";

const rawLoadStackParams = createLoader(stackParsers, { urlKeys: stackUrlKeys });

export async function loadStackParams(searchParams: Parameters<typeof rawLoadStackParams>[0]) {
  const raw = await rawLoadStackParams(searchParams);
  const { stack } = resolveStackCompatibility(sanitizeStackState(raw));
  return { ...stack, projectName: formatProjectName(stack.projectName) };
}

export type LoadedStackState = Awaited<ReturnType<typeof loadStackParams>>;
