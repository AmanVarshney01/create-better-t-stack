import { api } from "@better-t-stack/backend/convex/_generated/api";
import { load } from "cheerio/slim";
import { ConvexHttpClient } from "convex/browser";
import { loadEnv, type Plugin } from "vite";
import { z } from "zod";

const moduleId = "virtual:curated-tweets";

const embedSchema = z.object({
  author_name: z.string().min(1),
  author_url: z.string().regex(/^https:\/\/(?:x|twitter)\.com\/\w+\/?$/),
  html: z.string(),
});

async function fetchPost(tweetId: string) {
  const endpoint = new URL("https://publish.twitter.com/oembed");
  endpoint.searchParams.set("url", `https://twitter.com/i/status/${tweetId}`);
  endpoint.searchParams.set("omit_script", "true");
  const response = await fetch(endpoint, { signal: AbortSignal.timeout(10_000) });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`oEmbed returned HTTP ${response.status}`);

  // Extract plain text at build time. Never send third-party HTML or scripts to the browser.
  const post = embedSchema.parse(await response.json());
  const $ = load(post.html);
  const body = $("blockquote.twitter-tweet > p").first();
  body.find("br").replaceWith("\n");
  const media = body.find("a").filter((_, link) => $(link).text().startsWith("pic.twitter.com/"));
  media.remove();
  const text = body.text().trim();
  if (!text && !media.length) return null;

  return {
    tweetId,
    author: post.author_name,
    handle: new URL(post.author_url).pathname.split("/")[1],
    text,
    hasMedia: media.length > 0,
    date: $("blockquote.twitter-tweet > a").last().text().trim(),
  };
}

export type CuratedTweet = NonNullable<Awaited<ReturnType<typeof fetchPost>>>;

async function loadTweets(url: string, warn: (message: string) => void) {
  const client = new ConvexHttpClient(new URL(url).origin);
  const rows = await client.query(api.testimonials.getTweets, {});
  const ids = [
    ...new Set(rows.map(({ tweetId }) => tweetId).filter((id) => /^\d{1,40}$/.test(id))),
  ];
  const results = await Promise.allSettled(ids.map(fetchPost));
  const failed = results.filter((result) => result.status === "rejected").length;
  if (failed) warn(`Could not fetch ${failed} of ${ids.length} curated posts from X oEmbed.`);
  return results.flatMap((result) =>
    result.status === "fulfilled" && result.value ? [result.value] : [],
  );
}

export function curatedTweets(): Plugin {
  let snapshot: Promise<CuratedTweet[]> | undefined;
  let loadSnapshot: () => Promise<CuratedTweet[]>;

  return {
    name: "curated-tweets",
    configResolved(config) {
      loadSnapshot = async () => {
        const definedUrl = config.define?.["import.meta.env.VITE_CONVEX_URL"];
        const url = definedUrl
          ? JSON.parse(String(definedUrl))
          : loadEnv(config.mode, config.envDir || config.root).VITE_CONVEX_URL;
        if (!url) return [];

        try {
          return await loadTweets(url, (message) => config.logger.warn(message));
        } catch {
          config.logger.warn("Could not load curated tweets from Convex.");
          return [];
        }
      };
    },
    resolveId(id) {
      if (id === moduleId) return "\0" + moduleId;
    },
    async load(id) {
      if (id !== "\0" + moduleId) return;
      snapshot ??= loadSnapshot();
      return `export default ${JSON.stringify(await snapshot)};`;
    },
  };
}
