import * as Cloudflare from "@alchemy.run/cloudflare";
import * as Alchemy from "alchemy";
import * as Config from "effect/Config";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";

export default Alchemy.Stack(
  "BetterTStackWebsite",
  { providers: Cloudflare.providers(), state: Cloudflare.state() },
  Effect.gen(function* () {
    const convexUrl = yield* Config.URL("VITE_CONVEX_URL");
    const domain = yield* Config.option(Config.String("BTS_WEB_DOMAIN"));
    const hostname = Option.getOrUndefined(domain);

    const website = yield* Cloudflare.Website.Vite("Website", {
      main: "src/server.ts",
      compatibility: { date: "2026-11-25", flags: ["nodejs_compat"] },
      observability: { enabled: true },
      env: { VITE_CONVEX_URL: convexUrl.origin },
      routes:
        hostname === "better-t-stack.dev"
          ? [
              { pattern: "www.better-t-stack.dev/*", zoneName: "better-t-stack.dev" },
              { pattern: "better-t-stack.dev/*", zoneName: "better-t-stack.dev" },
            ]
          : hostname
            ? [{ pattern: `${hostname}/*` }]
            : undefined,
    });

    return { websiteUrl: website.url.as<string>() };
  }),
);
