import { createRootRoute, Outlet } from "@tanstack/react-router";

import Layout, { metadata } from "@/app/layout";
import NotFound from "@/app/not-found";
import { metadataHead } from "@/lib/metadata";

export const Route = createRootRoute({
  head: () => metadataHead(metadata),
  shellComponent: Layout,
  component: Outlet,
  notFoundComponent: NotFound,
});
