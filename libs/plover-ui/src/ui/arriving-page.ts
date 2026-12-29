import type { PageChunk, Tagged } from "@r_masseater/plover-model/app-definition";
import { Effect, Option, Schema, pipe } from "effect";
import type { Layer } from "effect";
import { Command } from "effect/ui";

import { arrivedOrReloaded } from "#/late-parts/index.ts";

const isTagged = Schema.is(Schema.Struct({ _tag: Schema.String }));

/** @hime5 plover.arriving-page.route-value */
const RouteValue = Schema.declare(isTagged);

/** @internal */
export class AwaitPage extends Command.Service<AwaitPage>()("plover/shell/await-page", {
  args: { route: RouteValue },
  mode: "switch",
}) {}

/**
 * @hime5 plover.ui.arriving-page.chunk-of
 * @internal
 */
export type ChunkOf = (route: Tagged) => Option.Option<PageChunk>;

/** @internal */
export const arriving = (chunkOf: ChunkOf): Layer.Layer<AwaitPage> =>
  AwaitPage.toLayer(
    Effect.succeed(({ route }): Effect.Effect<void> =>
      Option.match(chunkOf(route), {
        onNone: () => Effect.void,
        onSome: arrivedOrReloaded,
      }),
    ),
  );

/** @internal */
export const isHere = (chunkOf: ChunkOf, route: Tagged): boolean =>
  pipe(chunkOf(route), Option.match({ onNone: () => true, onSome: ({ arrived }) => arrived() }));
