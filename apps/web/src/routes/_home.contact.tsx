import { createFileRoute } from "@tanstack/react-router";

import Page, { metadata } from "@/app/(home)/contact/page";
import { metadataHead } from "@/lib/metadata";

export const Route = createFileRoute("/_home/contact")({
  head: () => metadataHead(metadata),
  component: Page,
});
