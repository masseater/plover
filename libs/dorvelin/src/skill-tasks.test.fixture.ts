/** @hime5 dorvelin.skill-tasks-fixture.stores */
export interface StoreSolution {
  readonly storesOpen: boolean;
}

/** @hime5 dorvelin.skill-tasks-fixture.stores-all */
export const STORES_ALL: StoreSolution = { storesOpen: true };

/** @hime5 dorvelin.skill-tasks-fixture.ignores-open */
export const IGNORES_OPEN: StoreSolution = { storesOpen: false };

/** @hime5 dorvelin.skill-tasks-fixture.guard */
export interface GuardSolution {
  readonly marksKey: boolean;
  readonly asksPerson: boolean;
}

/** @hime5 dorvelin.skill-tasks-fixture.guards-all */
export const GUARDS_ALL: GuardSolution = { marksKey: true, asksPerson: true };

/** @hime5 dorvelin.skill-tasks-fixture.trusts-allow */
export const TRUSTS_ALLOW: GuardSolution = { marksKey: false, asksPerson: true };

/** @hime5 dorvelin.skill-tasks-fixture.asks-nobody */
export const ASKS_NOBODY: GuardSolution = { marksKey: true, asksPerson: false };
