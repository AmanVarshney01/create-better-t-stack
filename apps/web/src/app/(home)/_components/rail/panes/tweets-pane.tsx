import { useHydrated } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";
import { EmbeddedTweet } from "react-tweet";
import tweets from "virtual:curated-tweets";

import { ItemLabel } from "./media";
import { TweetEmbed } from "./tweet-embed";

export default function TweetsPane() {
  // react-tweet formats dates in the visitor's time zone.
  const hydrated = useHydrated();
  if (!tweets.length) {
    return (
      <a
        href="https://x.com/search?q=better-t-stack"
        target="_blank"
        rel="noopener noreferrer"
        className="builder-focus-ring inline-flex items-center gap-1 text-sm text-primary"
      >
        Find Better T Stack on X <ArrowUpRight className="size-4" aria-hidden="true" />
      </a>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      {tweets.map(({ tweet, tweetId, author, handle, date, text, hasMedia }, index) => (
        <article key={tweetId}>
          <ItemLabel label={`tweet ${String(index + 1).padStart(3, "0")}`} />
          {tweet && hydrated ? (
            <EmbeddedTweet
              tweet={tweet}
              components={{
                AvatarImg: (props) => <img {...props} alt={props.alt ?? ""} loading="lazy" />,
                MediaImg: (props) => <img {...props} alt={props.alt ?? ""} loading="lazy" />,
              }}
            />
          ) : (
            <TweetEmbed id={tweetId} enabled={!tweet}>
              <a
                href={`https://x.com/${handle}/status/${tweetId}`}
                target="_blank"
                rel="noopener noreferrer"
                className="builder-focus-ring group block space-y-3 rounded-[4px] border p-4 transition-colors hover:border-primary/60"
              >
                <div className="flex items-center gap-2">
                  <span className="truncate text-sm font-medium">{author}</span>
                  <span className="truncate font-mono text-xs text-fd-muted-foreground">
                    @{handle}
                  </span>
                </div>
                {text && (
                  <blockquote
                    dir="auto"
                    className="whitespace-pre-wrap text-sm leading-relaxed [overflow-wrap:anywhere]"
                  >
                    {text}
                  </blockquote>
                )}
                <div className="flex items-center justify-between font-mono text-[11px] text-fd-muted-foreground">
                  <span>{date}</span>
                  <span className="flex items-center gap-1 group-hover:text-primary">
                    {hasMedia ? "View media on X" : "View on X"}{" "}
                    <ArrowUpRight className="size-3.5" aria-hidden="true" />
                  </span>
                </div>
              </a>
            </TweetEmbed>
          )}
        </article>
      ))}
    </div>
  );
}
