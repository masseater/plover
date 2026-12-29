import { Predicate } from "effect";

/**
 * @hime5 plover.design-system.act-stage.range
 * @stability experimental
 */
export type SizeRange = Readonly<{ least: number; most: number }>;

/**
 * @hime5 plover.design-system.act-stage.act-stage
 * @stability experimental
 */
export type ActStage =
  | "screen"
  | "cover"
  | Readonly<{ width: SizeRange; ratio: number }>
  | Readonly<{ width: SizeRange; height: SizeRange }>;

/** @hime5 plover.design-system.act-stage.shape */
type Shape = "screen" | "cover" | "box" | "over";

/** @internal */
export const shapeOf = (stage: ActStage): Shape => {
  if (Predicate.isString(stage)) {
    return stage;
  }
  if ("ratio" in stage) {
    return "box";
  }
  return "over";
};

/** @internal */
export const stageStyle = (stage: ActStage): Readonly<Record<string, string>> => {
  if (Predicate.isString(stage) || !("ratio" in stage)) {
    return {};
  }
  const { width, ratio } = stage;
  return { "--act-width": `${String(width.most)}px`, "--act-ratio": String(ratio) };
};
