import "server-only";

/** Shared secret EVOGOVCON signs feed requests with (min. 32 chars). */
export function getFeedSecret(): string | null {
  return (
    process.env.EVOGOVCON_FEED_SECRET?.trim() ||
    process.env.ECOSYSTEM_SHARED_HMAC_SECRET?.trim() ||
    null
  );
}

export function isFeedConfigured(): boolean {
  return (getFeedSecret()?.length ?? 0) >= 32;
}

/** When true, new feed items publish immediately; otherwise they wait for admin approval. */
export function isFeedAutoPublish(): boolean {
  return (process.env.EVOGOVCON_FEED_AUTO_PUBLISH || "").toLowerCase() === "true";
}
