import { createFileRoute, Outlet } from "@tanstack/react-router";

import Layout from "@/app/(home)/layout";

export const Route = createFileRoute("/_home")({
  component: () => (
    <Layout>
      <Outlet />
    </Layout>
  ),
});
