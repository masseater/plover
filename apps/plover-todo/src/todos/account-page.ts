import { plain } from "@masseater.dev/plover";
import { LoginButton } from "@masseater.dev/plover/login";
import { Heading, Main } from "@masseater.dev/plover/ui";
import { Schema } from "effect";

import { messages } from "#/messages.ts";

/** @stability experimental */
export const AccountPage = plain("AccountPage", Schema.Struct({}), (html) =>
  Main(html).children(
    Heading(html, { level: 1 }).attr("id", "account").children(messages.text("account")),
    LoginButton(html, { key: "add", props: { action: "add-passkey" } }),
    LoginButton(html, { key: "out", props: { action: "sign-out" } }),
  ),
);
