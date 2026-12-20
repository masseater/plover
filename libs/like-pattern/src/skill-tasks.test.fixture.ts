/** @hime5 like-pattern.skill-tasks-fixture.solution */
export type Solution = Readonly<{ convertsKey: boolean; convertsPattern: boolean }>;

/** @hime5 like-pattern.skill-tasks-fixture.reference */
export const REFERENCE: Solution = { convertsKey: true, convertsPattern: true };

/** @hime5 like-pattern.skill-tasks-fixture.raw-pattern */
export const RAW_PATTERN: Solution = { convertsKey: false, convertsPattern: false };

/** @hime5 like-pattern.skill-tasks-fixture.unconverted-key */
export const UNCONVERTED_KEY: Solution = { convertsKey: false, convertsPattern: true };
