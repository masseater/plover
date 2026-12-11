import { exactRegex } from "@rolldown/pluginutils";
import { Array as Arr, Option, String as Str, pipe } from "effect";
import type { Plugin } from "vite-plus";

import { CLIENT } from "./build-app.ts";
import { IMPLEMENTATIONS } from "./load-sources.ts";
import { SERVER_FILE_GLOBS } from "./server-files.ts";

/** @hime5 plover.client-guard.forbidden-prefixes */
const FORBIDDEN_PREFIXES = ["alchemy/", "@alchemy.run/", "cloudflare:"] as const;

/** @hime5 plover.client-guard.forbidden-exact */
const FORBIDDEN_EXACT = "alchemy";

/** @internal */
export const isForbiddenBrowserSpecifier = (specifier: string): boolean =>
  specifier === FORBIDDEN_EXACT ||
  pipe(
    FORBIDDEN_PREFIXES,
    Arr.some((prefix) => Str.startsWith(prefix)(specifier)),
  );

/** @internal */
export const forbiddenBrowserMessage = (
  specifier: string,
  importer: Option.Option<string>,
): string => {
  const from = Option.match(importer, {
    onNone: () => "",
    onSome: (file) => ` (imported from ${file})`,
  });
  return `${specifier} is a server/IaC module and cannot be imported into the browser build${from}. Keep Alchemy, Cloudflare, and server-only exports out of browser-imported barrels.`;
};

/** @internal */
export const clientResolveError = (
  specifier: string,
  importer: Option.Option<string>,
): Option.Option<string> => {
  if (isForbiddenBrowserSpecifier(specifier)) {
    return Option.some(forbiddenBrowserMessage(specifier, importer));
  }
  return Option.none();
};

/** @internal */
export const clientGuard = (): Plugin => ({
  name: "plover:client-guard",
  enforce: "pre",
  applyToEnvironment: (environment) => environment.name === CLIENT,
  resolveId(source, importer): void {
    const error = clientResolveError(source, Option.fromUndefinedOr(importer));
    if (Option.isSome(error)) {
      this.error(error.value);
    }
  },
  load: {
    filter: { id: [...SERVER_FILE_GLOBS, exactRegex(IMPLEMENTATIONS)] },
    handler(id): never {
      return this.error(`${id} is a server module and cannot be part of the browser build.`);
    },
  },
});
