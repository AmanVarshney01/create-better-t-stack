import { createFileRoute } from "@tanstack/react-router";

import Page, { metadata } from "@/app/(home)/privacy/page";
import { metadataHead } from "@/lib/metadata";

export const Route = createFileRoute("/_home/privacy")({
  head: () => metadataHead(metadata),
  component: Page,
});
