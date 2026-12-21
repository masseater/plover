import { expect, test } from "vite-plus/test";

import { cookiesFor } from "./login-auth.ts";

test("a deployed app keeps its session in __Host- cookies that scripts and other sites cannot read", () => {
  expect(cookiesFor("https://app.example")).toMatchObject({
    cookies: {
      session_token: {
        name: "__Host-plover.session_token",
        attributes: { secure: true, httpOnly: true, sameSite: "lax", path: "/" },
      },
    },
  });
  expect(cookiesFor("http://localhost:5173")).toStrictEqual({});
});
