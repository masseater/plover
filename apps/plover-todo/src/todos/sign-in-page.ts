import { plain } from "@masseater.dev/plover";
import { LoginButton, MagicLinkLogin } from "@masseater.dev/plover/login";
import { Heading, Main } from "@masseater.dev/plover/ui";
import { Schema } from "effect";

import { messages } from "#/messages.ts";

/** @stability experimental */
export const SignInPage = plain("SignInPage", Schema.Struct({}), (html) =>
  Main(html).children(
    Heading(html, { level: 1 }).attr("id", "sign-in").children(messages.text("signIn")),
    MagicLinkLogin(html, { props: {} }),
    LoginButton(html, { props: { action: "passkey" } }),
  ),
);
