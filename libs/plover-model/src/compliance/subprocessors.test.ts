import { expect, test } from "vite-plus/test";

import { declareDestinations, subprocessorsOf } from "./subprocessors.ts";

test("the manifest names every outside origin the pages load and every host the server calls", () => {
  declareDestinations(["API.example.com"]);
  declareDestinations("user-supplied");

  const manifest = subprocessorsOf({
    frame: ["https://www.youtube-nocookie.com"],
    font: ["data:"],
    connect: ["'self'"],
  });

  expect({
    browser: manifest.browser,
    server: manifest.server.includes("api.example.com"),
    userSupplied: manifest.userSupplied,
  }).toStrictEqual({
    browser: { frame: ["https://www.youtube-nocookie.com"] },
    server: true,
    userSupplied: true,
  });
});
