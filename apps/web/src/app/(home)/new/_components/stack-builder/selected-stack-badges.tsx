import { X } from "lucide-react";

import type { StackState } from "@/lib/constant";
import { getSelectedTechs } from "@/lib/stack-utils";
import { getCategoryDisplayName } from "@/lib/stack-validation";
import type { TechCategory } from "@/lib/types";
import { cn } from "@/lib/utils";

import { TechIcon } from "../tech-icon";
import { canRemoveSelection } from "./use-stack-builder";

type SelectedStackBadgesProps = {
  stack: StackState;
  onRemove?: (category: TechCategory, techId: string) => void;
  onJump?: (category: TechCategory) => void;
};

export function SelectedStackBadges({ stack, onRemove, onJump }: SelectedStackBadgesProps) {
  const selections = getSelectedTechs(stack);

  if (selections.length === 0) {
    return (
      <p className="font-mono text-[11px] text-fd-muted-foreground uppercase tracking-[0.08em]">
        No selections yet
      </p>
    );
  }

  return (
    <div className="flex flex-wrap gap-1.5">
      {selections.map((tech) => {
        const { category } = tech;
        const removable = onRemove && canRemoveSelection(stack, category);
        const categoryLabel = getCategoryDisplayName(category);
        const chipContent = (
          <>
            {tech.icon !== "" && (
              <TechIcon
                icon={tech.icon}
                name={tech.name}
                className={cn("h-3 w-3", tech.className)}
              />
            )}
            {tech.name}
            {tech.experimental && (
              <span className="rounded-[3px] bg-amber-500/10 px-1 py-0.5 text-[9px] text-amber-700 uppercase leading-none tracking-[0.08em] dark:text-amber-300">
                Experimental
              </span>
            )}
          </>
        );

        return (
          <span
            key={`${category}-${tech.id}`}
            className={cn(
              "inline-flex items-center gap-1 rounded-[4px] border pl-2 font-mono text-[11px] text-fd-foreground",
              removable ? "pr-1" : "pr-2",
            )}
          >
            {onJump ? (
              <button
                type="button"
                onClick={() => onJump(category)}
                title={`Go to ${categoryLabel}`}
                className="builder-focus-ring pointer-coarse:py-1.5 flex items-center gap-1.5 py-0.5 transition-colors duration-150 hover:text-primary"
              >
                {chipContent}
              </button>
            ) : (
              <span className="flex items-center gap-1.5 py-0.5">{chipContent}</span>
            )}
            {removable && (
              <button
                type="button"
                onClick={() => onRemove(category, tech.id)}
                aria-label={`Remove ${tech.name} from ${categoryLabel}`}
                className="builder-focus-ring pointer-coarse:p-2 p-0.5 text-fd-muted-foreground transition-colors duration-150 hover:text-destructive"
              >
                <X className="h-2.5 w-2.5" />
              </button>
            )}
          </span>
        );
      })}
    </div>
  );
}
