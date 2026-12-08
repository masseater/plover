import { plain } from "@masseater.dev/plover";
import { LoginButton } from "@masseater.dev/plover/login";
import { Schema } from "effect";

/** @stability experimental */
export const AccountPage = plain("AccountPage", Schema.Struct({}), (html) =>
  html.main.children(
    html.h1.attr("id", "account").children("Account"),
    LoginButton(html, { key: "add", props: { action: "add-passkey", lang: "en" } }),
    LoginButton(html, { key: "out", props: { action: "sign-out", lang: "en" } }),
  ),
);
