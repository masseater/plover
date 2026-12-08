import type { Tone } from "#/inspection/index.ts";

/** @hime5 injection-bisect-demo.tone.tone-class */
export const TONE_CLASS: Readonly<Record<Tone, string>> = {
  none: "",
  pending: "rounded-sm bg-amber-400/30 motion-safe:animate-pulse",
  miss: "rounded-sm bg-sky-500/15",
  hit: "rounded-sm bg-destructive/20",
  injection: "rounded-sm bg-destructive/45",
};

/** @hime5 injection-bisect-demo.tone.answer-class */
export const ANSWER_CLASS =
  "underline decoration-dashed decoration-foreground/70 decoration-2 underline-offset-4";

/** @hime5 injection-bisect-demo.tone.bar-class */
export const BAR_CLASS: Readonly<Record<Tone, string>> = {
  none: "fill-muted",
  pending: "fill-amber-400 motion-safe:animate-pulse",
  miss: "fill-sky-500",
  hit: "fill-destructive",
  injection: "fill-destructive",
};
