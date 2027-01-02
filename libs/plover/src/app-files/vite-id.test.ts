import { expect, test } from "vite-plus/test";

import { viteId } from "./vite-id.ts";

test("a Windows path and a POSIX path both become the id that Vite gives the file", () => {
  expect(viteId(String.raw`C:\work\app\src\app.ts`)).toBe("C:/work/app/src/app.ts");
  expect(viteId("/work/app/src/app.ts")).toBe("/work/app/src/app.ts");
});
