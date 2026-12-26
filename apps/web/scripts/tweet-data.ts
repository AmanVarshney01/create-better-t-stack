import type { MediaDetails, Tweet } from "react-tweet/api";
import { z } from "zod";

const id = z.string().regex(/^\d{1,40}$/);
const handle = z.string().regex(/^\w+$/);
const image = z.url({ protocol: /^https$/, hostname: /^pbs\.twimg\.com$/ });
const clip = z.url({ protocol: /^https$/, hostname: /^video\.twimg\.com$/ });
const attachment = z
  .object({
    width: z.number().positive(),
    height: z.number().positive(),
    altText: z.string().nullish(),
  })
  .and(
    z.discriminatedUnion("type", [
      z.object({ type: z.literal("photo"), url: image }),
      z.object({ type: z.enum(["video", "gif"]), url: clip, thumbnail_url: image }),
    ]),
  );

const post = z.object({
  id,
  text: z.string(),
  lang: z.string().nullish(),
  created_timestamp: z.number(),
  likes: z.number(),
  replies: z.number(),
  retweets: z.number(),
  replying_to: handle.nullish(),
  replying_to_status: id.nullish(),
  author: z.object({
    id,
    name: z.string(),
    screen_name: handle,
    avatar_url: image,
    verification: z.object({ verified: z.boolean(), type: z.string().nullish() }).nullish(),
  }),
  media: z.object({ all: z.array(attachment).optional() }).nullish(),
  possibly_sensitive: z.literal(false).optional(),
});
const response = z.object({ tweet: post.extend({ quote: post.nullish() }) });

function mediaDetails(item: z.infer<typeof attachment>, url: string): MediaDetails {
  const { width, height } = item;
  const size = { w: width, h: height, resize: "fit" };
  const common = {
    display_url: url,
    expanded_url: url,
    url,
    indices: [0, 0] as [number, number],
    original_info: { width, height, focus_rects: [] },
    sizes: { large: size, medium: size, small: size, thumb: size },
    ext_media_availability: { status: "Available" },
    ext_media_color: { palette: [] },
  };
  if (item.type === "photo")
    return {
      ...common,
      type: "photo",
      media_url_https: item.url,
      ext_alt_text: item.altText ?? undefined,
    };
  return {
    ...common,
    type: item.type === "gif" ? "animated_gif" : "video",
    media_url_https: item.thumbnail_url,
    video_info: {
      aspect_ratio: [width, height],
      variants: [{ content_type: "video/mp4", url: item.url }],
    },
  };
}

function toTweet(data: z.infer<typeof post>): Tweet {
  const { author, id } = data;
  const business = author.verification?.type === "organization";
  // react-tweet renders text entities as HTML, including those in quoted posts.
  const text = data.text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  const url = `https://x.com/${author.screen_name}/status/${id}`;
  return {
    __typename: "Tweet",
    id_str: id,
    text,
    lang: data.lang ?? "und",
    created_at: new Date(data.created_timestamp * 1000).toISOString(),
    display_text_range: [0, Array.from(text).length],
    favorite_count: data.likes,
    conversation_count: data.replies,
    news_action_type: "conversation",
    user: {
      id_str: author.id,
      name: author.name,
      screen_name: author.screen_name,
      profile_image_url_https: author.avatar_url,
      // oxlint-disable-next-line anti-slop/no-shape-in-symbol-names -- Required by react-tweet.
      profile_image_shape: business ? "Square" : "Circle",
      verified: author.verification?.verified ?? false,
      verified_type: business ? "Business" : undefined,
      is_blue_verified: !business && !!author.verification?.verified,
    },
    in_reply_to_screen_name: data.replying_to ?? undefined,
    in_reply_to_status_id_str: data.replying_to_status ?? undefined,
    mediaDetails: data.media?.all?.map((item) => mediaDetails(item, url)),
    isEdited: false,
    isStaleEdit: false,
    edit_control: {
      edit_tweet_ids: [id],
      editable_until_msecs: "0",
      is_edit_eligible: false,
      edits_remaining: "0",
    },
  };
}

export async function fetchRichTweet(tweetId: string) {
  const request = () =>
    fetch(`https://api.fxtwitter.com/status/${tweetId}`, {
      signal: AbortSignal.timeout(15_000),
    });
  let res = await request().catch(() => null);
  if (!res || res.status >= 500) res = await request();
  if (!res.ok) throw new Error(`FxTwitter HTTP ${res.status}`);
  const { tweet } = response.parse(await res.json());
  if (tweet.id !== tweetId) throw new Error("Unexpected tweet ID");
  const result = toTweet(tweet);
  const quote = tweet.quote;
  if (quote) {
    result.quoted_tweet = {
      ...toTweet(quote),
      reply_count: quote.replies,
      retweet_count: quote.retweets,
      self_thread: { id_str: quote.id },
    };
  }
  return result;
}
