import type { UserConfig } from "vite-plus";

import { alchemyTasks, deployCheckedBy } from "./run-tasks.ts";

export const ownerSiteRun = (
  checks: readonly [string, ...string[]],
): NonNullable<UserConfig["run"]> => ({
  tasks: { ...alchemyTasks(), "deploy:production": deployCheckedBy({ stage: "prod", checks }) },
});
