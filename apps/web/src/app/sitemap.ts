import { starters } from "@better-t-stack/types";

import { SITE_URL } from "@/lib/site";
import { source } from "@/lib/source";
import { shouldIndexStarter } from "@/lib/starter-stack";

const staticPages = [
  { path: "/", priority: 1 },
  { path: "/new", priority: 0.9 },
  { path: "/docs", priority: 0.9 },
  { path: "/stacks", priority: 0.9 },
  { path: "/agents", priority: 0.9 },
  ...starters
    .filter(shouldIndexStarter)
    .map(({ slug }) => ({ path: `/stacks/${slug}`, priority: 0.8 })),
  { path: "/stack", priority: 0.7 },
  { path: "/showcase", priority: 0.6 },
  { path: "/analytics", priority: 0.5 },
  { path: "/sponsors", priority: 0.5 },
  { path: "/about", priority: 0.5 },
  { path: "/contact", priority: 0.4 },
  { path: "/privacy", priority: 0.4 },
] as const;

export default function sitemap() {
  const docsPages = source
    .getPages()
    .filter((page) => page.url !== "/docs")
    .map((page) => ({
      url: `${SITE_URL}${page.url}`,
      changeFrequency: "monthly" as const,
      priority: 0.6,
    }));

  return [
    ...staticPages.map(({ path, priority }) => ({
      url: new URL(path, SITE_URL).toString(),
      changeFrequency: "weekly" as const,
      priority,
    })),
    ...docsPages,
  ];
}
