/// <reference types="vite/client" />

declare module "virtual:curated-tweets" {
  const tweets: Record<string, import("react-tweet/api").Tweet>;
  export default tweets;
}
