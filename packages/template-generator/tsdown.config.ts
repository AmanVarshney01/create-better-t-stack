import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import { defineConfig } from "tsdown";

const partialsPath = fileURLToPath(new URL("./src/core/template-partials.ts", import.meta.url));
const generatorPath = fileURLToPath(new URL("./scripts/generate-templates.ts", import.meta.url));

export default defineConfig({
  plugins: [
    {
      name: "regenerate-template-partials",
      watchChange(id) {
        if (id === partialsPath) execFileSync("bun", [generatorPath], { stdio: "inherit" });
      },
    },
  ],
  entry: ["src/index.ts", "src/fs-writer.ts", "src/core/template-reader.ts"],
  format: ["esm"],
  clean: true,
  shims: true,
  outDir: "dist",
  dts: true,
});
