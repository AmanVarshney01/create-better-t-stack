import type { TOCItemType } from "fumadocs-core/toc";
import collections from "fumadocs-mdx:collections/browser";
import * as FilesComponents from "fumadocs-ui/components/files";
import * as TabsComponents from "fumadocs-ui/components/tabs";
import { DocsBody, DocsDescription, DocsPage, DocsTitle } from "fumadocs-ui/layouts/notebook/page";
import defaultMdxComponents from "fumadocs-ui/mdx";
import type { ReactNode } from "react";

import { LLMCopyButton, ViewOptions } from "@/components/ai/page-actions";
import { getDocumentationMarkdownUrl } from "@/lib/agent-content";
import type { DocPageData } from "@/lib/docs-page";

const Content = collections.docs.createClientLoader<{ page: DocPageData }>({
  id: "docs",
  component: ({ default: MDX, toc }, { page }) => (
    <Article page={page} toc={toc}>
      <MDX components={{ ...defaultMdxComponents, ...TabsComponents, ...FilesComponents }} />
    </Article>
  ),
});

export default function Page({ page }: { page: DocPageData }) {
  const MDX = Content.getComponent(page.path);
  return <MDX page={page} />;
}

function Article({
  page,
  toc,
  children,
}: {
  page: DocPageData;
  toc: TOCItemType[];
  children: ReactNode;
}) {
  const markdownUrl = getDocumentationMarkdownUrl(page.url);

  return (
    <DocsPage toc={toc} tableOfContent={{ style: "clerk" }} full={page.full}>
      <DocsTitle>{page.title}</DocsTitle>
      <DocsDescription>{page.description}</DocsDescription>
      {page.author && (
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <span>by</span>
          {page.author.url ? (
            <a
              href={page.author.url}
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-fd-primary hover:underline"
            >
              {page.author.name}
            </a>
          ) : (
            <span className="font-medium">{page.author.name}</span>
          )}
          {page.date && (
            <>
              <span>·</span>
              <time dateTime={page.date}>{page.date}</time>
            </>
          )}
        </div>
      )}
      <div className="flex flex-row flex-wrap items-center gap-2 border-b pt-2 pb-6">
        <LLMCopyButton markdownUrl={markdownUrl} />
        <ViewOptions
          markdownUrl={markdownUrl}
          githubUrl={`https://github.com/AmanVarshney01/create-better-t-stack/blob/main/apps/web/content/docs/${page.path}`}
        />
      </div>
      <DocsBody className="[&_:not(pre)>code]:wrap-break-word">{children}</DocsBody>
    </DocsPage>
  );
}
