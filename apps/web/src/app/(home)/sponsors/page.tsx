import { api } from "@better-t-stack/backend/convex/_generated/api";
import { createServerFn } from "@tanstack/react-start";

import { fetchQuery } from "@/lib/convex";
import type { Metadata } from "@/lib/metadata";
import { SITE_URL } from "@/lib/site";
import { fetchSponsors } from "@/lib/sponsors";

import { SponsorsPage } from "./_components/sponsors-page";

export const metadata: Metadata = {
  title: "Sponsors - Better-T-Stack",
  description: "The companies and developers funding Better-T-Stack development",
  alternates: {
    canonical: "/sponsors",
  },
  openGraph: {
    title: "Sponsors - Better-T-Stack",
    description: "The companies and developers funding Better-T-Stack development",
    url: `${SITE_URL}/sponsors`,
    images: [
      {
        url: `${SITE_URL}/og/site/sponsors.png`,
        width: 1200,
        height: 630,
        alt: "Better-T-Stack Sponsors",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Sponsors - Better-T-Stack",
    description: "The companies and developers funding Better-T-Stack development",
    images: [`${SITE_URL}/og/site/sponsors.png`],
  },
};

export const loadPage = createServerFn().handler(async () => {
  const [sponsorsData, stats] = await Promise.all([
    fetchSponsors(),
    fetchQuery(api.analytics.getStats, {}),
  ]);
  return { sponsorsData, stats };
});

export default function Sponsors({ sponsorsData, stats }: Awaited<ReturnType<typeof loadPage>>) {
  return <SponsorsPage sponsorsData={sponsorsData} totalProjects={stats?.totalProjects ?? 0} />;
}
