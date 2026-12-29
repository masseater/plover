import { Array as Arr, Option, pipe } from "effect";
import type { Html } from "effect/ui/html";
import type { ToastData } from "effect/ui/kit";

import { styled } from "#/mark-element/index.ts";
import type { HtmlElement } from "#/mark-element/index.ts";

type Placing<Msg, Shown, Tag extends Html.ContainerTag> = (
  on: Readonly<{ element: HtmlElement<Msg, Tag>; toast: Shown }>,
) => HtmlElement<Msg, Tag>;

interface ToastParts<Msg, Shown> {
  readonly toasts: readonly Shown[];
  readonly root: Placing<Msg, Shown, "div">;
  readonly title: Placing<Msg, Shown, "p">;
  readonly description: Placing<Msg, Shown, "p">;
  readonly close: Placing<Msg, Shown, "button">;
}

/** @internal */
export const toastCards = <Msg, Shown extends ToastData>(
  html: Html.H<Msg>,
  parts: ToastParts<Msg, Shown>,
  closing: string,
): readonly HtmlElement<Msg, "div">[] => {
  const wordsOf = (
    place: Placing<Msg, Shown, "p">,
    toast: Shown,
    words: Readonly<{ slot: string; text: string | undefined }>,
  ): Option.Option<HtmlElement<Msg, "p">> =>
    pipe(
      Option.fromUndefinedOr(words.text),
      Option.map((text) => place({ element: styled(html.p, words.slot), toast }).children(text)),
    );
  return pipe(
    parts.toasts,
    Arr.map((toast) => {
      const { id, title, description } = toast;
      const words = Arr.getSomes([
        wordsOf(parts.title, toast, { slot: "toast-title", text: title }),
        wordsOf(parts.description, toast, { slot: "toast-description", text: description }),
      ]);
      const close = parts.close({ element: styled(html.button, "toast-close"), toast });
      return parts
        .root({ element: styled(html.div, "toast-root").key(id), toast })
        .children(...words, close.children(closing));
    }),
  );
};
