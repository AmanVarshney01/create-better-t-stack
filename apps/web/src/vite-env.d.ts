/// <reference types="vite/client" />

declare module "virtual:curated-tweets" {
  const tweets: import("../scripts/curated-tweets").CuratedTweet[];
  export default tweets;
}
