import { Suspense } from "react";

import type { Metadata } from "@/lib/metadata";
import { SITE_URL } from "@/lib/site";
import { type LoadedStackState, serializeStackParams } from "@/lib/stack-url-state";
import {
  generateStackOgImageUrl,
  generateStackSharingUrl,
  generateStackSummary,
} from "@/lib/stack-utils";

import { StackDisplay } from "./_components/stack-display";

export function stackMetadata(params: LoadedStackState): Metadata {
  const projectName = params.projectName || "my-better-t-app";
  const title = `${projectName} – Better-T-Stack`;
  const description = generateStackSummary(params);
  const ogImage = generateStackOgImageUrl(params, SITE_URL);
  return {
    title,
    description,
    alternates: {
      canonical: serializeStackParams("/stack", params),
    },
    openGraph: {
      title,
      description,
      url: generateStackSharingUrl(params),
      images: [
        {
          url: ogImage,
          width: 1200,
          height: 630,
          alt: `${projectName} tech stack`,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [ogImage],
    },
  };
}

export default function StackPage({ stackState }: { stackState: LoadedStackState }) {
  return (
    <Suspense>
      <StackDisplay stackState={stackState} />
    </Suspense>
  );
}
