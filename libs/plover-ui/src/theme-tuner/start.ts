import type { FrameServices } from "@r_masseater/plover-model/app-definition";
import type { ShownLocale } from "@r_masseater/plover-model/i18n";
import { setBrowserLocale } from "@r_masseater/plover-model/i18n";
import { flow, Effect, Layer, Option, Schema, String as Str, pipe } from "effect";
import type { Fiber } from "effect";
import { Router } from "effect/ui";
import { BrowserHost } from "effect/ui/html";

import { frameServices } from "#/app-frame/index.ts";
import { Setup } from "#/tuner-setup/index.ts";

import { SpecimenPage, SwatchesPage } from "./pages.ts";
import { ThemeTuner } from "./tuner.ts";

/** @hime5 plover.theme-tuner.setup-id */
const SETUP_ID = "plover-tuner-setup";

/** @hime5 plover.theme-tuner.root-id */
const ROOT_ID = "plover-tuner";

/** @hime5 plover.theme-tuner.japanese */
const JAPANESE = "ja";

/** @hime5 plover.theme-tuner.english */
const ENGLISH = "en";

const decodeSetup = Schema.decodeUnknownEffect(Schema.fromJsonString(Setup));

const launched = <Failure>(
  mounted: Layer.Layer<never, Failure, FrameServices>,
): Effect.Effect<never, Failure> => mounted.pipe(Layer.provide(frameServices), Layer.launch);

/** @hime5 plover.theme-tuner.stays-on-page */
const staysOnPage = Router.PatchSearch.toLayer(() => Effect.succeed("blocked"));

const tunerIn = (container: Element): Effect.Effect<void, Schema.SchemaError> =>
  pipe(
    Option.fromNullOr(container.ownerDocument.querySelector(`#${SETUP_ID}`)),
    Option.flatMap((element) => Option.fromNullOr(element.textContent)),
    Option.getOrElse(() => ""),
    decodeSetup,
    Effect.flatMap((setup) => launched(BrowserHost.mount(ThemeTuner, setup, container))),
  );

const mountedIn = (container: Element, page: string): Effect.Effect<void, Schema.SchemaError> => {
  if (page === "specimen") {
    return BrowserHost.mount(SpecimenPage, {}, container).pipe(
      Layer.provide(staysOnPage),
      launched,
    );
  }
  if (page === "swatches") {
    return launched(BrowserHost.mount(SwatchesPage, {}, container));
  }
  return tunerIn(container);
};

const localeOf = (language: string): ShownLocale => {
  if (pipe(language, Str.startsWith(JAPANESE))) {
    return JAPANESE;
  }
  return ENGLISH;
};

/** @hime5 plover.theme-tuner.started */
const started = Effect.suspend(() => {
  const page = document.body.dataset["page"] ?? "tuner";
  const root = Option.fromNullOr(document.querySelector(`#${ROOT_ID}`));
  return setBrowserLocale(localeOf(navigator.language)).pipe(
    Effect.andThen(
      Option.match(root, {
        onNone: () => Effect.void,
        onSome: (container) => mountedIn(container, page),
      }),
    ),
  );
});

/** @stability experimental */
export const startThemeTuner: () => Fiber.Fiber<void, Schema.SchemaError> = flow(
  () => started,
  Effect.runFork,
);
