import { createFileRoute, Outlet } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";

import Layout from "@/app/docs/layout";
import { source } from "@/lib/source";
import { fetchSponsors } from "@/lib/sponsors";

const getPageTree = createServerFn({ strict: { output: false } }).handler(() => source.pageTree);

const getSpecialSponsors = createServerFn().handler(
  async () => (await fetchSponsors()).specialSponsors,
);

export const Route = createFileRoute("/docs")({
  loader: async () => {
    const [tree, specialSponsors] = await Promise.all([getPageTree(), getSpecialSponsors()]);
    return { tree, specialSponsors };
  },
  component: () => (
    <Layout {...Route.useLoaderData()}>
      <Outlet />
    </Layout>
  ),
});
