"use client";

import { Check, Copy, Share2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { ShareDialog } from "@/components/ui/share-dialog";
import { stackSnapshot, track } from "@/lib/analytics";
import { SITE_URL } from "@/lib/site";
import type { LoadedStackState } from "@/lib/stack-url-state";
import {
  generateStackCommand,
  generateStackUrlFromState,
  getSelectedTechs,
  stackCategoryLabels,
} from "@/lib/stack-utils";
import { validateProjectName } from "@/lib/stack-validation";

import { StackBanner } from "../../_components/rail/ascii-banner";
import { GroupHeader, Sep } from "../../_components/rail/chrome";
import Pane from "../../_components/rail/pane";
import { TechIcon } from "../../new/_components/tech-icon";

function CreateCommand({ stack }: { stack: LoadedStackState }) {
  const [copied, setCopied] = useState(false);
  const command = generateStackCommand(stack);
  const error = validateProjectName(stack.projectName);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(command);
      setCopied(true);
      track("stack_copy_command", stackSnapshot(stack));
    } catch {
      toast.error("Select the command to copy it manually.");
    }
  }

  if (error)
    return (
      <p role="alert" className="text-sm text-destructive">
        {error}. Edit the project name in the Builder to get a valid command.
      </p>
    );

  return (
    <div className="min-w-0">
      <GroupHeader
        label="Create project"
        count={
          <button
            type="button"
            aria-label="Copy command"
            onClick={copy}
            className="builder-focus-ring -my-2 flex items-center gap-1.5 py-2 text-[11px] uppercase tracking-[0.08em] text-fd-muted-foreground hover:text-fd-foreground"
          >
            {copied ? <Check className="size-3.5 text-primary" /> : <Copy className="size-3.5" />}
            <span aria-live="polite">{copied ? "Copied" : "Copy"}</span>
          </button>
        }
      />
      <div className="flex items-baseline gap-2 text-[13px] leading-6">
        <span className="select-none text-primary" aria-hidden>
          $
        </span>
        <code className="min-w-0 [overflow-wrap:anywhere]">
          {command.split(" --").map((part, index) => {
            if (!index) return part;
            const [flag, ...values] = part.split(" ");
            return (
              <span key={flag}>
                {" "}
                <span className="whitespace-nowrap text-fd-muted-foreground">--{flag}</span>
                {values.length > 0 && " " + values.join(" ")}
              </span>
            );
          })}
        </code>
      </div>
      {stack.yolo === "true" && (
        <p className="mt-3 text-xs text-destructive">
          This command skips compatibility checks with --yolo.
        </p>
      )}
    </div>
  );
}

export function StackDisplay({ stackState: stack }: { stackState: LoadedStackState }) {
  const techs = getSelectedTechs(stack);
  const editUrl = generateStackUrlFromState(stack, "");
  const previewUrl = new URL(editUrl, SITE_URL);
  previewUrl.searchParams.set("view", "preview");

  return (
    <div className="flex min-h-[calc(100svh-3.5rem)] flex-col font-mono text-fd-foreground md:h-[calc(100svh-3.5rem)]">
      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <Pane id="shared-project" index={0} title="Shared stack" width="54%">
          <div className="flex min-w-0 flex-col gap-7">
            <div className="space-y-4">
              <StackBanner />
              <h1 className="text-2xl leading-tight font-medium tracking-tight [overflow-wrap:anywhere] md:text-3xl">
                {stack.projectName}
              </h1>
              <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
                <a
                  href={editUrl}
                  onClick={() => track("stack_edit", {})}
                  className="builder-focus-ring text-[13px] text-primary hover:underline"
                >
                  edit in builder -&gt;
                </a>
                <a
                  href={previewUrl.pathname + previewUrl.search}
                  className="builder-focus-ring text-[13px] text-fd-muted-foreground hover:text-primary"
                >
                  preview files -&gt;
                </a>
                <ShareDialog stackState={stack} page="stack">
                  <button
                    type="button"
                    className="builder-focus-ring flex items-center gap-2 py-1 text-[13px] text-fd-muted-foreground hover:text-primary"
                  >
                    <Share2 className="size-3.5" /> share stack
                  </button>
                </ShareDialog>
              </div>
            </div>
            <CreateCommand key={editUrl} stack={stack} />
            <div>
              <GroupHeader label="Setup" />
              <div className="flex flex-wrap gap-x-6 gap-y-2 text-[13px]">
                <span>
                  <span className="text-fd-muted-foreground">Initialize Git </span>
                  {stack.git === "true" ? "yes" : "no"}
                </span>
                <span>
                  <span className="text-fd-muted-foreground">Install dependencies </span>
                  {stack.install === "true" ? "yes" : "no"}
                </span>
              </div>
            </div>
          </div>
        </Pane>
        <Pane
          id="stack-options"
          index={1}
          title="Stack configuration"
          width="46%"
          footer={
            <a
              href="/stacks"
              className="builder-focus-ring text-[13px] text-primary hover:underline"
            >
              browse starters -&gt;
            </a>
          }
        >
          <dl className="divide-y divide-fd-border">
            {techs.map((tech) => (
              <div
                key={tech.category + tech.id}
                className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] items-center gap-3 py-3 first:pt-0"
              >
                <dt className="text-[11px] uppercase tracking-[0.08em] text-fd-muted-foreground">
                  {stackCategoryLabels[tech.category]}
                </dt>
                <dd className="flex items-center gap-3 text-[13px]">
                  <TechIcon
                    icon={tech.icon}
                    name={tech.name}
                    className={`size-5 shrink-0 object-contain ${tech.className ?? ""}`}
                  />
                  {tech.name}
                </dd>
              </div>
            ))}
          </dl>
        </Pane>
      </div>
      <footer className="flex min-h-8 shrink-0 items-center gap-3 border-t px-5 text-[10px] uppercase tracking-[0.08em] text-fd-muted-foreground md:px-6">
        <a className="builder-focus-ring text-fd-foreground" href="/">
          <span className="text-primary">•</span> Better-T-Stack
        </a>
        <Sep />
        <span>Shared stack</span>
        <a className="builder-focus-ring ml-auto hover:text-primary" href="/docs/cli">
          CLI docs ↗
        </a>
      </footer>
    </div>
  );
}
