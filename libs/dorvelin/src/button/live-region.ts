import { Effect, Option, Schema, Stream, String as Str, pipe } from "effect";
import { Mount } from "effect/ui";

/** @hime5 dorvelin.live-region.attribute */
const REGION = "data-dorvelin-live";

/** @hime5 dorvelin.live-region.hidden */
const HIDDEN =
  "position:absolute;width:1px;height:1px;margin:-1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap";

const regionIn = (document: Document): Element =>
  pipe(
    Option.fromNullOr(document.querySelector(`[${REGION}]`)),
    Option.getOrElse(() => {
      const region = document.createElement("div");
      region.setAttribute(REGION, "");
      region.setAttribute("role", "status");
      region.setAttribute("aria-live", "polite");
      region.setAttribute("style", HIDDEN);
      document.body.append(region);
      return region;
    }),
  );

/** @internal */
export const Announce = Mount.makeStream(
  "DorvelinAnnounce",
  { args: { text: Schema.String } },
  (node: Element, _first, changes) =>
    pipe(
      changes,
      Stream.changesWith((before, after) => before.text === after.text),
      Stream.tap(({ text }) =>
        Effect.sync(() => {
          const region = regionIn(node.ownerDocument);
          if (Str.isNonEmpty(text)) {
            region.textContent = text;
          }
        }),
      ),
      Stream.drain,
    ),
);
