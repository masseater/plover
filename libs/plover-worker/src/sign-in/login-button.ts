import { Schema } from "effect";
import { Component } from "effect/ui";
import { Html } from "effect/ui/html";

import { RunLogin, runLoginLayer } from "./login-commands.ts";
import { ButtonAction, ButtonMessage, LoginModel, settled } from "./login-message.ts";
import { buttonTextOf, loginMessages } from "./login-text.ts";

const LoginButtonNoDeps = Html.component({
  name: "LoginButton",
  props: Schema.Struct({ action: ButtonAction }),
  model: LoginModel,
  message: ButtonMessage,
}).make({
  init: () => ({ status: "idle" }),
  update: {
    Clicked: (step) => {
      if (step.model.status === "pending") {
        return step;
      }
      return step
        .evolve({ status: "pending" })
        .run(RunLogin.make({ action: step.props.action, email: "" }));
    },
    Succeeded: settled("done"),
    Failed: settled("failed"),
  },
  view: (html, model) => {
    const { label, done } = buttonTextOf(html.props.action);
    return html.div
      .attr("data-plover-login", html.props.action)
      .children(
        html.button.attr("type", "button").on("click", ButtonMessage.Clicked()).children(label),
        model.status === "done" && html.p.attr("role", "status").children(done),
        model.status === "failed" &&
          html.p.attr("role", "alert").children(loginMessages.text("failed")),
      );
  },
});

/** @stability experimental */
export const LoginButton = LoginButtonNoDeps.pipe(
  Component.provide(runLoginLayer, { server: false }),
);
