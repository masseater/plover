import { Router } from "@effect/ui";
import { hydrateSite } from "@masseater.dev/effect-ui/site-client";
import { Effect } from "effect";

import { AppRoute } from "#/shared/config/index.ts";

import { App } from "./app.ts";

Effect.runFork(hydrateSite({ app: App, routes: AppRoute, props: Router.props(AppRoute) }));
