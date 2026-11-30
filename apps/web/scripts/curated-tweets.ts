import { api } from "@better-t-stack/backend/convex/_generated/api";
import { ConvexHttpClient } from "convex/browser";
import { fetchTweet, type Tweet } from "react-tweet/api";
import { loadEnv, type Plugin } from "vite";

const moduleId = "virtual:curated-tweets";

export function curatedTweets(): Plugin {
  let snapshot: Promise<Record<string, Tweet>> | undefined;
  let loadSnapshot: () => Promise<Record<string, Tweet>>;

  return {
    name: "curated-tweets",
    configResolved(config) {
      loadSnapshot = async () => {
        if (config.command !== "build") return {};
        const definedUrl = config.define?.["import.meta.env.VITE_CONVEX_URL"];
        const url = definedUrl
          ? JSON.parse(String(definedUrl))
          : loadEnv(config.mode, config.envDir || config.root).VITE_CONVEX_URL;
        if (!url) return {};

        try {
          const client = new ConvexHttpClient(new URL(url).origin);
          const rows = await client.query(api.testimonials.getTweets, {});
          const results = await Promise.allSettled(
            rows.map(async ({ tweetId }) => {
              const { data } = await fetchTweet(tweetId, { signal: AbortSignal.timeout(10_000) });
              return data ? ([tweetId, data] as const) : undefined;
            }),
          );
          const tweets = Object.fromEntries(
            results.flatMap((result) =>
              result.status === "fulfilled" && result.value ? [result.value] : [],
            ),
          );
          if (Object.keys(tweets).length < rows.length) {
            config.logger.warn("Some curated tweets could not be bundled.");
          }
          return tweets;
        } catch {
          config.logger.warn("Could not bundle curated tweets from Convex.");
          return {};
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
