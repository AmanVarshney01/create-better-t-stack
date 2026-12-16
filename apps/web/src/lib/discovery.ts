import { metadataHead } from "./metadata";
import { SITE_NAME, SITE_URL } from "./site";

export function discoveryHead(path: string, heading: string, description: string, image?: string) {
  const title = `${heading} - ${SITE_NAME}`;
  const markdown = { "text/markdown": path + ".md" };
  return metadataHead({
    title,
    description,
    alternates: {
      canonical: path,
      types: path.startsWith("/stacks")
        ? { ...markdown, "application/json": "/api" + path }
        : markdown,
    },
    openGraph: {
      title,
      description,
      url: SITE_URL + path,
      type: "website",
      images: image ? [{ url: image, width: 1200, height: 630, alt: heading }] : undefined,
    },
    twitter: {
      title,
      description,
      card: "summary_large_image",
      images: image ? [image] : undefined,
    },
  });
}

export const agentDescription =
  "Find a TypeScript starter, preview the generated files and scaffold locally with Better-T-Stack in your coding agent.";

export const agentOptions = [
  {
    name: "Hosted MCP",
    description:
      "Add this URL as a Streamable HTTP server. Search starters, plan a project and preview files. Run the returned CLI command locally to write the project.",
    command: SITE_URL + "/mcp",
  },
  {
    name: "Local MCP",
    description:
      "Run this stdio server with Node.js and npx. It can create projects and add features on disk. Review the plan before allowing writes.",
    command: "npx -y create-better-t-stack@latest mcp",
  },
  {
    name: "Codex",
    description: "Add this server to ~/.codex/config.toml to use the local MCP tools in Codex.",
    command:
      '[mcp_servers.better-t-stack]\ncommand = "npx"\nargs = ["-y", "create-better-t-stack@latest", "mcp"]',
  },
  {
    name: "Claude Code",
    description:
      "Run these commands in Claude Code to install the plugin with the local server and project skills.",
    command:
      "/plugin marketplace add AmanVarshney01/create-better-t-stack\n/plugin install better-t-stack@better-t-stack",
  },
];

export const agentPrompt =
  "Find a Next.js and Expo starter with Better-T-Stack. Plan a project named orbit, show me how both clients share the API and wait for approval before creating files.";
