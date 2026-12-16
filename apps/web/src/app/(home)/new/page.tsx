import { createServerFn } from "@tanstack/react-start";
import { Suspense } from "react";

import type { Metadata } from "@/lib/metadata";
import { SITE_URL } from "@/lib/site";
import { fetchSponsors } from "@/lib/sponsors";

import { StackBuilder } from "./_components/stack-builder";

export const metadata: Metadata = {
  title: "Stack Builder - Better-T-Stack",
  description: "Interactive Ui to roll your own stack",
  alternates: {
    canonical: "/new",
  },
  openGraph: {
    title: "Stack Builder - Better-T-Stack",
    description: "Interactive Ui to roll your own stack",
    url: `${SITE_URL}/new`,
    images: [
      {
        url: `${SITE_URL}/og/site/new.png`,
        width: 1200,
        height: 630,
        alt: "Better-T-Stack Stack Builder",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Stack Builder - Better-T-Stack",
    description: "Interactive Ui to roll your own stack",
    images: [`${SITE_URL}/og/site/new.png`],
  },
};

export const loadPage = createServerFn().handler(async () => {
  const sponsorsData = await fetchSponsors();

  return { sponsorsData };
});

export default function FullScreenStackBuilder({
  sponsorsData,
}: Awaited<ReturnType<typeof loadPage>>) {
  return (
    <Suspense>
      <div className="grid h-[calc(100dvh-3.5rem)] w-full flex-1 grid-cols-1 overflow-hidden">
        <StackBuilder specialSponsors={sponsorsData.specialSponsors} />
      </div>
    </Suspense>
  );
}
