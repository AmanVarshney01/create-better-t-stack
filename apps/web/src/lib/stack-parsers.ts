import { createSerializer, parseAsStringEnum, parseAsArrayOf, parseAsString } from "nuqs/server";

import { DEFAULT_STACK, type StackState, getStackOptionIds } from "./constant";
import { stackUrlKeys } from "./stack-url-keys";

export const stackParsers = {
  projectName: parseAsString.withDefault(DEFAULT_STACK.projectName || "my-better-t-app"),
  webFrontend: parseAsArrayOf(parseAsString).withDefault(DEFAULT_STACK.webFrontend),
  nativeFrontend: parseAsArrayOf(parseAsString).withDefault(DEFAULT_STACK.nativeFrontend),
  runtime: parseAsStringEnum<StackState["runtime"]>(getStackOptionIds("runtime")).withDefault(
    DEFAULT_STACK.runtime,
  ),
  backend: parseAsStringEnum<StackState["backend"]>(getStackOptionIds("backend")).withDefault(
    DEFAULT_STACK.backend,
  ),
  api: parseAsStringEnum<StackState["api"]>(getStackOptionIds("api")).withDefault(
    DEFAULT_STACK.api,
  ),
  database: parseAsStringEnum<StackState["database"]>(getStackOptionIds("database")).withDefault(
    DEFAULT_STACK.database,
  ),
  orm: parseAsStringEnum<StackState["orm"]>(getStackOptionIds("orm")).withDefault(
    DEFAULT_STACK.orm,
  ),
  dbSetup: parseAsStringEnum<StackState["dbSetup"]>(getStackOptionIds("dbSetup")).withDefault(
    DEFAULT_STACK.dbSetup,
  ),
  auth: parseAsStringEnum<StackState["auth"]>(getStackOptionIds("auth")).withDefault(
    DEFAULT_STACK.auth,
  ),
  payments: parseAsStringEnum<StackState["payments"]>(getStackOptionIds("payments")).withDefault(
    DEFAULT_STACK.payments,
  ),
  packageManager: parseAsStringEnum<StackState["packageManager"]>(
    getStackOptionIds("packageManager"),
  ).withDefault(DEFAULT_STACK.packageManager),
  addons: parseAsArrayOf(parseAsString).withDefault(DEFAULT_STACK.addons),
  examples: parseAsArrayOf(parseAsString).withDefault(DEFAULT_STACK.examples),
  git: parseAsStringEnum<StackState["git"]>(["true", "false"]).withDefault(DEFAULT_STACK.git),
  install: parseAsStringEnum<StackState["install"]>(["true", "false"]).withDefault(
    DEFAULT_STACK.install,
  ),
  webDeploy: parseAsStringEnum<StackState["webDeploy"]>(getStackOptionIds("webDeploy")).withDefault(
    DEFAULT_STACK.webDeploy,
  ),
  serverDeploy: parseAsStringEnum<StackState["serverDeploy"]>(
    getStackOptionIds("serverDeploy"),
  ).withDefault(DEFAULT_STACK.serverDeploy),
  yolo: parseAsStringEnum<StackState["yolo"]>(["true", "false"]).withDefault(DEFAULT_STACK.yolo),
};

export const serializeStackParams = createSerializer(stackParsers, {
  urlKeys: stackUrlKeys,
  clearOnDefault: true,
});
