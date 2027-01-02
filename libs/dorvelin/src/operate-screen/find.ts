import { Array as Arr, Effect, Option, Result, String as Str, pipe } from "effect";

import { isUnspoken } from "#/agent-marks/index.ts";
import type { AgentAsk, AgentDoor } from "#/describe-part/index.ts";
import { ORIGIN, PAIR_SIZE, PLACE_STEP } from "#/numbers.ts";

import { performed } from "./act.ts";
import { folded, placeNameOf } from "./name.ts";
import { hasWords, matching, wordsOf } from "./parts.ts";
import type { FoundPart } from "./parts.ts";
import { isSuccess } from "./report.ts";
import type { AgentStepReport } from "./report.ts";
import type { Screen } from "./screen.ts";

/** @hime5 dorvelin.operate-screen.place-selector */
const PLACES =
  "section,fieldset,form,nav,article,aside,li,tr,dialog,[role=group],[role=region],[role=dialog],[role=alertdialog],[role=tabpanel],[role=listitem],[role=row]";

const placeText = (place: Element): string => folded(placeNameOf(place));

const closestPlaces = (places: readonly Element[], wanted: string): readonly Element[] => {
  const exact = pipe(
    places,
    Arr.filter((place) => placeText(place) === folded(wanted)),
  );
  if (Arr.isReadonlyArrayNonEmpty(exact)) {
    return exact;
  }
  return pipe(
    places,
    Arr.filter((place) => hasWords(placeText(place), wordsOf(wanted))),
  );
};

const placesNamed = (screen: Screen, wanted: string): readonly Element[] => {
  const places = pipe(
    Arr.fromIterable(screen.root.querySelectorAll(PLACES)),
    Arr.filter((place) => !isUnspoken(place)),
  );
  return pipe(
    matching(screen.parts(), wanted),
    Arr.flatMap(({ anchors }) => anchors),
    Arr.appendAll(closestPlaces(places, wanted)),
  );
};

const isWithin = (part: FoundPart, places: readonly Element[]): boolean =>
  pipe(
    places,
    Arr.some((place) => place !== part.element && place.contains(part.element)),
  );

const smallest = (places: readonly Element[]): readonly Element[] =>
  pipe(
    places,
    Arr.filter(
      (place) =>
        !pipe(
          places,
          Arr.some((other) => other !== place && place.contains(other)),
        ),
    ),
  );

const inPlace = (
  screen: Screen,
  parts: readonly FoundPart[],
  { place, wanted }: Readonly<{ place: string; wanted: string }>,
): readonly FoundPart[] => {
  const places = placesNamed(screen, place);
  const within = (chosen: readonly Element[]): readonly FoundPart[] =>
    pipe(
      parts,
      Arr.filter((part) => isWithin(part, chosen)),
    );
  const inner = within(smallest(places));
  if (Arr.isReadonlyArrayNonEmpty(matching(inner, wanted))) {
    return inner;
  }
  return within(places);
};

/** @internal */
export const located = (screen: Screen, path: string): readonly FoundPart[] => {
  const steps = pipe(path, Str.split(">"), Arr.map(Str.trim));
  const wanted = Arr.lastNonEmpty(steps);
  const kept = { parts: screen.parts() };
  for (const place of Arr.initNonEmpty(steps)) {
    kept.parts = inPlace(screen, kept.parts, { place, wanted });
  }
  return matching(kept.parts, wanted);
};

/** @hime5 dorvelin.operate-screen.opened */
interface Opened {
  readonly part: FoundPart;
  readonly door: AgentDoor;
}

const isNamedIn =
  (path: string) =>
  ({ part, door }: Opened): boolean =>
    pipe(
      Str.split(">")(path),
      Arr.some((place) => hasWords(`${part.name} ${door.label}`, wordsOf(place))),
    );

const closedDoors = (parts: readonly FoundPart[], path: string): readonly Opened[] => {
  const doors = pipe(
    parts,
    Arr.flatMap((part) =>
      pipe(
        part.description.doors,
        Arr.map((door) => ({ part, door })),
      ),
    ),
  );
  const isNamed = isNamedIn(path);
  return [
    ...pipe(doors, Arr.filter(isNamed)),
    ...pipe(
      doors,
      Arr.filter((opened) => !isNamed(opened)),
    ),
  ];
};

/** @internal */
export const latest = (screen: Screen, part: FoundPart): FoundPart => {
  const parts = screen.parts();
  return pipe(
    parts,
    Arr.findFirst(({ ref }) => ref === part.ref),
    Option.orElse(() =>
      pipe(
        parts,
        Arr.findFirst(
          ({ name, description }) =>
            name === part.name && description.kind === part.description.kind,
        ),
      ),
    ),
    Option.getOrElse(() => part),
  );
};

const through = (screen: Screen, part: FoundPart, ask: AgentAsk): Effect.Effect<boolean> =>
  Effect.map(performed(screen, latest(screen, part), ask), isSuccess);

/** @hime5 dorvelin.operate-screen.doors-deep */
const DOORS_DEEP = 3;

/** @hime5 dorvelin.operate-screen.rendered */
const RENDERED_MILLIS = 50;

/** @internal */
export const rendered: Effect.Effect<void> = Effect.sleep(RENDERED_MILLIS);

/**
 * @hime5 dorvelin.operate-screen.search
 * @internal
 */
export interface Search {
  readonly path: string;
  readonly deep: number;
  readonly seen: ReadonlySet<string>;
}

const doorKey = ({ part, door }: Opened): string => `${part.ref}/${door.label}`;

const entered = Effect.fnUntraced(function* entered(
  screen: Screen,
  { part, door }: Opened,
  look: Effect.Effect<readonly FoundPart[]>,
): Effect.fn.Return<readonly FoundPart[]> {
  if (!(yield* through(screen, part, door.open))) {
    return [];
  }
  yield* rendered;
  const found = yield* look;
  if (Arr.isReadonlyArrayEmpty(found)) {
    yield* through(screen, part, door.close);
  }
  return found;
});

/** @internal */
export const searched = (screen: Screen, search: Search): Effect.Effect<readonly FoundPart[]> => {
  const shown = located(screen, search.path);
  if (Arr.isReadonlyArrayNonEmpty(shown) || search.deep === ORIGIN) {
    return Effect.succeed(shown);
  }
  const doors = pipe(
    closedDoors(screen.parts(), search.path),
    Arr.filter((opened) => !search.seen.has(doorKey(opened)) && !search.seen.has(opened.part.ref)),
  );
  const tried = [...search.seen, ...pipe(doors, Arr.map(doorKey))];
  const deeper = ({ part }: Opened): Effect.Effect<readonly FoundPart[]> => {
    const seen = new Set([...tried, part.ref]);
    return Effect.suspend(() =>
      searched(screen, { ...search, deep: search.deep - PLACE_STEP, seen }),
    );
  };
  return pipe(
    doors,
    Effect.findFirst((opened) =>
      Effect.map(entered(screen, opened, deeper(opened)), Arr.isReadonlyArrayNonEmpty),
    ),
    Effect.map(() => located(screen, search.path)),
  );
};

const ambiguous = (path: string, found: readonly FoundPart[]): AgentStepReport => ({
  part: path,
  outcome: "ambiguous",
  reason: `several parts match: ${pipe(
    found,
    Arr.map(({ ref, name }) => `${ref} (${name})`),
    Arr.join(", "),
  )}`,
});

/** @hime5 dorvelin.operate-screen.missing */
const MISSING = {
  everywhere: "no part on the screen has this name, not even behind closed tabs, menus and dialogs",
  shown:
    "no part on the screen has this name now; to look behind a closed tab, menu or dialog, open it with screen_act first",
} as const;

const oneOf = (
  found: readonly FoundPart[],
  { path, reason }: Readonly<{ path: string; reason: string }>,
): Result.Result<FoundPart, AgentStepReport> => {
  if (Arr.length(found) >= PAIR_SIZE) {
    return Result.fail(ambiguous(path, found));
  }
  return Result.fromOption(Arr.head(found), () => ({ part: path, outcome: "not-found", reason }));
};

/** @internal */
export const shownPart = (
  screen: Screen,
  path: string,
): Result.Result<FoundPart, AgentStepReport> =>
  oneOf(located(screen, path), { path, reason: MISSING.shown });

/** @internal */
export const foundPart = (
  screen: Screen,
  path: string,
): Effect.Effect<Result.Result<FoundPart, AgentStepReport>> =>
  Effect.map(searched(screen, { path, deep: DOORS_DEEP, seen: new Set<string>() }), (found) =>
    oneOf(found, { path, reason: MISSING.everywhere }),
  );
