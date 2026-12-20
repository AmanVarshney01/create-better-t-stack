import { useTheme } from "next-themes";
import { type ReactNode, useEffect, useRef, useState } from "react";

type Widgets = {
  createTweet(
    id: string,
    target: HTMLElement,
    options: { theme: string; dnt: boolean; conversation: "none" },
  ): Promise<HTMLElement | undefined>;
};

let widgets: Promise<Widgets> | undefined;

function loadWidgets() {
  return (widgets ??= new Promise<Widgets>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://platform.twitter.com/widgets.js";
    script.async = true;
    script.onload = () => {
      const { twttr } = window as Window & { twttr?: { widgets: Widgets } };
      if (twttr?.widgets) resolve(twttr.widgets);
      else reject(new Error("X widgets unavailable"));
    };
    script.onerror = reject;
    document.head.append(script);
  }));
}

export function TweetEmbed({
  id,
  children,
  enabled,
}: {
  id: string;
  children: ReactNode;
  enabled: boolean;
}) {
  const { resolvedTheme } = useTheme();
  const container = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const element = container.current;
    if (!enabled || !element || !resolvedTheme) return;

    // Give each render its own target so a late response cannot replace a newer theme.
    const target = document.createElement("div");
    element.append(target);
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        observer.disconnect();
        loadWidgets()
          .then((api) => {
            if (target.isConnected) {
              return api.createTweet(id, target, {
                theme: resolvedTheme,
                dnt: true,
                conversation: "none",
              });
            }
          })
          .then((tweet) => {
            if (target.isConnected && tweet) setReady(true);
          })
          .catch(() => {
            // Keep the server-rendered link when a content blocker disables X.
          });
      },
      { rootMargin: "400px 0px" },
    );
    observer.observe(element);
    return () => {
      observer.disconnect();
      target.remove();
      setReady(false);
    };
  }, [enabled, id, resolvedTheme]);

  return (
    <div className="relative">
      <div
        ref={container}
        className={ready ? "[&_iframe]:rounded-xl" : "invisible absolute inset-0 overflow-hidden"}
      />
      {!ready && children}
    </div>
  );
}
