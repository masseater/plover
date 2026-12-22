import { layer as nodeChildProcessSpawner } from "@effect/platform-node-shared/NodeChildProcessSpawner";
import { layer as nodeFileSystem } from "@effect/platform-node-shared/NodeFileSystem";
import { layer as nodePath } from "@effect/platform-node-shared/NodePath";
import { Layer } from "effect";

/**
 * @hime5 kelvorin.node-services.layer
 * @internal
 */
export const nodeServices = Layer.provideMerge(
  nodeChildProcessSpawner,
  Layer.mergeAll(nodeFileSystem, nodePath),
);
