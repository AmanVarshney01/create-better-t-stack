import { HeadContent, Scripts } from "@tanstack/react-router";
import { RootProvider } from "fumadocs-ui/provider/tanstack";
import type { ReactNode } from "react";
import "@fontsource-variable/geist";
import "@fontsource-variable/geist-mono";

import Providers from "@/components/providers";
import type { Metadata } from "@/lib/metadata";
import {
  NPM_PACKAGE_URL,
  REPOSITORY_URL,
  SITE_DESCRIPTION,
  SITE_NAME,
  SITE_URL,
  SUPPORT_EMAIL,
} from "@/lib/site";

import "./global.css";
const ogImage = `${SITE_URL}/og/site/home.png`;

const structuredData = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@id": `${SITE_URL}/#project`,
      "@type": "Organization",
      name: SITE_NAME,
      url: SITE_URL,
      logo: `${SITE_URL}/favicon/web-app-manifest-512x512.png`,
      sameAs: [REPOSITORY_URL, NPM_PACKAGE_URL, "https://x.com/amanvarshney01"],
      contactPoint: {
        "@type": "ContactPoint",
        contactType: "project support",
        email: SUPPORT_EMAIL,
        url: `${SITE_URL}/contact`,
        availableLanguage: "English",
      },
    },
    {
      "@id": `${SITE_URL}/#software`,
      "@type": "SoftwareApplication",
      name: SITE_NAME,
      alternateName: "create-better-t-stack",
      description: SITE_DESCRIPTION,
      url: SITE_URL,
      applicationCategory: "DeveloperApplication",
      operatingSystem: "Linux, macOS, Windows",
      isAccessibleForFree: true,
      license: `${REPOSITORY_URL}/blob/main/LICENSE`,
      downloadUrl: NPM_PACKAGE_URL,
      installUrl: `${SITE_URL}/docs`,
      softwareHelp: `${SITE_URL}/docs`,
      provider: {
        "@id": `${SITE_URL}/#project`,
      },
      offers: {
        "@type": "Offer",
        price: "0",
        priceCurrency: "USD",
      },
      featureList: [
        "Interactive and non-interactive TypeScript project scaffolding",
        "Structured JSON commands for coding agents",
        "Local stdio MCP server",
        "Programmatic npm API",
      ],
      sameAs: [REPOSITORY_URL, NPM_PACKAGE_URL],
    },
    {
      "@id": `${SITE_URL}/#website`,
      "@type": "WebSite",
      name: SITE_NAME,
      description: SITE_DESCRIPTION,
      url: SITE_URL,
      publisher: {
        "@id": `${SITE_URL}/#project`,
      },
    },
  ],
};

export const metadata: Metadata = {
  title: SITE_NAME,
  description: SITE_DESCRIPTION,
  openGraph: {
    title: SITE_NAME,
    description: SITE_DESCRIPTION,
    url: SITE_URL,
    siteName: SITE_NAME,
    images: [
      {
        url: ogImage,
        width: 1200,
        height: 630,
        alt: "Better-T-Stack",
      },
    ],
    locale: "en_US",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_NAME,
    description: SITE_DESCRIPTION,
    images: [ogImage],
  },
};

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className="font-sans" suppressHydrationWarning>
      <head>
        <HeadContent />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta
          name="googlebot"
          content="max-image-preview:large, max-video-preview:-1, max-snippet:-1"
        />
        <link rel="icon" href="/favicon.ico" sizes="16x16 32x32 48x48" />
        <link rel="icon" href="/favicon/favicon-96x96.png" sizes="96x96" type="image/png" />
        <link rel="icon" href="/favicon/favicon.svg" sizes="any" type="image/svg+xml" />
        <link rel="apple-touch-icon" href="/favicon/apple-touch-icon.png" sizes="180x180" />
        <link rel="manifest" href="/manifest.webmanifest" />
      </head>
      <body>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(structuredData).replaceAll("<", "\\u003c"),
          }}
        />
        <RootProvider
          search={{
            options: {
              type: "static",
            },
          }}
          theme={{
            enableSystem: true,
            defaultTheme: "system",
          }}
        >
          <Providers>{children}</Providers>
        </RootProvider>
        <Scripts />
      </body>
    </html>
  );
}
