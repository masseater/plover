import { Effect, Array as Arr, HashMap, Option, Record as Rec, String as Str, pipe } from "effect";

import { cssSelectorOf } from "./css-selector.ts";
import type { Instrument } from "./instrument.ts";

/** @hime5 plover.user-action.clicks */
const CLICKS = HashMap.make(
  ["click 0", "left"],
  ["auxclick 1", "middle"],
  ["contextmenu 2", "right"],
);

/** @hime5 plover.user-action.attribute-prefix */
const ATTRIBUTE_PREFIX = "data-otel-";

const markedAttributes = ({ attributes }: Element): Readonly<Record<string, string>> =>
  pipe(
    [...attributes],
    Arr.filter(({ name }) => Str.startsWith(ATTRIBUTE_PREFIX)(name)),
    Arr.map(({ name, value }) => [Str.slice(ATTRIBUTE_PREFIX.length)(name), value] as const),
    Rec.fromEntries,
  );

/** @internal */
export const userAction: Instrument = ({ emit, signal }) => {
  const clicked = (event: MouseEvent): void => {
    const button = HashMap.get(CLICKS, `${event.type} ${event.button}`);
    const { target } = event;
    if (Option.isNone(button) || !(target instanceof Element) || target.hasAttribute("disabled")) {
      return;
    }
    emit({
      eventName: "browser.user_action.click",
      attributes: {
        "browser.page.x": event.pageX,
        "browser.page.y": event.pageY,
        "browser.tag_name": target.tagName,
        "browser.element.attributes": markedAttributes(target),
        "browser.mouse_event.button": button.value,
        "browser.css_selector": cssSelectorOf(target),
      },
    });
  };
  return Effect.sync(() => {
    const options = { capture: true, signal };
    document.addEventListener("click", clicked, options);
    document.addEventListener("auxclick", clicked, options);
    document.addEventListener("contextmenu", clicked, options);
  });
};
