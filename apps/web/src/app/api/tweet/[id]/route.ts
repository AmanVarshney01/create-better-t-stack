import { fetchTweet, TwitterApiError, type Tweet } from "react-tweet/api";
import curatedTweets from "virtual:curated-tweets";
import { z } from "zod";

type TweetEntityArrays = Partial<NonNullable<Tweet["entities"]>>;

const entityWithIndicesSchema = z.object({
  indices: z.tuple([z.number(), z.number()]),
});

type TweetWithEntities = {
  entities?: TweetEntityArrays;
  parent?: TweetWithEntities;
  quoted_tweet?: TweetWithEntities;
};

type RouteContext = {
  params: { id: string };
};

export async function GET(_request: Request, { params }: RouteContext) {
  const { id } = params;

  if (!/^[0-9]{1,40}$/.test(id)) return Response.json({ data: null }, { status: 404 });
  if (Object.hasOwn(curatedTweets, id)) {
    return Response.json({ data: normalizeTweet(curatedTweets[id]!) });
  }

  try {
    const { data, notFound, tombstone } = await fetchTweet(id);

    if (notFound || tombstone || !data) {
      return Response.json({ data: null }, { status: 404 });
    }

    return Response.json({ data: normalizeTweet(data) });
  } catch (error) {
    if (error instanceof TwitterApiError) {
      return Response.json(
        {
          data: null,
          error: error.message,
        },
        { status: error.status },
      );
    }

    console.error("Tweet fetch error:", error);
    return Response.json({ data: null, error: "Failed to fetch tweet" }, { status: 500 });
  }
}

function normalizeTweet<T extends TweetWithEntities>(tweet: T): T {
  return {
    ...tweet,
    entities: normalizeEntities(tweet.entities),
    parent: tweet.parent ? normalizeTweet(tweet.parent) : tweet.parent,
    quoted_tweet: tweet.quoted_tweet ? normalizeTweet(tweet.quoted_tweet) : tweet.quoted_tweet,
  };
}

function normalizeEntities(entities?: TweetEntityArrays): Tweet["entities"] {
  const media = normalizeEntityArray(entities?.media);

  return {
    ...entities,
    hashtags: normalizeEntityArray(entities?.hashtags),
    media: media.length > 0 ? media : undefined,
    symbols: normalizeEntityArray(entities?.symbols),
    urls: normalizeEntityArray(entities?.urls),
    user_mentions: normalizeEntityArray(entities?.user_mentions),
  } as Tweet["entities"];
}

function normalizeEntityArray<T>(entities?: T[]): T[] {
  return entities?.filter((entity) => entityWithIndicesSchema.safeParse(entity).success) ?? [];
}
