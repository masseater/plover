import { storyline } from "@r_masseater/plover/ui";

/**
 * @hime5 plover-todo.story.story
 * @internal
 */
export const story = storyline({
  chapters: { start: 0.2, relay: 1, goal: 0 },
  acts: ["field"],
});

/**
 * @hime5 plover-todo.story.chapters
 * @internal
 */
export const CHAPTERS = { start: "On your marks", relay: "Relay", goal: "Goal" } as const;

/** @internal */
export type Chapter = keyof typeof CHAPTERS;
