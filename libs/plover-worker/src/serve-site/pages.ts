import type { App, Remote } from "@r_masseater/plover-model/app-definition";
import type { ReactiveServices } from "@r_masseater/plover-model/atom";
import { Array as Arr, Effect, Layer, Option, pipe } from "effect";
import type { HttpRouter } from "effect/http";
import type { HtmlServer } from "effect/ui/html";
import { layerHttp } from "effect/ui/html/HtmlServerHttp";

import { apps } from "#/implementations/index.ts";
import { base } from "#/remotes/index.ts";

import { documentOf } from "./page-document.ts";
import type { ShellModel } from "./page-document.ts";
import { requestLayers } from "./request-layers.ts";

/** @hime5 plover.pages.failed */
const FAILED = 500;

/** @hime5 plover.pages.missing */
const MISSING = 404;

/** @hime5 plover.pages.ok */
const OK = 200;

/** @hime5 plover.pages.first-bytes */
const FIRST_BYTES = "100 millis";

/** @hime5 plover.pages.last-bytes */
const LAST_BYTES = "10 seconds";

const statusOf =
  (missing: App["missing"]) =>
  (route: Readonly<{ _tag: string }>, { model }: HtmlServer.Rendered<ShellModel>): number => {
    const failed = pipe(
      Option.fromUndefinedOr(model),
      Option.match({ onNone: () => true, onSome: (shown) => shown.failed }),
    );
    if (failed) {
      return FAILED;
    }
    if (missing(route)) {
      return MISSING;
    }
    return OK;
  };

const pageOf = (
  app: App,
): Layer.Layer<never, never, Remote | ReactiveServices | HttpRouter.HttpRouter> => {
  const served = layerHttp(app.root, {
    routes: app.routes,
    base,
    budget: FIRST_BYTES,
    deadline: LAST_BYTES,
    document: documentOf(app),
    status: statusOf(app.missing),
  });
  return app.everyPage.pipe(Effect.as(served), Layer.unwrap);
};

/**
 * @hime5 plover.pages.pages-layer
 * @internal
 */
export const pagesLayer: Layer.Layer<
  never,
  never,
  Remote | ReactiveServices | HttpRouter.HttpRouter
> = Layer.mergeAll(requestLayers, ...pipe(apps, Arr.map(pageOf)));
