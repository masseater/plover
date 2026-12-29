import {
  authPath,
  logsPath,
  metricsPath,
  reportsPath,
  tracesPath,
} from "@r_masseater/plover-model/config/index.ts";
import { Effect, Option, pipe } from "effect";

import { base } from "#/remotes/index.ts";

import { loginSettings } from "./login-auth.ts";
import type { LoginGate } from "./private-gate.ts";
import { pathOf } from "./sign-in-page.ts";

/** @hime5 plover.login-gate.open */
const OPEN = [
  `${authPath(base)}/`,
  tracesPath(base),
  logsPath(base),
  metricsPath(base),
  reportsPath(base),
];

/** @internal */
export const loginGate = (page: Option.Option<string>): Effect.Effect<Option.Option<LoginGate>> =>
  loginSettings.pipe(
    Effect.map((settings) =>
      pipe(
        page,
        Option.map((route) => ({
          page: pathOf(route),
          open: OPEN,
          bound: Option.isSome(settings),
        })),
      ),
    ),
  );
