import { getScriptScriptAndVersionSetting } from "@distilled.cloud/cloudflare/workers";
import { Effect } from "effect";

/** @internal */
export const scriptSettings = Effect.fn(function* scriptSettings(
  accountId: string,
  scriptName: string,
) {
  return yield* getScriptScriptAndVersionSetting({ accountId, scriptName }).pipe(
    Effect.tapError((error) =>
      Effect.logWarning(`could not read the settings of ${scriptName}`, error),
    ),
    Effect.option,
  );
});
