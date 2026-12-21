import { DEFAULT_MODEL } from "@r_masseater/injection-bisect";

/** @hime5 injection-bisect-demo.models.max-chars */
export const MAX_CHARS = 8000;

/** @hime5 injection-bisect-demo.models.models */
export const MODELS = [
  DEFAULT_MODEL,
  "respan/span-01",
  "typesafe/jev-1.13",
  "inception/mercury-decide",
] as const;
