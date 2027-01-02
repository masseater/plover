import { fileURLToPath } from "node:url";

import { String as Str } from "effect";

/** @internal */
export const viteId = (file: string): string => Str.replaceAll("\\", "/")(file);

/** @internal */
export const moduleId = (url: string): string => viteId(fileURLToPath(url));
