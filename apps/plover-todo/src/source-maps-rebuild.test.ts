import { fileURLToPath } from "node:url";

import { resolveBuildEnv } from "@alchemy.run/cloudflare/Workers/BuildEnv";
import { getCompatibility } from "@alchemy.run/cloudflare/Workers/Compatibility";
import { makeSourceContext, resolveSource } from "@alchemy.run/cloudflare/Workers/Source";
import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { rebuilt } from "@masseater.dev/plover/stack";
import { Artifacts, createArtifactStore, makeScopedArtifacts } from "alchemy/Artifacts";
import { Stack } from "alchemy/Stack";
import { Array as Arr, Effect, FileSystem, Layer, Option, String as Str } from "effect";
import { expect, test } from "vite-plus/test";

/** @hime5 plover-todo.source-maps-rebuild-test.app-root */
const appRoot = fileURLToPath(new URL("./..", import.meta.url));

/** @hime5 plover-todo.source-maps-rebuild-test.worker */
const WORKER = { id: "Web", fqn: "Web", name: "plover-todo-web" };

/** @hime5 plover-todo.source-maps-rebuild-test.props */
const PROPS = {
  vite: { rootDir: appRoot },
  compatibility: { date: "2026-11-01", flags: ["nodejs_compat"] },
  env: {},
};

/** @hime5 plover-todo.source-maps-rebuild-test.maps */
const MAPS = `${appRoot}/dist/sourcemaps/client`;

/** @hime5 plover-todo.source-maps-rebuild-test.stack */
const STACK = Layer.succeed(Stack, {
  name: "plover-todo",
  stage: "test",
  resources: {},
  bindings: {},
  actions: {},
});

/** @hime5 plover-todo.source-maps-rebuild-test.no-url */
const NO_URL = Option.getOrUndefined(Option.none<string>());

const withFreshArtifacts = <Value, Failure, Needs>(
  effect: Effect.Effect<Value, Failure, Needs>,
): Effect.Effect<Value, Failure, Exclude<Needs, Artifacts>> =>
  Effect.provideService(effect, Artifacts, makeScopedArtifacts(createArtifactStore(), WORKER.fqn));

/** @hime5 plover-todo.source-maps-rebuild-test.deploy-build */
const deployBuild = Effect.gen(function* deploy() {
  const source = yield* resolveSource(PROPS);
  const env = yield* resolveBuildEnv(PROPS.env, NO_URL);
  const context = makeSourceContext({
    id: WORKER.id,
    fqn: WORKER.fqn,
    workerName: WORKER.name,
    props: { ...PROPS, env: { ...PROPS.env, ...env } },
    compatibility: getCompatibility(PROPS),
    stack: { name: "plover-todo", stage: "test" },
  });
  const built = yield* source.build(context);
  return Option.fromUndefinedOr(built.assets).pipe(
    Option.map(({ hash }) => hash),
    Option.getOrUndefined,
  );
}).pipe(withFreshArtifacts);

/** @hime5 plover-todo.source-maps-rebuild.is-map */
const isMap = Str.endsWith(".map");

/** @hime5 plover-todo.source-maps-rebuild-test.map-keys */
const mapKeys = FileSystem.FileSystem.use((fs) => fs.readDirectory(MAPS, { recursive: true })).pipe(
  Effect.map(Arr.filter<string>(isMap)),
);

test("a rebuild for the source maps gives the assets and the maps of the deploy build", () =>
  Effect.gen(function* rebuild() {
    const fs = yield* FileSystem.FileSystem;
    const assets = yield* deployBuild;
    const deployed = yield* mapKeys;
    yield* fs.remove(`${appRoot}/dist`, { recursive: true });
    yield* rebuilt(
      {
        bucketName: "plover-todo-maps",
        base: "/",
        worker: { ...WORKER, url: NO_URL, versionId: "v1", assets },
        props: PROPS,
      },
      WORKER.fqn,
    ).pipe(withFreshArtifacts);
    const again = yield* mapKeys;

    expect(Option.isSome(Option.fromUndefinedOr(assets))).toBe(true);
    expect(Arr.isReadonlyArrayNonEmpty(deployed)).toBe(true);
    expect(again).toHaveLength(deployed.length);
    expect(again).toStrictEqual(expect.arrayContaining(deployed));
  }).pipe(Effect.scoped, Effect.provide([STACK, nodeServices]), Effect.runPromise));
