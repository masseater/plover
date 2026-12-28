import type { ShownLocale } from "@r_masseater/plover-model/i18n/index.ts";
import { setBrowserLocale } from "@r_masseater/plover-model/i18n/locale.ts";
import type { FrameServices } from "@r_masseater/plover-model/model/index.ts";
import { Effect, Layer, Option, Schema, String as Str, pipe } from "effect";
import { BrowserHost } from "effect/ui/html";

import { frameServices } from "#/design-system/index.ts";

import { SpecimenPage, SwatchesPage } from "./pages.ts";
import { Setup } from "./spec.ts";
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

const setupText = (): string =>
  pipe(
    Option.fromNullOr(document.querySelector(`#${SETUP_ID}`)),
    Option.flatMap((element) => Option.fromNullOr(element.textContent)),
    Option.getOrElse(() => ""),
  );

const tunerIn = (container: Element): Effect.Effect<void, Schema.SchemaError> =>
  decodeSetup(setupText()).pipe(
    Effect.flatMap((setup) => launched(BrowserHost.mount(ThemeTuner, setup, container))),
  );

const mountedIn = (container: Element, page: string): Effect.Effect<void, Schema.SchemaError> => {
  if (page === "specimen") {
    return launched(BrowserHost.mount(SpecimenPage, {}, container));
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

/** @stability experimental */
export const startThemeTuner = (): void => {
  setBrowserLocale(localeOf(navigator.language));
  const page = document.body.dataset["page"] ?? "tuner";
  pipe(
    Option.fromNullOr(document.querySelector(`#${ROOT_ID}`)),
    Option.match({
      onNone: () => Effect.void,
      onSome: (container) => mountedIn(container, page),
    }),
    Effect.runFork,
  );
};
