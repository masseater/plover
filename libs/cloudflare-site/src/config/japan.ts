/** @hime5 cloudflare-site.japan.japan-placement */
export const JAPAN_PLACEMENT = { region: "aws:ap-northeast-1" } as const;

export const japanPlacement = (): typeof JAPAN_PLACEMENT => JAPAN_PLACEMENT;

/** @hime5 cloudflare-site.japan.japan-object */
export const JAPAN_OBJECT = { locationHint: "apac-ne" } as const;

export const japanObject = (): typeof JAPAN_OBJECT => JAPAN_OBJECT;

/** @hime5 cloudflare-site.japan.japan-generation */
export const JAPAN_GENERATION = "#1";

export const japanGeneration = (): typeof JAPAN_GENERATION => JAPAN_GENERATION;

/** @hime5 cloudflare-site.japan.japan-database-hint */
export const JAPAN_DATABASE_HINT = "apac";

export const japanDatabaseHint = (): typeof JAPAN_DATABASE_HINT => JAPAN_DATABASE_HINT;

/** @hime5 cloudflare-site.japan.japan-bucket-hint */
export const JAPAN_BUCKET_HINT = "apac";

export const japanBucketHint = (): typeof JAPAN_BUCKET_HINT => JAPAN_BUCKET_HINT;
