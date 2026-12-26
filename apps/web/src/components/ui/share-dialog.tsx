"use client";

import { ArrowUpRight, Check, Copy, Link2, QrCode, Share2, Terminal } from "lucide-react";
import QRCode from "qrcode";
import { type ReactElement, useEffect, useState, useRef, type RefObject } from "react";
import { FaXTwitter } from "react-icons/fa6";
import { toast } from "sonner";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { type SharePage, track } from "@/lib/analytics";
import type { StackState } from "@/lib/constant";
import {
  formatProjectName,
  generateStackCommand,
  generateStackOgImageUrl,
  generateStackSharingUrl,
  getSelectedTechs,
} from "@/lib/stack-utils";
import { validateProjectName } from "@/lib/stack-validation";

interface ShareDialogProps {
  children: ReactElement;
  stackState: StackState;
  page: SharePage;
}

type CopyTarget = "link" | "command";

function QrPreview({ url }: { url: string }) {
  const [image, setImage] = useState<string>();
  useEffect(() => {
    let active = true;
    QRCode.toDataURL(url, { width: 384, margin: 4 })
      .then((data) => {
        if (active) setImage(data);
      })
      .catch(() => {
        if (active) setImage("");
      });
    return () => {
      active = false;
    };
  }, [url]);

  if (!image)
    return (
      <p role="status" className="text-center text-xs text-fd-muted-foreground">
        {image === ""
          ? "Couldn’t generate a QR code. Copy the link instead."
          : "Generating QR code…"}
      </p>
    );
  return (
    <img
      width="192"
      height="192"
      alt="Scan to open this stack"
      className="mx-auto size-48"
      src={image}
    />
  );
}

const action =
  "builder-focus-ring inline-flex items-center gap-2 py-1.5 text-xs text-fd-muted-foreground transition-colors hover:text-primary";

function ShareContent({
  copyLinkRef,
  stack,
  page,
}: {
  stack: StackState & { projectName: string };
  copyLinkRef: RefObject<HTMLButtonElement | null>;
  page: SharePage;
}) {
  const [copied, setCopied] = useState<CopyTarget>();
  const [showQr, setShowQr] = useState(false);
  const [preview, setPreview] = useState<"loading" | "loaded" | "failed">("loading");
  const url = generateStackSharingUrl(stack, window.location.origin);
  const command = generateStackCommand(stack);
  const techs = getSelectedTechs(stack);
  const text = `${stack.projectName} — my Better-T-Stack\n\n${techs
    .slice(0, 6)
    .map((tech) => tech.name)
    .join(" · ")}${techs.length > 6 ? ` +${techs.length - 6} more` : ""}`;
  const postUrl = "https://twitter.com/intent/tweet?" + new URLSearchParams({ text, url });
  const error = validateProjectName(stack.projectName);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(undefined), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  async function copy(target: CopyTarget) {
    try {
      await navigator.clipboard.writeText(target === "link" ? url : command);
      setCopied(target);
      track("share_copy", { page, target });
    } catch {
      toast.error("Clipboard unavailable. Select the text to copy it manually.");
    }
  }
  async function share() {
    try {
      await navigator.share({ title: stack.projectName, text, url });
      track("share_native", { page });
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      toast.error("Couldn’t open the share sheet.");
    }
  }

  return (
    <>
      <div className="min-w-0 space-y-2 border-b pb-4 pr-7">
        <DialogTitle className="flex items-center gap-2 font-mono text-[11px] font-normal uppercase tracking-[0.08em]">
          <span className="text-primary">•</span> Share stack
        </DialogTitle>
        <DialogDescription className="font-mono text-base text-fd-foreground [overflow-wrap:anywhere]">
          {stack.projectName}
        </DialogDescription>
      </div>
      {error ? (
        <p role="alert" className="text-destructive">
          {error}. Edit the project name before sharing.
        </p>
      ) : (
        <>
          <div className="space-y-2">
            {(["link", "command"] as const).map((target) => (
              <div
                key={target}
                className="flex min-w-0 items-center gap-2 rounded-[4px] border px-3 py-1 focus-within:border-primary"
              >
                {target === "link" ? (
                  <Link2 className="size-3.5 shrink-0 text-primary" />
                ) : (
                  <Terminal className="size-3.5 shrink-0 text-primary" />
                )}
                <input
                  aria-label={target === "link" ? "Stack link" : "Create command"}
                  value={target === "link" ? url : command}
                  readOnly
                  onClick={(event) => event.currentTarget.select()}
                  className="min-w-0 flex-1 bg-transparent py-2 text-xs outline-none"
                />
                <button
                  type="button"
                  className={action + " shrink-0 text-primary"}
                  ref={target === "link" ? copyLinkRef : undefined}
                  aria-label={`Copy ${target}`}
                  onClick={() => copy(target)}
                >
                  {copied === target ? <Check size={14} /> : <Copy size={14} />}
                  <span aria-live="polite">{copied === target ? "Copied" : `Copy ${target}`}</span>
                </button>
              </div>
            ))}
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
              {page === "builder" && (
                <a
                  className={action + " text-primary"}
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Open stack <ArrowUpRight size={14} />
                </a>
              )}
              <button
                type="button"
                className={action}
                aria-pressed={showQr}
                onClick={() => {
                  track("share_qr", { page, shown: !showQr });
                  setShowQr(!showQr);
                }}
              >
                <QrCode size={14} />
                {showQr ? "Show preview" : "QR code"}
              </button>
              <a
                href={postUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={action}
                onClick={() => track("share_post", { page })}
              >
                <FaXTwitter size={12} />
                Post
              </a>
              {"share" in navigator && (
                <button type="button" className={action} onClick={share}>
                  <Share2 size={14} />
                  Share
                </button>
              )}
            </div>
          </div>
          <div className="flex items-center gap-3 text-[10px] uppercase tracking-[0.1em] text-fd-muted-foreground">
            {showQr ? "Scan to open" : "Link preview"}
            <span className="h-px flex-1 bg-fd-border" />
          </div>
          {showQr ? (
            <QrPreview url={url} />
          ) : preview === "failed" ? (
            <p role="status" className="text-xs text-fd-muted-foreground">
              Image preview unavailable. You can still use the link.
            </p>
          ) : (
            <div className="relative aspect-[1200/630] overflow-hidden rounded-[4px] border">
              {preview === "loading" && (
                <span className="absolute inset-0 grid place-items-center text-fd-muted-foreground">
                  Loading preview…
                </span>
              )}
              <img
                src={generateStackOgImageUrl(stack)}
                width="1200"
                height="630"
                alt={`Link preview for ${stack.projectName}`}
                onLoad={() => setPreview("loaded")}
                onError={() => setPreview("failed")}
                className={preview === "loaded" ? "w-full" : "opacity-0"}
              />
            </div>
          )}
        </>
      )}
    </>
  );
}

export function ShareDialog({ children, stackState, page }: ShareDialogProps) {
  const copyLinkRef = useRef<HTMLButtonElement>(null);
  const stack = { ...stackState, projectName: formatProjectName(stackState.projectName) };
  return (
    <Dialog
      onOpenChange={(open) => {
        if (open) track("share_open", { page });
      }}
    >
      <DialogTrigger render={children} />
      <DialogContent
        initialFocus={copyLinkRef}
        className="max-h-[90dvh] grid-cols-1 overflow-y-auto bg-fd-background p-5 font-mono sm:max-w-lg"
      >
        <ShareContent
          copyLinkRef={copyLinkRef}
          key={generateStackSharingUrl(stack)}
          stack={stack}
          page={page}
        />
      </DialogContent>
    </Dialog>
  );
}
