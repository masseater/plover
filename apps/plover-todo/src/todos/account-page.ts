import { plain } from "@masseater.dev/plover";
import { LoginButton } from "@masseater.dev/plover/login";
import { Schema } from "effect";

import { messages } from "#/messages.ts";

/** @stability experimental */
export const AccountPage = plain("AccountPage", Schema.Struct({}), (html) =>
  html.main.children(
    html.h1.attr("id", "account").children(messages.text("account")),
    LoginButton(html, { key: "add", props: { action: "add-passkey" } }),
    LoginButton(html, { key: "out", props: { action: "sign-out" } }),
  ),
);
