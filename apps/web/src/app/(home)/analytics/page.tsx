import { api } from "@better-t-stack/backend/convex/_generated/api";
import { createServerFn } from "@tanstack/react-start";

import { fetchQuery } from "@/lib/convex";
import type { Metadata } from "@/lib/metadata";
import { SITE_URL } from "@/lib/site";

import { AnalyticsClient } from "./analytics-client";

export const metadata: Metadata = {
  title: "Analytics - Better-T-Stack",
  description: "Convex-backed project creation analytics for Better-T-Stack.",
  alternates: {
    canonical: "/analytics",
  },
  openGraph: {
    title: "Analytics - Better-T-Stack",
    description: "Convex-backed project creation analytics for Better-T-Stack.",
    url: `${SITE_URL}/analytics`,
    images: [
      {
        url: `${SITE_URL}/og/site/analytics.png`,
        width: 1200,
        height: 630,
        alt: "Better-T-Stack Convex Analytics",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Analytics - Better-T-Stack",
    description: "Convex-backed project creation analytics for Better-T-Stack.",
    images: [`${SITE_URL}/og/site/analytics.png`],
  },
};

export const loadPage = createServerFn().handler(async () => {
  const [initialStats, initialDailyStats, initialMonthlyStats] = await Promise.all([
    fetchQuery(api.analytics.getStats, {}),
    fetchQuery(api.analytics.getDailyStats, { days: 30 }),
    fetchQuery(api.analytics.getMonthlyStats, {}),
  ]);

  return { initialStats, initialDailyStats, initialMonthlyStats };
});

export default function Analytics({
  initialStats,
  initialDailyStats,
  initialMonthlyStats,
}: Awaited<ReturnType<typeof loadPage>>) {
  return (
    <AnalyticsClient
      initialStats={initialStats}
      initialDailyStats={initialDailyStats}
      initialMonthlyStats={initialMonthlyStats}
    />
  );
}
