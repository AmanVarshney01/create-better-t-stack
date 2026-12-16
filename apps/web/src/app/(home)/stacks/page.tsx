import { type Starter, featuredStarters, starters, searchStarters } from "@better-t-stack/types";
import { ArrowUpRight, Layers, Search } from "lucide-react";
import { useState } from "react";

import { track } from "@/lib/analytics";
import { getSelectedTechs } from "@/lib/stack-utils";
import { starterGuide } from "@/lib/starter-guides";
import { toStackState } from "@/lib/starter-stack";

import { CommandBlock } from "../_components/command-block";
import { PageHeader } from "../_components/page-header";
import { PageShell } from "../_components/page-shell";
import { trustPageLinkClass } from "../_components/trust-page";
import { TechIcon } from "../new/_components/tech-icon";

export const description =
  "Find a TypeScript starter by framework, API, database or deployment target. Copy its CLI command or customize it in the Stack Builder.";

function Technologies({ starter, compact = false }: { starter: Starter; compact?: boolean }) {
  const techs = getSelectedTechs(toStackState(starter.config)).filter(
    (tech, index, items) =>
      !tech.id.startsWith("self-") && items.findIndex((other) => other.id === tech.id) === index,
  );
  return (
    <ul className="flex flex-wrap items-center gap-2">
      {techs
        .filter((tech) => !compact || tech.icon)
        .slice(0, compact ? 5 : undefined)
        .map((tech) => (
          <li
            key={tech.category + tech.id}
            className="inline-flex items-center gap-2 rounded-[4px] border px-2 py-1.5 text-xs"
          >
            {tech.icon && (
              <TechIcon
                icon={tech.icon}
                name={tech.name}
                className={`size-[18px] object-contain ${tech.className ?? ""}`}
              />
            )}
            {!compact && tech.name}
          </li>
        ))}
    </ul>
  );
}

function Cards({ items }: { items: Starter[] }) {
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {items.map((starter) => (
        <a
          key={starter.slug}
          href={`/stacks/${starter.slug}`}
          className="builder-focus-ring group flex flex-col gap-4 rounded-[4px] border border-fd-border p-5 transition-colors hover:border-primary/60 hover:bg-fd-muted/30"
        >
          <div className="flex items-start justify-between gap-2">
            <Technologies starter={starter} compact />
            <ArrowUpRight
              aria-hidden
              className="size-4 shrink-0 text-fd-muted-foreground group-hover:text-primary"
            />
          </div>
          <h3 className="text-base font-medium tracking-tight group-hover:text-primary">
            {starter.title}
          </h3>
          <p className="text-[13px] leading-relaxed text-fd-muted-foreground">
            {starter.description}
          </p>
        </a>
      ))}
    </div>
  );
}

export function Catalog() {
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(featuredStarters.length);
  const items = searchStarters(query);
  const featured = !query.trim() && limit === featuredStarters.length;
  return (
    <PageShell>
      <PageHeader
        icon={Layers}
        title="TypeScript starters"
        count={starters.length}
        description={description}
        actions={
          <a className="text-xs text-primary hover:underline" href="/agents">
            Use with an agent →
          </a>
        }
      />
      <section className="space-y-5">
        <h2 className="sr-only">Search the catalog</h2>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <label className="flex w-full max-w-xl items-center gap-3 rounded-[4px] border px-4 py-3 text-sm focus-within:border-primary">
            <Search className="size-4 text-primary" aria-hidden />
            <input
              type="search"
              className="min-w-0 flex-1 bg-transparent outline-none"
              aria-label="Search starters"
              placeholder="Try Next.js, Expo, Hono or D1"
              maxLength={120}
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setLimit(featuredStarters.length);
              }}
            />
          </label>
          <span role="status" className="text-xs text-fd-muted-foreground">
            {featured
              ? `${featuredStarters.length} featured · ${starters.length} total`
              : `Showing ${Math.min(limit, items.length)} of ${items.length} starters`}
          </span>
        </div>
        {items.length ? (
          <>
            <Cards items={items.slice(0, limit)} />
            {items.length > limit && (
              <button
                type="button"
                className="builder-focus-ring w-full rounded-[4px] border border-fd-border py-3 text-sm hover:bg-fd-muted/30"
                onClick={() => setLimit((current) => current + featuredStarters.length)}
              >
                Show more starters ({items.length - limit} remaining)
              </button>
            )}
          </>
        ) : (
          <p className="text-sm">
            No matching starter.{" "}
            <button type="button" onClick={() => setQuery("")} className={trustPageLinkClass}>
              Clear search
            </button>{" "}
            or{" "}
            <a className={trustPageLinkClass} href="/new">
              build your own stack
            </a>
            .
          </p>
        )}
      </section>
    </PageShell>
  );
}

function relatedStarters(current: Starter) {
  const ids = new Set(current.slug.split("-"));
  const score = (item: Starter) =>
    item.slug.split("-").filter((id) => ids.has(id)).length +
    Number(current.config.backend === item.config.backend && current.config.backend !== "self");
  return starters
    .filter((item) => item.slug !== current.slug && score(item) > 0)
    .sort((a, b) => score(b) - score(a))
    .slice(0, 3);
}

export function StarterPage({ starter }: { starter: Starter }) {
  const guide = starterGuide(starter, "");
  const related = relatedStarters(starter);
  return (
    <PageShell>
      <div className="space-y-5">
        <a href="/stacks" className="text-xs text-primary hover:underline">
          ← All starters
        </a>
        <h1 className="text-2xl font-medium tracking-tight md:text-3xl">{starter.title}</h1>
        <p className="max-w-3xl text-sm leading-6 text-fd-muted-foreground">
          {starter.description}
        </p>
        <Technologies starter={starter} />
      </div>
      <div className="grid gap-8 lg:grid-cols-2">
        <section className="min-w-0 space-y-4">
          <h2 className="font-medium">Create the project</h2>
          <CommandBlock command={guide.command} target={starter.slug} />
          <div className="flex flex-wrap items-center gap-5 text-xs">
            <a
              href={guide.builderUrl}
              onClick={() => track("starter_customize", { slug: starter.slug })}
              className="builder-focus-ring rounded-[4px] bg-primary px-4 py-2.5 text-primary-foreground hover:opacity-85"
            >
              Customize in Builder →
            </a>
            <a href={`/stacks/${starter.slug}.md`} className={trustPageLinkClass}>
              Markdown
            </a>
            <a href={`/api/stacks/${starter.slug}`} className={trustPageLinkClass}>
              JSON
            </a>
            <a href="/agents" className={trustPageLinkClass}>
              Use with an agent
            </a>
          </div>
        </section>
        <section className="min-w-0 space-y-4">
          <h2 className="font-medium">Run locally</h2>
          <ol className="list-decimal space-y-2 pl-5 text-[13px] leading-6 text-fd-muted-foreground marker:text-primary [overflow-wrap:anywhere]">
            {guide.steps.map((step) => (
              <li key={step}>
                {step.split("`").map((part, i) =>
                  i % 2 ? (
                    <code className="text-fd-foreground" key={i}>
                      {part}
                    </code>
                  ) : (
                    part
                  ),
                )}
              </li>
            ))}
          </ol>
          <h2 className="pt-3 font-medium">Try a first change</h2>
          <code className="block text-[13px] text-primary [overflow-wrap:anywhere]">
            {guide.firstChange.file}
          </code>
          <p className="text-[13px] leading-6 text-fd-muted-foreground">{guide.firstChange.task}</p>
        </section>
      </div>
      {related.length > 0 && (
        <section className="space-y-5 border-t pt-8">
          <h2>Related starters</h2>
          <Cards items={related} />
        </section>
      )}
    </PageShell>
  );
}
