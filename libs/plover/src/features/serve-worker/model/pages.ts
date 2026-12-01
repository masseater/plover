import { HtmlServer } from "@effect/ui/html";
import { layerHttp } from "@effect/ui/html/HtmlServerHttp";
import { Array as Arr, Boolean as Bool, Layer, String as Str, pipe } from "effect";
import type { HttpRouter } from "effect/http";

import type { ReactiveServices } from "#/shared/atom/index.ts";
import { apps, template } from "#/shared/implementations/index.ts";
import type { AnyApp, Remote } from "#/shared/model/index.ts";
import { base } from "#/shared/remotes/index.ts";

const SPECULATION_RULES =
  '<script type="speculationrules">{"prerender":[{"where":{"href_matches":"/*"},"eagerness":"moderate"}]}</script></head>';

const HEAD_END = "</head>";

const templateOf = (published: boolean): string =>
  Bool.match(published, {
    onTrue: () => Str.replace(HEAD_END, SPECULATION_RULES)(template),
    onFalse: () => template,
  });

const pageOf = ({
  root,
  routes,
  published = false,
}: AnyApp): Layer.Layer<never, never, Remote | ReactiveServices | HttpRouter.HttpRouter> =>
  layerHttp(root, {
    routes,
    base,
    document: (rendered) => HtmlServer.document(templateOf(published), rendered),
  });

/** @internal */
export const pagesLayer: Layer.Layer<
  never,
  never,
  Remote | ReactiveServices | HttpRouter.HttpRouter
> = Layer.mergeAll(Layer.empty, ...pipe(apps, Arr.map(pageOf)));
