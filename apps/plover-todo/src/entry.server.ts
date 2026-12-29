import { server } from "@r_masseater/plover/worker";
import { Layer } from "effect";

import { footingLayer } from "#/failures/index.server.ts";
import { todoNotices, todoStoreLayer, todosApi } from "#/todo/index.server.ts";

/**
 * @hime5 plover-todo.entry.server.worker
 * @stability experimental
 */
export const worker = server({
  http: todosApi,
  layer: Layer.mergeAll(footingLayer, todoStoreLayer, todoNotices),
});
