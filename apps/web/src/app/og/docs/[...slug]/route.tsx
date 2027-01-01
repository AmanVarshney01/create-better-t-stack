import { CustomFont, ImageResponse } from "cf-workers-og";

import { OG_SIZE, OgShell, ogColors, ogFonts, ogResponseHeaders } from "@/lib/og";
import { source } from "@/lib/source";

export async function GET(_req: Request, { params }: { params: { slug: string[] } }) {
  const { slug } = params;
  const page = source.getPage(slug.slice(0, -1));
  if (!page) return new Response("Not found", { status: 404 });
  const fonts = await ogFonts();

  return ImageResponse.create(
    <OgShell path={`~/docs/${page.slugs.join("/")}`} section="docs">
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          padding: "48px 56px",
          flex: 1,
          justifyContent: "center",
          gap: "16px",
        }}
      >
        <div
          style={{
            fontSize: "54px",
            fontWeight: 500,
            color: ogColors.text,
            lineHeight: 1.15,
            letterSpacing: "-0.02em",
            display: "flex",
            flexWrap: "wrap",
          }}
        >
          {page.data.title}
        </div>

        {page.data.description && (
          <div
            style={{
              fontSize: "24px",
              color: ogColors.subtext,
              lineHeight: 1.5,
              display: "flex",
              flexWrap: "wrap",
            }}
          >
            {page.data.description}
          </div>
        )}
      </div>
    </OgShell>,
    {
      ...OG_SIZE,
      fonts: fonts.map(({ name, data, weight }) => new CustomFont(name, data, { weight })),
      headers: ogResponseHeaders(fonts),
    },
  );
}
