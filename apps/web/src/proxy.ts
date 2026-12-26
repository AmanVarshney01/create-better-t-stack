import {
  agentPageSlugByPath,
  MARKDOWN_CONTENT_TYPE,
  MARKDOWN_NOT_FOUND,
} from "@/lib/agent-content";

function acceptsMarkdown(request: Request) {
  const ranges = request.headers
    .get("Accept")
    ?.split(",")
    .map((value) => {
      const [rawMediaType, ...parameters] = value.split(";");
      const mediaType = rawMediaType?.trim().toLowerCase();
      const qualityParameter = parameters.find(
        (parameter) => parameter.split("=", 1)[0]?.trim().toLowerCase() === "q",
      );
      const qualityValue = qualityParameter?.split("=", 2)[1]?.trim();
      const quality = qualityParameter === undefined ? 1 : Number(qualityValue);
      const mediaTypeParts = mediaType?.split("/");

      if (
        mediaTypeParts?.length !== 2 ||
        mediaTypeParts.some((part) => !part) ||
        !Number.isFinite(quality) ||
        quality < 0 ||
        quality > 1
      ) {
        return null;
      }

      return { mediaType, quality };
    })
    .filter((range): range is { mediaType: string; quality: number } => range !== null);

  if (!ranges?.some((range) => range.mediaType === "text/markdown")) {
    return false;
  }

  const qualityFor = (mediaType: string) => {
    const [type, subtype] = mediaType.split("/");
    let bestQuality = 0;
    let bestSpecificity = -1;

    for (const range of ranges) {
      const [rangeType, rangeSubtype] = range.mediaType.split("/");
      if (
        (rangeType !== "*" && rangeType !== type) ||
        (rangeSubtype !== "*" && rangeSubtype !== subtype)
      ) {
        continue;
      }

      const specificity = rangeType === "*" ? 0 : rangeSubtype === "*" ? 1 : 2;
      if (specificity > bestSpecificity) {
        bestSpecificity = specificity;
        bestQuality = range.quality;
      } else if (specificity === bestSpecificity) {
        bestQuality = Math.max(bestQuality, range.quality);
      }
    }

    return bestQuality;
  };

  const markdownQuality = qualityFor("text/markdown");
  return markdownQuality > 0 && markdownQuality >= qualityFor("text/html");
}

export function withAcceptVary(response: Response) {
  const values = response.headers
    .get("Vary")
    ?.split(",")
    .map((value) => value.trim())
    .filter(Boolean);

  if (!values?.some((value) => value.toLowerCase() === "accept")) {
    response.headers.set("Vary", [...(values ?? []), "Accept"].join(", "));
  }

  return response;
}

export function markdownPath(request: Request) {
  const pathname = new URL(request.url).pathname.replace(/\/$/, "") || "/";

  if (!acceptsMarkdown(request)) return;

  if (pathname === "/") {
    return "/llms.txt";
  }

  if (pathname === "/agents" || /^\/stacks(?:\/[^/]+)?$/.test(pathname)) return pathname + ".md";

  if (pathname === "/docs") {
    return "/docs/index.mdx";
  }

  if (pathname.startsWith("/docs/")) {
    return `${pathname}.mdx`;
  }

  const agentPageSlug = agentPageSlugByPath[pathname as keyof typeof agentPageSlugByPath];
  if (agentPageSlug) {
    return `/agent-content/${agentPageSlug}`;
  }

  return null;
}

export function markdownNotFound() {
  return new Response(MARKDOWN_NOT_FOUND, {
    status: 404,
    headers: {
      "Cache-Control": "no-store",
      "Content-Type": MARKDOWN_CONTENT_TYPE,
      Vary: "Accept",
      "X-Robots-Tag": "noindex",
    },
  });
}
