import { Schema } from "effect";
import { Component } from "effect/ui";
import { Html } from "effect/ui/html";

import { RunLogin, runLoginLayer } from "./login-commands.ts";
import { LoginLanguage, LinkMessage, LoginModel, settled } from "./login-message.ts";
import { textOf } from "./login-text.ts";

const MagicLinkLoginNoDeps = Html.component({
  name: "MagicLinkLogin",
  props: Schema.Struct({ lang: LoginLanguage }),
  model: LoginModel,
  message: LinkMessage,
}).make({
  init: () => ({ status: "idle" }),
  update: {
    SubmittedEmail: (step, { email }) =>
      step.evolve({ status: "pending" }).run(RunLogin.make({ action: "link", email })),
    Succeeded: settled("done"),
    Failed: settled("failed"),
  },
  view: (html, model) => {
    const text = textOf(html.props.lang);
    return html.form
      .attr("data-plover-login", "link")
      .on("submit", ({ fields }) => LinkMessage.SubmittedEmail({ email: fields["email"] ?? "" }))
      .children(
        html.label.children(
          text.email,
          html.input
            .attr("type", "email")
            .attr("name", "email")
            .attr("autocomplete", "email")
            .attr("required", ""),
        ),
        html.button.attr("type", "submit").children(text.send),
        model.status === "done" && html.p.attr("role", "status").children(text.sent),
        model.status === "failed" && html.p.attr("role", "alert").children(text.failed),
      );
  },
});

/** @stability experimental */
export const MagicLinkLogin = MagicLinkLoginNoDeps.pipe(
  Component.provide(runLoginLayer, { server: false }),
);
