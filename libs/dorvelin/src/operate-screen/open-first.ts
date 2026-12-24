import { Array as Arr, Effect, Option, pipe } from "effect";

import type { AgentDoor } from "#/describe-part/index.ts";

import { performed, stepped } from "./act.ts";
import type { AgentStep } from "./act.ts";
import { latest, rendered } from "./find.ts";
import { isUndrawn, wordsIn } from "./options.ts";
import type { FoundPart } from "./parts.ts";
import { isSuccess } from "./report.ts";
import type { AgentStepReport } from "./report.ts";
import type { Screen } from "./screen.ts";

const closedDoor = (
  part: FoundPart,
  { value, expect }: typeof AgentStep.Type,
): Option.Option<AgentDoor> => {
  if (!isUndrawn(part) || Arr.isReadonlyArrayEmpty(wordsIn([value, expect]))) {
    return Option.none();
  }
  return pipe(
    part.description.doors,
    Arr.findFirst(({ label }) => label === ""),
  );
};

/** @internal */
export const steppedInside = (
  screen: Screen,
  part: FoundPart,
  step: typeof AgentStep.Type,
): Effect.Effect<AgentStepReport> =>
  Option.match(closedDoor(part, step), {
    onNone: () => stepped(screen, part, step),
    onSome: (door) =>
      Effect.gen(function* inside() {
        const opened = yield* performed(screen, part, door.open);
        if (!isSuccess(opened)) {
          return opened;
        }
        yield* rendered;
        const report = yield* stepped(screen, latest(screen, part), step);
        const after = latest(screen, part);
        if (after.description.face.open === true) {
          yield* performed(screen, after, door.close);
        }
        return report;
      }),
  });
