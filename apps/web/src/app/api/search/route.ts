import { createSearchAPI } from "fumadocs-core/search/server";

import { customSearchItems } from "@/lib/search-config";
import { source } from "@/lib/source";

export const { staticGET: GET } = createSearchAPI("advanced", {
  indexes: async () => [
    ...source.getPages().map((page) => ({
      id: page.url,
      url: page.url,
      title: page.data.title,
      description: page.data.description,
      structuredData: page.data.structuredData,
    })),
    ...customSearchItems
      .filter((item) => item.url.startsWith("/"))
      .map((item) => ({
        id: item.url,
        url: item.url,
        title: item.title,
        tag: item.tags,
        structuredData: {
          headings: [],
          contents: [{ heading: undefined, content: [item.content, ...item.tags].join(" ") }],
        },
      })),
  ],
});
