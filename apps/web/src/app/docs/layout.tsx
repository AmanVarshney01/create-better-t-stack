import { DocsLayout, type DocsLayoutProps } from "fumadocs-ui/layouts/notebook";
import type { ReactNode } from "react";

import { baseOptions } from "@/app/layout.config";
import { DocsSiteHeader } from "@/components/site-header";
import { SpecialSponsorBanner } from "@/components/special-sponsor-banner";
import type { Sponsor } from "@/lib/types";

const docsOptions: Omit<DocsLayoutProps, "tree"> = {
  ...baseOptions,
  slots: {
    header: DocsSiteHeader,
  },
};

export default function Layout({
  children,
  tree,
  specialSponsors,
}: {
  children: ReactNode;
  tree: DocsLayoutProps["tree"];
  specialSponsors: Sponsor[];
}) {
  return (
    <DocsLayout
      {...docsOptions}
      tree={tree}
      nav={{ ...baseOptions.nav, mode: "top" }}
      sidebar={{ banner: <SpecialSponsorBanner specialSponsors={specialSponsors} /> }}
    >
      {children}
    </DocsLayout>
  );
}
