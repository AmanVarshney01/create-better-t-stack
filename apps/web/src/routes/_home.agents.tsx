import { createFileRoute } from "@tanstack/react-router";
import { Bot } from "lucide-react";

import { CommandBlock } from "@/app/(home)/_components/command-block";
import { PageHeader } from "@/app/(home)/_components/page-header";
import { PageShell } from "@/app/(home)/_components/page-shell";
import { trustPageLinkClass } from "@/app/(home)/_components/trust-page";
import { agentDescription, agentOptions, agentPrompt, discoveryHead } from "@/lib/discovery";
import { REPOSITORY_URL } from "@/lib/site";

export const Route = createFileRoute("/_home/agents")({
  head: () => discoveryHead("/agents", "Better-T-Stack for AI agents and MCP", agentDescription),
  component: Agents,
});

function Agents() {
  return (
    <PageShell>
      <PageHeader icon={Bot} title="Better-T-Stack for AI agents" description={agentDescription} />
      <div className="grid gap-6 lg:grid-cols-2">
        {agentOptions.map((option) => (
          <section key={option.name} className="flex min-w-0 flex-col gap-3">
            <h2>{option.name}</h2>
            <p className="flex-1 text-[13px] leading-6 text-fd-muted-foreground">
              {option.description}
            </p>
            <CommandBlock command={option.command} target={option.name} />
          </section>
        ))}
      </div>
      <section className="space-y-4 border-t pt-8">
        <h2>Try a prompt</h2>
        <CommandBlock command={agentPrompt} target="Example prompt" />
        <p className="text-[13px] leading-6">
          Use <code>bts_search_stacks</code> to find a config. Review the choices, set{" "}
          <code>projectName</code> and send the config to <code>bts_plan_project</code>. Only local
          MCP can call <code>bts_create_project</code>.
        </p>
        <div className="flex flex-wrap gap-5 text-xs">
          <a className={trustPageLinkClass} href="/stacks">
            Browse starters
          </a>
          <a className={trustPageLinkClass} href="/api/stacks">
            JSON catalog
          </a>
          <a className={trustPageLinkClass} href="/docs/cli/agent-workflows">
            Agent workflow guide
          </a>
          <a className={trustPageLinkClass} href={REPOSITORY_URL + "/tree/main/plugin"}>
            Plugin and skills
          </a>
          <a className={trustPageLinkClass} href="/llms.txt">
            llms.txt
          </a>
        </div>
      </section>
    </PageShell>
  );
}
