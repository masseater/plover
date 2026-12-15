import { styled } from "./attributed.ts";
import type { Attributed } from "./attributed.ts";

/** @stability experimental */
export const Scene = <Out>(element: Attributed<Out>): Out => styled(element, "scene");

/** @stability experimental */
export const SceneHost = <Out>(element: Attributed<Out>): Out => styled(element, "scene-host");

/** @stability experimental */
export const SceneLoading = <Out>(element: Attributed<Out>): Out =>
  styled(element, "scene-loading", { role: "status" });

/** @stability experimental */
export const SceneFallback = <Out>(element: Attributed<Out>): Out =>
  styled(element, "scene-fallback");
