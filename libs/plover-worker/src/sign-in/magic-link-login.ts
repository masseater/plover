import { Component } from "effect/ui";
import { Html } from "effect/ui/html";

import { RunLogin, runLoginLayer } from "./login-commands.ts";
import { LinkMessage, LoginModel, settled } from "./login-message.ts";
import { loginMessages } from "./login-text.ts";

const MagicLinkLoginNoDeps = Html.component({
  name: "MagicLinkLogin",
  model: LoginModel,
  message: LinkMessage,
}).make({
  init: () => ({ status: "idle" }),
  update: {
    SubmittedEmail: (step, { email }) => {
      if (step.model.status === "pending") {
        return step;
      }
      return step.evolve({ status: "pending" }).run(RunLogin.make({ action: "link", email }));
    },
    Succeeded: settled("done"),
    Failed: settled("failed"),
  },
  view: (html, model) => {
    const { text } = loginMessages;
    return html.form
      .attr("data-plover-login", "link")
      .on("submit", ({ fields }) => LinkMessage.SubmittedEmail({ email: fields["email"] ?? "" }))
      .children(
        html.label.children(
          text("email"),
          html.input
            .attr("type", "email")
            .attr("name", "email")
            .attr("autocomplete", "email")
            .attr("required", ""),
        ),
        html.button.attr("type", "submit").children(text("send")),
        model.status === "done" && html.p.attr("role", "status").children(text("sent")),
        model.status === "failed" && html.p.attr("role", "alert").children(text("failed")),
      );
  },
});

/** @stability experimental */
export const MagicLinkLogin = MagicLinkLoginNoDeps.pipe(
  Component.provide(runLoginLayer, { server: false }),
);
