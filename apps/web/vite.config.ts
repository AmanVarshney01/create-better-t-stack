import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react from "@vitejs/plugin-react";
import { fumadocsMdx } from "fumadocs-mdx/vite";
import { defineConfig } from "vite";

import { curatedTweets } from "./scripts/curated-tweets";

export default defineConfig({
  environments: {
    ssr: {
      // Node cannot load these directly in dev: react-tweet imports CSS modules and
      // @visx uses extensionless ESM imports.
      resolve: { noExternal: ["react-tweet", /^@visx\//] },
      build: { minify: true },
      define: {
        // ts-morph loads TypeScript’s CommonJS Node system inside the Worker bundle.
        __filename: JSON.stringify("/bundle/index.js"),
        __dirname: JSON.stringify("/bundle"),
      },
    },
  },
  resolve: { tsconfigPaths: true },
  plugins: [tanstackStart(), curatedTweets(), fumadocsMdx(), tailwindcss(), react()],
});
