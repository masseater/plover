import { getScriptScriptAndVersionSetting } from "@distilled.cloud/cloudflare/workers";
import { Effect } from "effect";

/** @internal */
export const scriptSettings = Effect.fn("cloudflare-logs.issues.script-settings")(
  function* scriptSettings(accountId: string, scriptName: string) {
    return yield* getScriptScriptAndVersionSetting({ accountId, scriptName }).pipe(Effect.option);
  },
);
