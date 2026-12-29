import type { App, Remote } from "@r_masseater/plover-model/app-definition";
import type { ReactiveServices } from "@r_masseater/plover-model/atom";
import { Array as Arr, Layer, Option, pipe } from "effect";
import type { HttpRouter } from "effect/http";
import { HtmlServer } from "effect/ui/html";
import { layerHttp } from "effect/ui/html/HtmlServerHttp";

import { apps, template } from "#/implementations/index.ts";
import { base } from "#/remotes/index.ts";

import { requestLayers } from "./request-layers.ts";
import { withThemeColor } from "./theme-color.ts";

/** @hime5 plover.pages.failed */
const FAILED = 500;

/** @hime5 plover.pages.missing */
const MISSING = 404;

/** @hime5 plover.pages.ok */
const OK = 200;

/** @hime5 plover.pages.shell-model */
type ShellModel = Readonly<{ failed: boolean }>;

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

const pageOf = ({
  root,
  routes,
  missing,
  theme,
}: App): Layer.Layer<never, never, Remote | ReactiveServices | HttpRouter.HttpRouter> =>
  layerHttp(root, {
    routes,
    base,
    document: (rendered) => HtmlServer.document(withThemeColor(theme, template), rendered),
    status: statusOf(missing),
  });

/**
 * @hime5 plover.pages.pages-layer
 * @internal
 */
export const pagesLayer: Layer.Layer<
  never,
  never,
  Remote | ReactiveServices | HttpRouter.HttpRouter
> = Layer.mergeAll(requestLayers, ...pipe(apps, Arr.map(pageOf)));
