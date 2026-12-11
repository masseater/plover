import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { Array as Arr, Effect, FileSystem, Option, Path, pipe } from "effect";
import type { PlatformError, Scope } from "effect";
import { describe, expect, it } from "vite-plus/test";

import { findBrowserImportViolations, formatBrowserImportViolations } from "./browser-imports.ts";
import { clientResolveError, isForbiddenBrowserSpecifier } from "./client-guard.ts";

/** @hime5 plover.browser-imports.test.fixture */
interface FixturePaths {
  readonly dir: string;
  readonly entry: string;
  readonly barrel: string;
}

const writeConfigFiles = (
  configDir: string,
): Effect.Effect<string, PlatformError.PlatformError, FileSystem.FileSystem | Path.Path> =>
  Effect.gen(function* write() {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    yield* fs.makeDirectory(configDir, { recursive: true });
    yield* fs.writeFileString(
      path.join(configDir, "site.ts"),
      'export const BASE_PATH = "/demo";\n',
    );
    yield* fs.writeFileString(
      path.join(configDir, "types.ts"),
      'import type { Ruleset } from "@alchemy.run/cloudflare";\nexport type Rule = Ruleset;\n',
    );
    yield* fs.writeFileString(
      path.join(configDir, "app-name.ts"),
      'import { Stack } from "alchemy";\nexport const STACK = Stack;\n',
    );
    const barrel = path.join(configDir, "index.ts");
    yield* fs.writeFileString(
      barrel,
      'export { BASE_PATH } from "./site.ts";\nexport { STACK } from "./app-name.ts";\nexport type { Rule } from "./types.ts";\n',
    );
    return barrel;
  });

const writeFixtureApp = (): Effect.Effect<
  FixturePaths,
  PlatformError.PlatformError,
  FileSystem.FileSystem | Path.Path | Scope.Scope
> =>
  Effect.gen(function* setup() {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const dir = yield* fs.makeTempDirectoryScoped();
    const barrel = yield* writeConfigFiles(path.join(dir, "src", "config"));
    const entry = path.join(dir, "src", "app.ts");
    yield* fs.writeFileString(
      entry,
      'import { BASE_PATH } from "./config/index.ts";\nimport type { Rule } from "./config/types.ts";\nexport const value: Rule | string = BASE_PATH;\n',
    );
    return { dir, entry, barrel };
  });

describe("isForbiddenBrowserSpecifier", () => {
  it("rejects alchemy, @alchemy.run/*, and cloudflare:* specifiers", () => {
    expect(isForbiddenBrowserSpecifier("alchemy")).toBe(true);
    expect(isForbiddenBrowserSpecifier("alchemy/Stage")).toBe(true);
    expect(isForbiddenBrowserSpecifier("@alchemy.run/cloudflare")).toBe(true);
    expect(isForbiddenBrowserSpecifier("cloudflare:workflows")).toBe(true);
    expect(isForbiddenBrowserSpecifier("cloudflare:workers")).toBe(true);
  });

  it("allows browser-safe packages and relative modules", () => {
    expect(isForbiddenBrowserSpecifier("effect")).toBe(false);
    expect(isForbiddenBrowserSpecifier("@masseater.dev/effect-ui")).toBe(false);
    expect(isForbiddenBrowserSpecifier("./config/index.ts")).toBe(false);
  });
});

describe("clientResolveError", () => {
  it("returns an actionable error for forbidden specifiers and none for browser-safe ones", () => {
    const alchemyError = clientResolveError(
      "@alchemy.run/cloudflare",
      Option.some("/app/src/config/app-name.ts"),
    );
    const cloudflareError = clientResolveError(
      "cloudflare:workflows",
      Option.some("/app/src/worker.ts"),
    );
    const safeResult = clientResolveError("effect", Option.some("/app/src/app.ts"));

    expect(Option.getOrNull(alchemyError)).toContain("@alchemy.run/cloudflare");
    expect(Option.getOrNull(cloudflareError)).toContain("cloudflare:workflows");
    expect(safeResult).toStrictEqual(Option.none());
  });
});

describe("findBrowserImportViolations", () => {
  it("reports transitive barrel imports of alchemy/cloudflare while allowing type-only imports", () =>
    Effect.gen(function* check() {
      const fs = yield* FileSystem.FileSystem;
      const { dir, entry, barrel } = yield* writeFixtureApp();
      const found = yield* findBrowserImportViolations([entry]);
      const formatted = yield* formatBrowserImportViolations(dir, found);

      expect(
        pipe(
          found,
          Arr.map(({ specifier }) => specifier),
        ),
      ).toStrictEqual(["alchemy"]);
      expect(formatted).toContain(
        "src/app.ts -> src/config/index.ts -> src/config/app-name.ts -> alchemy",
      );

      yield* fs.writeFileString(barrel, 'export { BASE_PATH } from "./site.ts";\n');
      const clean = yield* findBrowserImportViolations([entry]);

      expect(clean).toStrictEqual([]);
    }).pipe(Effect.scoped, Effect.provide(nodeServices), Effect.runPromise));
});
