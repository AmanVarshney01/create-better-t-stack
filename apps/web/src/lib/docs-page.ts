import { notFound } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { getDocumentationMarkdownUrl } from "@/lib/agent-content";
import type { Metadata } from "@/lib/metadata";
import { getPageImage, source } from "@/lib/source";

export const loadDocsPage = createServerFn()
  .validator(z.string())
  .handler(({ data: slug }) => {
    const page = source.getPage(slug ? slug.split("/") : []);
    if (!page) throw notFound();

    const { title, description, author, date, full } = page.data;
    const toc = page.data.toc.map(({ title, url, depth }) => ({
      title: String(title),
      url,
      depth,
    }));
    return {
      path: page.path,
      url: page.url,
      title,
      description,
      author,
      date,
      toc,
      full,
      image: getPageImage(page).url,
    };
  });

export type DocPageData = Awaited<ReturnType<typeof loadDocsPage>>;

export function docsMetadata(page: DocPageData): Metadata {
  return {
    title: page.title,
    description: page.description,
    alternates: {
      canonical: page.url,
      types: { "text/markdown": getDocumentationMarkdownUrl(page.url) },
    },
    openGraph: {
      title: page.title,
      description: page.description,
      type: "article",
      images: [{ url: page.image }],
    },
    twitter: {
      card: "summary_large_image",
      title: page.title,
      description: page.description,
      images: [page.image],
    },
  };
}
