import { ConfigProvider, Effect } from "effect";
import { expect, test } from "vite-plus/test";

import { defineFlag } from "./flags.ts";

/** @hime5 plover.flags.test.new-editor */
const newEditor = defineFlag({ key: "new-editor", expiresOn: "2027-01-31", defaultValue: false });

test("a flag reads its environment variable and falls back to its default", () =>
  Effect.gen(function* flags() {
    const unset = yield* newEditor.enabled;
    const set = yield* newEditor.enabled.pipe(
      Effect.provideService(
        ConfigProvider.ConfigProvider,
        ConfigProvider.fromEnv({ env: { PLOVER_FLAG_NEW_EDITOR: "true" } }),
      ),
    );

    expect({ unset, set }).toStrictEqual({ unset: false, set: true });
  }).pipe(Effect.runPromise));
