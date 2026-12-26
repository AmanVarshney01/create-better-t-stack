import { Check, Copy } from "lucide-react";
import { useState } from "react";

import { track } from "@/lib/analytics";

export function CommandBlock({ command, target }: { command: string; target: string }) {
  const [status, setStatus] = useState<"idle" | "copied" | "failed">("idle");
  async function copy() {
    try {
      await navigator.clipboard.writeText(command);
      setStatus("copied");
      track("starter_copy", { target });
    } catch {
      setStatus("failed");
    }
  }
  return (
    <div className="rounded-[4px] border bg-fd-muted/40">
      <div className="flex items-center justify-between border-b px-4 py-2 text-xs text-fd-muted-foreground">
        <span aria-live="polite">
          {status === "failed" ? "Select the text to copy manually" : target}
        </span>
        <button
          type="button"
          className="builder-focus-ring inline-flex items-center gap-2 text-primary hover:underline"
          onClick={copy}
        >
          {status === "copied" ? <Check size={14} /> : <Copy size={14} />}
          {status === "copied" ? "Copied" : "Copy"}
        </button>
      </div>
      <pre className="whitespace-pre-wrap break-words p-4 text-[13px] leading-6 [overflow-wrap:anywhere]">
        <code>{command}</code>
      </pre>
    </div>
  );
}
