/** @hime5 d1-test.skill-tasks-fixture.solution */
export type Solution = Readonly<{ tables: readonly string[] }>;

/** @hime5 d1-test.skill-tasks-fixture.reference */
export const REFERENCE: Solution = { tables: ["notes"] };

/** @hime5 d1-test.skill-tasks-fixture.unlisted-table */
export const UNLISTED_TABLE: Solution = { tables: [] };

/** @hime5 d1-test.skill-tasks-fixture.misnamed-table */
export const MISNAMED_TABLE: Solution = { tables: ["note"] };
