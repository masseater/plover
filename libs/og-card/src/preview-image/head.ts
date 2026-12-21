import { Array as Arr, pipe } from "effect";

import { OG_IMAGE } from "#/config/index.ts";

/** @hime5 og-card.head.meta */
export type Meta = Readonly<Record<string, string>>;

/** @hime5 og-card.head.preview-image */
export type PreviewImage = Readonly<{ siteUrl: string; alt: string }>;

export const ogImageMeta = ({ siteUrl, alt }: PreviewImage): Meta[] => [
  { property: "og:image", content: `${siteUrl}${OG_IMAGE.path}` },
  { property: "og:image:type", content: OG_IMAGE.type },
  { property: "og:image:width", content: `${OG_IMAGE.width}` },
  { property: "og:image:height", content: `${OG_IMAGE.height}` },
  { property: "og:image:alt", content: alt },
  { name: "twitter:card", content: "summary_large_image" },
  { name: "twitter:image:alt", content: alt },
];

/** @hime5 og-card.head.meta-tag */
export type MetaTag = Readonly<{ tag: "meta"; attrs: Meta; injectTo: "head" }>;

export const ogImageTags = (image: PreviewImage): MetaTag[] =>
  pipe(
    ogImageMeta(image),
    Arr.map((attrs) => ({ tag: "meta" as const, attrs, injectTo: "head" as const })),
  );
