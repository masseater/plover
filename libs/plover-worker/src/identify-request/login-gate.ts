import { pagePath } from "@r_masseater/plover-model/app-definition";
import {
  authPath,
  logsPath,
  metricsPath,
  reportsPath,
  tracesPath,
} from "@r_masseater/plover-model/framework-paths";
import { Effect, Option, pipe } from "effect";

import { base } from "#/remotes/index.ts";
import { loginServer } from "#/serve-login/index.ts";

import type { LoginGate } from "./private-gate.ts";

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
  pipe(
    Option.zipWith(page, loginServer, (route, server) =>
      server.bound.pipe(
        Effect.map((bound) => ({ page: pagePath(base)(route), open: OPEN, bound })),
      ),
    ),
    Effect.transposeOption,
  );
