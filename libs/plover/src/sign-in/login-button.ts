import { Schema } from "effect";
import { Component } from "effect/ui";
import { Html } from "effect/ui/html";

import { RunLogin, runLoginLayer } from "./login-commands.ts";
import {
  ButtonAction,
  LoginLanguage,
  ButtonMessage,
  LoginModel,
  settled,
} from "./login-message.ts";
import { textOf } from "./login-text.ts";

const LoginButtonNoDeps = Html.component({
  name: "LoginButton",
  props: Schema.Struct({ action: ButtonAction, lang: LoginLanguage }),
  model: LoginModel,
  message: ButtonMessage,
}).make({
  init: () => ({ status: "idle" }),
  update: {
    Clicked: (step) =>
      step
        .evolve({ status: "pending" })
        .run(RunLogin.make({ action: step.props.action, email: "" })),
    Succeeded: settled("done"),
    Failed: settled("failed"),
  },
  view: (html, model) => {
    const text = textOf(html.props.lang);
    const { label, done } = text.buttons[html.props.action];
    return html.div
      .attr("data-plover-login", html.props.action)
      .children(
        html.button.attr("type", "button").on("click", ButtonMessage.Clicked()).children(label),
        model.status === "done" && html.p.attr("role", "status").children(done),
        model.status === "failed" && html.p.attr("role", "alert").children(text.failed),
      );
  },
});

/** @stability experimental */
export const LoginButton = LoginButtonNoDeps.pipe(
  Component.provide(runLoginLayer, { server: false }),
);
