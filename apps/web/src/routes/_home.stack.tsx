import { createFileRoute } from "@tanstack/react-router";

import Page, { stackMetadata } from "@/app/(home)/stack/page";
import { metadataHead } from "@/lib/metadata";
import { loadStackParams } from "@/lib/stack-url-state";

export const Route = createFileRoute("/_home/stack")({
  validateSearch: (search) => search,
  loaderDeps: ({ search }) => search,
  loader: ({ location }) =>
    loadStackParams(Promise.resolve(new URLSearchParams(location.searchStr))),
  head: ({ loaderData }) => (loaderData ? metadataHead(stackMetadata(loaderData)) : {}),
  component: () => <Page stackState={Route.useLoaderData()} />,
});
