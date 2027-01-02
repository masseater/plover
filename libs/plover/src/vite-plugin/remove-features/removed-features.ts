import { VITE_CONFIG_FILE } from "@r_masseater/glossary";
import { exactRegex } from "@rolldown/pluginutils";
import { Option, Predicate } from "effect";
import type { Plugin } from "vite-plus";

import { moduleId } from "#/app-files/index.ts";
import { BuildError } from "#/build-error/index.ts";
import type { Declared } from "#/declare-site/index.ts";

import type { OptOut } from "./opt-out.ts";

/** @hime5 plover.removed-features.login-server */
const LOGIN_SERVER = moduleId(import.meta.resolve("#/serve-login/index.ts"));

/** @hime5 plover.removed-features.login-parts */
const LOGIN_PARTS = "@r_masseater/plover/login";

/** @hime5 plover.removed-features.without-login */
const WITHOUT_LOGIN =
  'import { Option } from "effect";\nexport const loginServer = Option.none();\n';

/** @internal */
export const removedFeatures = (declared: Declared, optOut: OptOut): readonly Plugin[] => {
  if (Option.isSome(declared) && Predicate.isUndefined(optOut.login)) {
    return [];
  }
  return [
    {
      name: "plover:without-login",
      enforce: "pre",
      sharedDuringBuild: true,
      resolveId: {
        filter: { id: [exactRegex(LOGIN_PARTS)] },
        handler: (_id, importer = VITE_CONFIG_FILE): never => {
          throw BuildError.make({
            message: `${importer} [plover/login/opted-out] This file imports ${LOGIN_PARTS}, but the app goes without login. Remove the import, or remove login from optOut in vite.config.ts.`,
          });
        },
      },
      load: {
        filter: { id: [exactRegex(LOGIN_SERVER)] },
        handler: (): string => WITHOUT_LOGIN,
      },
    },
  ];
};
