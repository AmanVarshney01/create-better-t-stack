import { SITE_URL } from "@/lib/site";

type Image = { url: string; width?: number; height?: number; alt?: string };

export interface Metadata {
  title?: string;
  description?: string;
  alternates?: { canonical?: string; types?: Record<string, string> };
  openGraph?: {
    title?: string;
    description?: string;
    type?: string;
    url?: string;
    siteName?: string;
    locale?: string;
    images?: Image[];
  };
  twitter?: { card: string; title?: string; description?: string; images?: string[] };
}

export function metadataHead(metadata: Metadata) {
  const meta: (
    | { title: string }
    | { name: string; content: string }
    | { property: string; content: string }
  )[] = [];
  const links: { rel: string; href: string; type?: string }[] = [];
  const absolute = (url: string) => new URL(url, SITE_URL).href;
  const name = (name: string, content?: string) => {
    if (content) meta.push({ name, content });
  };
  const property = (property: string, content?: string | number) => {
    if (content !== undefined) meta.push({ property, content: String(content) });
  };

  if (metadata.title) meta.push({ title: metadata.title });
  name("description", metadata.description);
  if (metadata.alternates?.canonical) {
    links.push({ rel: "canonical", href: absolute(metadata.alternates.canonical) });
  }
  for (const [type, href] of Object.entries(metadata.alternates?.types ?? {})) {
    links.push({ rel: "alternate", href: absolute(href), type });
  }

  const og = metadata.openGraph;
  if (og) {
    property("og:title", og.title);
    property("og:description", og.description);
    property("og:type", og.type);
    property("og:url", og.url);
    property("og:site_name", og.siteName);
    property("og:locale", og.locale);
    for (const image of og.images ?? []) {
      property("og:image", absolute(image.url));
      property("og:image:width", image.width);
      property("og:image:height", image.height);
      property("og:image:alt", image.alt);
    }
  }
  const twitter = metadata.twitter;
  if (twitter) {
    name("twitter:card", twitter.card);
    name("twitter:title", twitter.title);
    name("twitter:description", twitter.description);
    for (const image of twitter.images ?? []) name("twitter:image", absolute(image));
  }
  return { meta, links };
}
