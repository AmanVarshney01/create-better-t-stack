"use client";
import { parseAsString, parseAsStringEnum, useQueryStates } from "nuqs";
import { useCallback, useMemo } from "react";

import { type StackState } from "@/lib/constant";

import { sanitizeStackState, type RawStackLists } from "./sanitize-stack-addons";
import { stackParsers as sharedParsers } from "./stack-parsers";
import { stackUrlKeys } from "./stack-url-keys";
export const stackParsers = {
  ...sharedParsers,
  viewMode: parseAsStringEnum<"command" | "preview">(["command", "preview"]).withDefault("command"),
  selectedFile: parseAsString.withDefault(""),
};

export const stackQueryStatesOptions = {
  history: "replace" as const,
  // The stack builder state is fully client-driven on /new, so URL updates
  // should stay shallow instead of forcing a server navigation.
  shallow: true,
  urlKeys: stackUrlKeys,
  clearOnDefault: true,
};

function getStackFromQueryState(queryState: RawStackLists): StackState {
  return sanitizeStackState({
    projectName: queryState.projectName,
    webFrontend: queryState.webFrontend,
    nativeFrontend: queryState.nativeFrontend,
    runtime: queryState.runtime,
    backend: queryState.backend,
    api: queryState.api,
    database: queryState.database,
    orm: queryState.orm,
    dbSetup: queryState.dbSetup,
    auth: queryState.auth,
    payments: queryState.payments,
    packageManager: queryState.packageManager,
    addons: queryState.addons,
    examples: queryState.examples,
    git: queryState.git,
    install: queryState.install,
    webDeploy: queryState.webDeploy,
    serverDeploy: queryState.serverDeploy,
    yolo: queryState.yolo,
  });
}

export function useStackState() {
  const [queryState, setQueryState] = useQueryStates(stackParsers, stackQueryStatesOptions);

  const stack = useMemo(() => getStackFromQueryState(queryState), [queryState]);

  const viewMode = queryState.viewMode;
  const selectedFile = queryState.selectedFile;

  const updateStack = useCallback(
    async (updates: Partial<StackState> | ((prev: StackState) => Partial<StackState>)) => {
      await setQueryState((currentQueryState) => {
        const currentStack = getStackFromQueryState(currentQueryState);
        const newStack = updates instanceof Function ? updates(currentStack) : updates;
        const finalStack = sanitizeStackState({ ...currentStack, ...newStack });

        return finalStack;
      });
    },
    [setQueryState],
  );

  const setViewMode = useCallback(
    async (mode: "command" | "preview") => {
      await setQueryState({ viewMode: mode });
    },
    [setQueryState],
  );

  const setSelectedFile = useCallback(
    async (filePath: string | null) => {
      await setQueryState({ selectedFile: filePath || "" });
    },
    [setQueryState],
  );

  return [stack, updateStack, viewMode, setViewMode, selectedFile, setSelectedFile] as const;
}
