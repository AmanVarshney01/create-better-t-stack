import { createFileRoute, Outlet } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";

import Layout from "@/app/docs/layout";
import { source } from "@/lib/source";

const getPageTree = createServerFn({ strict: { output: false } }).handler(() => source.pageTree);

export const Route = createFileRoute("/docs")({
  loader: () => getPageTree(),
  component: () => (
    <Layout tree={Route.useLoaderData()}>
      <Outlet />
    </Layout>
  ),
});
