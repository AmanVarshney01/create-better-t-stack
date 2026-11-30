import { DocsLayout, type DocsLayoutProps } from "fumadocs-ui/layouts/notebook";
import type { ReactNode } from "react";

import { baseOptions } from "@/app/layout.config";
import { DocsSiteHeader } from "@/components/site-header";
import { SpecialSponsorBanner } from "@/components/special-sponsor-banner";

const docsOptions: Omit<DocsLayoutProps, "tree"> = {
  ...baseOptions,
  slots: {
    header: DocsSiteHeader,
  },
  sidebar: {
    banner: <SpecialSponsorBanner />,
  },
};

export default function Layout({
  children,
  tree,
}: {
  children: ReactNode;
  tree: DocsLayoutProps["tree"];
}) {
  return (
    <DocsLayout {...docsOptions} tree={tree} nav={{ ...baseOptions.nav, mode: "top" }}>
      {children}
    </DocsLayout>
  );
}
