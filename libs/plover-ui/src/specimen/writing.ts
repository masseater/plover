import {
  submitKeySchema,
  plainText,
  textInputEvents,
  tokenInputEvents,
  tokenPut,
  triggerMenuEvents,
} from "@r_masseater/dorvelin";
import { verbatim } from "@r_masseater/plover-model/i18n";
import { Function, Array as Arr, pipe } from "effect";

import { PasswordInput, TextInput, TokenInput, TriggerMenu } from "#/draw-parts/index.ts";

import { set } from "./part-state.ts";
import type { Drawing } from "./part-state.ts";

/** @hime5 plover.specimen.mentioned */
const MENTIONED = [
  { value: "ada", label: "Ada" },
  { value: "bob", label: "Bob" },
] as const;

const note: Drawing = (html, state) =>
  TextInput(html, {
    props: { value: state.note, submitKey: submitKeySchema().enums.enter },
    onEmit: (event) =>
      textInputEvents().matchOrElse(
        event,
        { Updated: ({ value }) => set({ note: value }) },
        Function.constUndefined,
      ),
    view: ({ input, clear }) => {
      const emptying = clear(html.button.children(verbatim("Clear")));
      return html.div.children(input(html.input).attr("aria-label", verbatim("Note")), emptying);
    },
  });

const password: Drawing = (html, state) =>
  PasswordInput(html, {
    props: { value: state.password },
    onEmit: { Updated: ({ value }) => set({ password: value }) },
    view: ({ input, toggle }) =>
      html.div.children(
        input(html.input).attr("aria-label", verbatim("Password")),
        toggle(html.button).children(verbatim("Show")),
      ),
  });

const reply: Drawing = (html, state) =>
  TokenInput(html, {
    props: { value: state.reply, label: "Reply", placeholder: "Type @ to name someone" },
    onEmit: (event) =>
      tokenInputEvents().match(event, {
        Changed: ({ value }) => set({ reply: value }),
        Submitted: ({ value }) => set({ note: plainText(value), reply: [] }),
      }),
    view: (written) =>
      TriggerMenu(html, {
        props: { sources: [{ mark: "@", items: MENTIONED }], label: "People" },
        onEmit: (event) =>
          triggerMenuEvents().matchOrElse(
            event,
            {
              Picked: ({ value, at }) => {
                const token = { value, label: value, kind: "person" };
                return set({ reply: tokenPut(state.reply, at, token) });
              },
            },
            Function.constUndefined,
          ),
        view: (menu) => {
          const items = pipe(
            menu.items,
            Arr.map(({ value, label }) => menu.item(html.div, value).children(verbatim(label))),
          );
          return html.div.children(
            menu.field(written.field(html.div)),
            menu.positioner(html.div).children(menu.list(html.div).children(items)),
          );
        },
      }),
  });

/**
 * @hime5 plover.specimen.writing
 * @internal
 */
export const WRITING = { note, password, reply } as const;
