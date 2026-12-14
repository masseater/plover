import { Array as Arr, Layer, Option, pipe } from "effect";
import type { HttpRouter } from "effect/http";
import { HtmlServer } from "effect/ui/html";
import { layerHttp } from "effect/ui/html/HtmlServerHttp";

import type { ReactiveServices } from "#/atom/index.ts";
import { apps, template } from "#/implementations/index.ts";
import type { AnyApp, Remote } from "#/model/index.ts";
import { base } from "#/remotes/index.ts";

import { localeLayer } from "./locale-negotiation.ts";
import { problemAnswersLayer } from "./problem-answers.ts";

/** @hime5 plover.pages.failed */
const FAILED = 500;

/** @hime5 plover.pages.missing */
const MISSING = 404;

/** @hime5 plover.pages.ok */
const OK = 200;

/** @hime5 plover.pages.shell-model */
type ShellModel = Readonly<{ failed: boolean }>;

const statusOf =
  (missing: AnyApp["missing"]) =>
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
}: AnyApp): Layer.Layer<never, never, Remote | ReactiveServices | HttpRouter.HttpRouter> =>
  layerHttp(root, {
    routes,
    base,
    document: (rendered) => HtmlServer.document(template, rendered),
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
> = Layer.mergeAll(problemAnswersLayer, localeLayer, ...pipe(apps, Arr.map(pageOf)));
