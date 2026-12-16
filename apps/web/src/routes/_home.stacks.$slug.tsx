import { findStarter } from "@better-t-stack/types";
import { createFileRoute, notFound } from "@tanstack/react-router";

import { StarterPage } from "@/app/(home)/stacks/page";
import { discoveryHead } from "@/lib/discovery";
import { SITE_URL } from "@/lib/site";
import { generateStackOgImageUrl } from "@/lib/stack-utils";
import { shouldIndexStarter, toStackState } from "@/lib/starter-stack";

export const Route = createFileRoute("/_home/stacks/$slug")({
  loader: ({ params }) => {
    const starter = findStarter(params.slug);
    if (!starter) throw notFound();
    return starter;
  },
  head: ({ loaderData: starter }) => {
    if (!starter) return {};
    const head = discoveryHead(
      `/stacks/${starter.slug}`,
      `${starter.title} starter`,
      starter.description,
      generateStackOgImageUrl(toStackState(starter.config), SITE_URL),
    );
    if (!shouldIndexStarter(starter)) head.meta.push({ name: "robots", content: "noindex" });
    return head;
  },
  component: function StarterRoute() {
    const starter = Route.useLoaderData();
    return <StarterPage key={starter.slug} starter={starter} />;
  },
});
