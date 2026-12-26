import { createFileRoute } from "@tanstack/react-router";

import Page from "@/app/docs/[[...slug]]/page";
import { docsMetadata, loadDocsPage } from "@/lib/docs-page";
import { metadataHead } from "@/lib/metadata";

export const Route = createFileRoute("/docs/$")({
  loader: ({ params }) => loadDocsPage({ data: params._splat ?? "" }),
  head: ({ loaderData }) => (loaderData ? metadataHead(docsMetadata(loaderData)) : {}),
  component: () => <Page page={Route.useLoaderData()} />,
});
