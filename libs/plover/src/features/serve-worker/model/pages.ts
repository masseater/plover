import { HtmlServer } from "@effect/ui/html";
import { layerHttp } from "@effect/ui/html/HtmlServerHttp";
import { Array as Arr, Layer, pipe } from "effect";
import type { HttpRouter } from "effect/http";

import type { ReactiveServices } from "#/shared/atom/index.ts";
import { apps, template } from "#/shared/implementations/index.ts";
import type { AnyApp, Remote } from "#/shared/model/index.ts";
import { base } from "#/shared/remotes/index.ts";

const pageOf = ({
  root,
  routes,
}: AnyApp): Layer.Layer<never, never, Remote | ReactiveServices | HttpRouter.HttpRouter> =>
  layerHttp(root, {
    routes,
    base,
    document: (rendered) => HtmlServer.document(template, rendered),
  });

/** @internal */
export const pagesLayer: Layer.Layer<
  never,
  never,
  Remote | ReactiveServices | HttpRouter.HttpRouter
> = Layer.mergeAll(Layer.empty, ...pipe(apps, Arr.map(pageOf)));
