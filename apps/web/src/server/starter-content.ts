import { findStarter, searchStarters, starters } from "@better-t-stack/types";

import { MARKDOWN_CONTENT_TYPE } from "@/lib/agent-content";
import { agentDescription, agentOptions, agentPrompt } from "@/lib/discovery";
import { SITE_URL } from "@/lib/site";
import { starterGuide } from "@/lib/starter-guides";
import { markdownNotFound } from "@/proxy";

const headers = { "X-Robots-Tag": "noindex" };

function markdown(text: string) {
  return new Response(text, { headers: { ...headers, "Content-Type": MARKDOWN_CONTENT_TYPE } });
}

export function starterMarkdown(pathname: string) {
  if (pathname === "/agents.md") {
    return markdown(`# Better-T-Stack for coding agents

${agentDescription}

${agentOptions.map(({ name, description, command }) => `## ${name}\n\n${description}\n\n\`\`\`\n${command}\n\`\`\``).join("\n\n")}

## Example prompt

${agentPrompt}

Search with \`bts_search_stacks\`, review the returned config, set projectName and send it to \`bts_plan_project\`. Use local MCP for \`bts_create_project\`.

[Agent workflows](${SITE_URL}/docs/cli/agent-workflows.mdx) · [Starters](${SITE_URL}/stacks.md) · [JSON catalog](${SITE_URL}/api/stacks)`);
  }
  if (pathname === "/stacks.md") {
    return markdown(`# TypeScript starters

[Search JSON by technology](${SITE_URL}/api/stacks?q=hono) · [Agent setup](${SITE_URL}/agents.md)

${starters.map((s) => `- [${s.title}](${SITE_URL}/stacks/${s.slug}.md) — ${s.description}`).join("\n")}`);
  }
  const starter = findStarter(pathname.slice("/stacks/".length, -3));
  if (!starter) return markdownNotFound();
  const guide = starterGuide(starter);
  return markdown(`# ${guide.title} starter

${guide.description}

## Create the project

\`\`\`sh
${guide.command}
\`\`\`

## Run locally

${guide.steps.map((step, i) => `${i + 1}. ${step}`).join("\n")}

## Try a first change

\`${guide.firstChange.file}\`

${guide.firstChange.task}

[Customize](${guide.builderUrl}) · [Config and commands](${SITE_URL}/api/stacks/${guide.slug}) · [All starters](${SITE_URL}/stacks.md)`);
}

export function starterJson(request: Request, slug?: string) {
  if (slug) {
    const starter = findStarter(slug);
    return starter
      ? Response.json(starterGuide(starter), { headers })
      : Response.json({ error: "Unknown starter" }, { status: 404, headers });
  }
  const query = new URL(request.url).searchParams.get("q") ?? "";
  if (query.length > 120)
    return Response.json({ error: "Use at most 120 characters" }, { status: 400, headers });
  return Response.json(
    searchStarters(query).map((starter) => ({
      ...starter,
      url: `${SITE_URL}/stacks/${starter.slug}`,
      details: `${SITE_URL}/api/stacks/${starter.slug}`,
    })),
    { headers },
  );
}
