import { Boolean as Bool, Predicate, Redacted, Schema, String as Str, pipe } from "effect";
import { Mount, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { behavior } from "#/behaviors/index.ts";
import { locksOf } from "#/describe-choices/index.ts";
import { describePart, sets } from "#/describe-part/index.ts";
import { flag, said, truth } from "#/flag.ts";

/** @hime5 dorvelin.password-input.secret-text */
const SecretText = Schema.Redacted(Schema.String);

/**
 * @hime5 dorvelin.password-input.props
 * @stability experimental
 */
export const PasswordInputProps = Schema.Struct({
  value: SecretText,
  autocomplete: Schema.optional(Schema.Literals(["current-password", "new-password", "off"])),
  showLabel: Schema.optional(Schema.String),
  disabled: Schema.optional(Schema.Boolean),
  readOnly: Schema.optional(Schema.Boolean),
  required: Schema.optional(Schema.Boolean),
  invalid: Schema.optional(Schema.Boolean),
});

/**
 * @hime5 dorvelin.password-input.events
 * @stability experimental
 */
export const PasswordInputEvents = UiSchema.TaggedEnum({ Updated: { value: SecretText } });

/** @stability experimental */
export const passwordInputEvents = (): typeof PasswordInputEvents => PasswordInputEvents;

/** @hime5 dorvelin.password-input.message */
const PasswordMessage = UiSchema.TaggedEnum({
  Typed: { value: SecretText },
  Toggled: {},
  FoundCaps: { on: Schema.Boolean },
});

/** @hime5 dorvelin.password-input.watch-caps */
const WatchCaps = behavior<boolean>()("DorvelinWatchCaps", {}, ({ node, signal, tell }) => {
  const told = { on: false };
  const read = (event: KeyboardEvent | PointerEvent): void => {
    if (!Predicate.isFunction(event.getModifierState)) {
      return;
    }
    const on = event.getModifierState("CapsLock");
    if (on !== told.on) {
      told.on = on;
      tell(on);
    }
  };
  node.addEventListener("keydown", read, { signal });
  node.addEventListener("keyup", read, { signal });
  node.addEventListener("pointerdown", read, { signal });
});

/** @hime5 dorvelin.password-input.headless */
const Headless = Html.component({
  name: "PasswordInput",
  props: PasswordInputProps,
  model: Schema.Struct({ shown: Schema.Boolean, caps: Schema.Boolean }),
  message: PasswordMessage,
  events: PasswordInputEvents,
  restore: false,
}).make({
  init: () => ({ shown: false, caps: false }),
  update: {
    Typed: (step, { value }) => step.emit(PasswordInputEvents.Updated({ value })),
    Toggled: (step) => step.evolve({ shown: !step.model.shown }),
    FoundCaps: (step, { on }) => step.evolve({ caps: on }),
  },
  parts: (part, { shown, caps }) => {
    const { value, disabled = false, readOnly, required, invalid, showLabel } = part.props;
    const { autocomplete = "current-password" } = part.props;
    const text = Redacted.value(value);
    const watching = pipe(
      WatchCaps({}),
      Mount.map((on) => PasswordMessage.FoundCaps({ on })),
    );
    return {
      shown,
      caps,
      filled: Str.isNonEmpty(text),
      input: part.part("input", (element) =>
        element
          .attrs({
            type: Bool.match(shown, { onFalse: () => "password", onTrue: () => "text" }),
            autocomplete,
            autocapitalize: "none",
            spellcheck: truth(false),
            readonly: flag(readOnly),
            required: flag(required),
            "aria-invalid": said(invalid),
            "data-caps-lock": flag(caps),
          })
          .disabled(disabled)
          .value(text)
          .on("input", (typed) => PasswordMessage.Typed({ value: Redacted.make(typed.value) }))
          .onMount(watching),
      ),
      toggle: part.part("button", (element) =>
        element
          .attrs({
            type: "button",
            "aria-label": showLabel ?? "Show password",
            "aria-pressed": truth(shown),
          })
          .disabled(disabled)
          .on("click", PasswordMessage.Toggled()),
      ),
    };
  },
});

/** @stability experimental */
export const PasswordInput = describePart(Headless, {
  kind: "password-input",
  anchors: ["input"],
  face: (props) => ({ ...locksOf(props), value: props.value, secret: true }),
  actions: {
    set: sets("Enter the password.", Schema.String, (_props, text) =>
      PasswordInputEvents.Updated({ value: Redacted.make(text) }),
    ),
  },
});
