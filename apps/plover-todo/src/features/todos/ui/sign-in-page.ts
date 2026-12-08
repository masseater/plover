import { plain } from "@masseater.dev/plover";
import { LoginButton, MagicLinkLogin } from "@masseater.dev/plover/login";
import { Schema } from "effect";

/** @stability experimental */
export const SignInPage = plain("SignInPage", Schema.Struct({}), (html) =>
  html.main.children(
    html.h1.attr("id", "sign-in").children("Sign in"),
    MagicLinkLogin(html, { props: { lang: "en" } }),
    LoginButton(html, { props: { action: "passkey", lang: "en" } }),
  ),
);
