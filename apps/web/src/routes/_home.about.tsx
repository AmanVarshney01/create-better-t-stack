import { createFileRoute } from "@tanstack/react-router";

import Page, { metadata } from "@/app/(home)/about/page";
import { metadataHead } from "@/lib/metadata";

export const Route = createFileRoute("/_home/about")({
  head: () => metadataHead(metadata),
  component: Page,
});
