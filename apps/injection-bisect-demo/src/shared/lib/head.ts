import { Head } from "@effect/ui";
import type { HtmlHead } from "@effect/ui/html";
import { siteHead } from "@masseater.dev/effect-ui";

import { COPY } from "#/shared/config/index.ts";

const SEPARATOR = " | ";

/** @stability experimental */
export const rootHead: readonly HtmlHead.Entry[] = siteHead({ name: COPY.title, extra: [] });

/** @stability experimental */
export const titleHead = (title: string): readonly HtmlHead.Entry[] => [
  Head.title(`${title}${SEPARATOR}${COPY.title}`),
];

/** @stability experimental */
export const siteTitleHead: readonly HtmlHead.Entry[] = [Head.title(COPY.title)];
