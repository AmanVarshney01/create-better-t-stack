import { createFileRoute } from "@tanstack/react-router";

import { Catalog, description } from "@/app/(home)/stacks/page";
import { discoveryHead } from "@/lib/discovery";

export const Route = createFileRoute("/_home/stacks/")({
  head: () => discoveryHead("/stacks", "TypeScript starter templates", description),
  component: Catalog,
});
