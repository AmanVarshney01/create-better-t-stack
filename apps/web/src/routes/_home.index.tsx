import { createFileRoute } from "@tanstack/react-router";

import Page, { loadPage, metadata } from "@/app/(home)/page";
import { metadataHead } from "@/lib/metadata";

export const Route = createFileRoute("/_home/")({
  head: () => {
    const head = metadataHead(metadata);
    // X's video CDN rejects playback requests with a cross-origin referrer.
    head.meta.push({ name: "referrer", content: "same-origin" });
    return head;
  },
  loader: () => loadPage(),
  component: () => <Page {...Route.useLoaderData()} />,
});
