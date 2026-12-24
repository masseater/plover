import { SecretsStore } from "@alchemy.run/cloudflare";
import { Stack } from "alchemy";
import { Stage } from "alchemy/Stage";
import { inMemoryState } from "alchemy/State";
import { Effect, FileSystem, Layer, Path, Record as Rec, Schema } from "effect";
import type { PlatformError, Scope } from "effect";
import { Miniflare } from "miniflare";
import { expect, test } from "vite-plus/test";

import { nodeServices } from "#/node-services.ts";

import { PloverProbeSecret } from "./probe-secret.ts";
import { website } from "./website.ts";

/** @hime5 plover.website.test.id */
const ID = "Web";

/** @hime5 plover.website.test.origin */
const ORIGIN = "https://example.com";

/** @hime5 plover.website.test.entry */
const ENTRY = "index.js";

/** @hime5 plover.website.test.worker */
const WORKER = 'export default { fetch: () => new Response("the Worker") };';

/** @hime5 plover.website.test.pages */
const PAGES = { "index.html": "the page", "404.html": "a page for unknown addresses" };

/** @hime5 plover.website.test.navigation */
const NAVIGATION = { headers: { "sec-fetch-mode": "navigate" } };

/** @hime5 plover.website.test.deployed */
const Deployed = Schema.Struct({
  compatibility: Schema.Struct({ date: Schema.String, flags: Schema.Array(Schema.String) }),
  assets: Schema.Struct({
    notFoundHandling: Schema.Literals(["404-page", "none"]).pipe(Schema.optionalKey),
  }),
});

/** @hime5 plover.website.test.state */
const State = Schema.Struct({ migrations: Schema.String });

const decodeState = Schema.decodeUnknownEffect(State);

const decodeDeployed = Schema.decodeUnknownEffect(Deployed);

/** @hime5 plover.website.test.probe-secret */
const probeSecret = SecretsStore.Secret.lookup({ storeId: "store", name: "probe" }).pipe(
  Effect.succeed,
);

/** @hime5 plover.website.test.plan */
const plan = Stack(
  "site",
  { providers: Layer.empty, state: inMemoryState() },
  Effect.gen(function* stack() {
    yield* website(ID, { limits: { cpuMs: 100 } });
    const { resources } = yield* Stack;
    return { site: Rec.get(resources, ID), state: Rec.get(resources, `${ID}State`) };
  }).pipe(Effect.provideService(PloverProbeSecret, probeSecret)),
).pipe(Effect.provideService(Stage, "test"), Effect.scoped);

/** @hime5 plover.website.test.site */
const site = plan.pipe(
  Effect.flatMap(({ output }) => Effect.fromOption(output.site)),
  Effect.flatMap(({ Props }) => decodeDeployed(Props)),
);

/** @hime5 plover.website.test.deployed-state */
const state = plan.pipe(
  Effect.flatMap(({ output }) => Effect.fromOption(output.state)),
  Effect.flatMap(({ Props }) => decodeState(Props)),
);

const pagesIn = (
  directory: string,
): Effect.Effect<void, PlatformError.PlatformError, FileSystem.FileSystem | Path.Path> =>
  Effect.gen(function* pages() {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    yield* Effect.forEach(
      Rec.toEntries(PAGES),
      ([file, text]) => fs.writeFileString(path.join(directory, file), text),
      { concurrency: 1, discard: true },
    );
  });

const served = (
  { compatibility, assets }: typeof Deployed.Type,
  directory: string,
): Effect.Effect<Miniflare, never, Scope.Scope> =>
  Effect.acquireRelease(
    Effect.sync(
      () =>
        new Miniflare({
          workers: [
            {
              config: {
                name: "site",
                compatibilityDate: compatibility.date,
                compatibilityFlags: [...compatibility.flags],
                manifest: {
                  mainModule: ENTRY,
                  modules: { [ENTRY]: { type: "esm", contents: WORKER } },
                },
                assets: { ...assets, directory, hasUserWorker: true },
              },
            },
          ],
        }),
    ),
    (miniflare) => Effect.promise(() => miniflare.dispose()),
  );

const opened = (address: string): Promise<string> =>
  Effect.gen(function* browser() {
    const fs = yield* FileSystem.FileSystem;
    const directory = yield* fs.makeTempDirectoryScoped();
    yield* pagesIn(directory);
    const settings = yield* site;
    const miniflare = yield* served(settings, directory);
    const answer = yield* Effect.promise(() =>
      miniflare.dispatchFetch(new URL(address, ORIGIN), NAVIGATION),
    );
    return yield* Effect.promise(() => answer.text());
  }).pipe(Effect.scoped, Effect.provide(nodeServices), Effect.runPromise);

test("a browser that opens an address among the assets gets the page without the Worker", () =>
  expect(opened("/")).resolves.toBe(PAGES["index.html"]));

test("a browser that opens an address only the Worker serves, such as the sitemap, reaches the Worker", () =>
  expect(opened("/sitemap.xml")).resolves.toBe("the Worker"));

test("every site gets a database that remembers the commands it ran, with its tables", () =>
  Effect.gen(function* tables() {
    const fs = yield* FileSystem.FileSystem;
    const { migrations } = yield* state;
    const files = yield* fs.readDirectory(migrations, { recursive: true });

    expect(files).toContain("0001_state/migration.sql");
  }).pipe(Effect.provide(nodeServices), Effect.runPromise));
