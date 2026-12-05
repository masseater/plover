import { HtmlServer } from "@effect/ui/html";
import { layerHttp } from "@effect/ui/html/HtmlServerHttp";
import { Array as Arr, Layer, Option, Predicate, pipe } from "effect";
import type { HttpRouter } from "effect/http";

import type { ReactiveServices } from "#/shared/atom/index.ts";
import { apps, template } from "#/shared/implementations/index.ts";
import type { AnyApp, Remote } from "#/shared/model/index.ts";
import { base } from "#/shared/remotes/index.ts";

import { problemAnswersLayer } from "./problem-answers.ts";

const FAILED = 500;
const MISSING = 404;
const OK = 200;

type ShellModel = Readonly<{ failed: boolean }>;

const statusOf =
  (catchAll: string | undefined) =>
  (route: Readonly<{ _tag: string }>, model: ShellModel | undefined): number => {
    const failed = pipe(
      Option.fromUndefinedOr(model),
      Option.match({ onNone: () => true, onSome: (shown) => shown.failed }),
    );
    if (failed) {
      return FAILED;
    }
    const missing = pipe(
      Option.fromUndefinedOr(catchAll),
      Option.exists((tag) => Predicate.isTagged(route, tag)),
    );
    if (missing) {
      return MISSING;
    }
    return OK;
  };

const pageOf = ({
  root,
  routes,
}: AnyApp): Layer.Layer<never, never, Remote | ReactiveServices | HttpRouter.HttpRouter> =>
  layerHttp(root, {
    routes,
    base,
    document: (rendered) => HtmlServer.document(template, rendered),
    status: statusOf(routes.catchAll),
  });

/** @internal */
export const pagesLayer: Layer.Layer<
  never,
  never,
  Remote | ReactiveServices | HttpRouter.HttpRouter
> = Layer.mergeAll(problemAnswersLayer, ...pipe(apps, Arr.map(pageOf)));
