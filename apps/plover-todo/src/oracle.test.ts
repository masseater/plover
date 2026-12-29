import { verifyPloverApp } from "@r_masseater/plover/harness";
import { expect, test } from "vite-plus/test";

import { app } from "./app.ts";

const { appRoot } = ploverTodo;

/** @hime5 plover-todo.oracle.test.known-defects */
const KNOWN_DEFECTS = {
  Collapse: "dies on purpose so that /failures can show a traced defect",
  Explode: "dies on purpose with a cause chain for the source-mapped stack",
  Fragile:
    "dies on purpose on the first read after Collapse, so that /failures can show a failed refetch",
};

/** @hime5 plover-todo.oracle.test.oracle-timeout */
const ORACLE_TIMEOUT = 1_800_000;

test(
  "every service and every screen passes plover's oracle",
  () =>
    expect(
      verifyPloverApp({ root: appRoot, app, knownDefects: KNOWN_DEFECTS }),
    ).resolves.toBeUndefined(),
  ORACLE_TIMEOUT,
);
