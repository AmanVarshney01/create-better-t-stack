import { createFileRoute } from "@tanstack/react-router";

import Page, { loadPage, metadata } from "@/app/(home)/sponsors/page";
import { metadataHead } from "@/lib/metadata";

export const Route = createFileRoute("/_home/sponsors")({
  head: () => metadataHead(metadata),
  loader: () => loadPage(),
  component: () => <Page {...Route.useLoaderData()} />,
});
