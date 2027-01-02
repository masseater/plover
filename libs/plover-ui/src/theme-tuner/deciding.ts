import {
  Array as Arr,
  DateTime,
  Effect,
  Option,
  Predicate,
  Schema,
  String as Str,
  pipe,
} from "effect";
import type { Duration } from "effect";
import { Command } from "effect/ui";

import { Pick } from "#/tuner-setup/index.ts";
import type { TunedPick } from "#/tuner-setup/index.ts";

import { HostFailed } from "./host-failed.ts";
import { tunerMessages } from "./messages.ts";
import { TunerMessage } from "./tuner-message.ts";
import type { TunerMsg } from "./tuner-message.ts";

/**
 * @hime5 plover.theme-tuner.decide-button
 * @internal
 */
export const DECIDE_BUTTON = "decide";

/** @hime5 plover.theme-tuner.ability-wait */
const ABILITY_WAIT = "12 seconds";

/** @hime5 plover.theme-tuner.comment-wait */
const COMMENT_WAIT = "1 second";

/** @hime5 plover.theme-tuner.comment-bytes */
const COMMENT_BYTES = 3900;

/** @hime5 plover.theme-tuner.available */
const AVAILABLE = "available";

/** @hime5 plover.theme-tuner.decided-pick */
const DecidedPick = Schema.Struct({ at: Schema.String, pick: Pick });

/** @hime5 plover.theme-tuner.decided-json */
const DecidedJson = Schema.fromJsonString(DecidedPick);

/** @internal */
export class DecideTheme extends Command.Service<DecideTheme>()("plover/theme-tuner/decide", {
  args: { pick: Pick },
  success: TunerMessage,
}) {}

/** @hime5 plover.theme-tuner.host */
interface Host {
  readonly use: (name: string) => Promise<unknown>;
}

/** @hime5 plover.theme-tuner.db */
interface Db {
  readonly doc: (path: string) => unknown;
}

/** @hime5 plover.theme-tuner.doc */
interface Doc {
  readonly set: (value: unknown) => Promise<unknown>;
}

/** @hime5 plover.theme-tuner.comments */
interface Comments {
  readonly canSendToClaude: () => Promise<unknown>;
  readonly anchorFor: (element: Element | null) => Promise<unknown>;
  readonly sendToClaude: (comment: Readonly<{ anchor: unknown; text: string }>) => Promise<unknown>;
}

const hasMethods =
  (names: readonly string[]) =>
  (value: unknown): boolean =>
    pipe(
      names,
      Arr.every((name) => Predicate.hasProperty(value, name) && Predicate.isFunction(value[name])),
    );

/** @hime5 plover.theme-tuner.host-methods */
const HOST_METHODS = ["use"] as const;

/** @hime5 plover.theme-tuner.db-methods */
const DB_METHODS = ["doc"] as const;

/** @hime5 plover.theme-tuner.doc-methods */
const DOC_METHODS = ["set"] as const;

/** @hime5 plover.theme-tuner.comment-methods */
const COMMENT_METHODS = ["canSendToClaude", "sendToClaude", "anchorFor"] as const;

const isHost: Predicate.Refinement<unknown, Host> = (value): value is Host =>
  hasMethods(HOST_METHODS)(value);

const isDb: Predicate.Refinement<unknown, Db> = (value): value is Db =>
  hasMethods(DB_METHODS)(value);

const isDoc: Predicate.Refinement<unknown, Doc> = (value): value is Doc =>
  hasMethods(DOC_METHODS)(value);

const isComments: Predicate.Refinement<unknown, Comments> = (value): value is Comments =>
  hasMethods(COMMENT_METHODS)(value);
/** @hime5 plover.theme-tuner.byte-start */
const BYTE_START = 0;

const promised = <Value>(run: () => Promise<Value>): Effect.Effect<Option.Option<Value>> =>
  Effect.tryPromise({ try: run, catch: () => HostFailed.make({}) }).pipe(Effect.option);

const hostOf = (): Option.Option<Host> => {
  const scope: unknown = globalThis;
  if (Predicate.hasProperty(scope, "claude") && isHost(scope.claude)) {
    return Option.some(scope.claude);
  }
  return Option.none();
};

const ability = (name: string, wait: Duration.Input): Effect.Effect<Option.Option<unknown>> =>
  Option.match(hostOf(), {
    onNone: () => Effect.succeedNone,
    onSome: (host) =>
      promised(() => host.use(name)).pipe(Effect.timeoutOption(wait), Effect.map(Option.flatten)),
  });

const saved = Effect.fnUntraced(function* saved(
  id: string,
  decided: typeof DecidedPick.Type,
): Effect.fn.Return<boolean> {
  const db = yield* ability("db", ABILITY_WAIT);
  const doc = pipe(
    db,
    Option.filter(isDb),
    Option.map((found) => found.doc(`picks/${id}`)),
    Option.filter(isDoc),
  );
  if (Option.isNone(doc)) {
    return false;
  }
  const kept = doc.value;
  const done = yield* promised(() => kept.set(decided));
  return Option.isSome(done);
});

const fits = (text: string): boolean => new TextEncoder().encode(text).length <= COMMENT_BYTES;

const brief = (text: string): string => {
  if (fits(text)) {
    return text;
  }
  const bytes = new TextEncoder().encode(text);
  const cut = new TextDecoder().decode(bytes.subarray(BYTE_START, COMMENT_BYTES));
  return `${cut}…`;
};

const sent = Effect.fnUntraced(function* sent(
  comments: Comments,
  text: string,
): Effect.fn.Return<boolean> {
  const open = yield* promised(() => comments.canSendToClaude());
  if (!Option.contains(open, AVAILABLE)) {
    return false;
  }
  const button = document.querySelector(`#${DECIDE_BUTTON}`);
  const anchor = yield* promised(() => comments.anchorFor(button));
  const posted = yield* promised(() =>
    comments.sendToClaude({ anchor: Option.getOrUndefined(anchor), text }),
  );
  return Option.isSome(posted);
});

const commentOf = (kept: Option.Option<string>, json: string): string => {
  const where = pipe(
    kept,
    Option.match({ onNone: () => "", onSome: (id) => `（db の picks/${id}）` }),
  );
  return `この値に決めた${where}。theme.ts へ入れて。\n${json}`;
};

const told = Effect.fnUntraced(function* told(text: string): Effect.fn.Return<boolean> {
  const found = yield* ability("comments", COMMENT_WAIT);
  const comments = pipe(found, Option.filter(isComments));
  if (Option.isNone(comments)) {
    return false;
  }
  return yield* sent(comments.value, brief(text));
});

/** @hime5 plover.theme-tuner.outcome */
interface Outcome {
  readonly isTold: boolean;
  readonly isKept: boolean;
}

const answered = (json: string, { isTold, isKept }: Outcome): TunerMsg => {
  if (isTold) {
    return TunerMessage.Answered({ said: String(tunerMessages.text("told")) });
  }
  if (isKept) {
    return TunerMessage.Answered({ said: String(tunerMessages.text("kept")) });
  }
  return TunerMessage.Answered({ said: `${String(tunerMessages.text("paste"))}\n${json}` });
};

const decidedWith = Effect.fnUntraced(function* decidedWith(
  pick: TunedPick,
): Effect.fn.Return<TunerMsg> {
  const now = yield* DateTime.now;
  const at = DateTime.formatIso(now);
  const id = pipe(at, Str.replaceAll(/\D/gu, ""));
  const dated = { at, pick };
  const json = yield* Schema.encodeEffect(DecidedJson)(dated).pipe(Effect.orDie);
  const isKept = yield* saved(id, dated);
  const kept = pipe(
    Option.some(id),
    Option.filter(() => isKept),
  );
  const text = commentOf(kept, json);
  const isSent = yield* told(text);
  return answered(json, { isTold: isSent && (isKept || fits(text)), isKept });
});

/**
 * @hime5 plover.theme-tuner.deciding
 * @internal
 */
export const deciding = DecideTheme.toLayer(
  Effect.succeed(({ pick }): Effect.Effect<TunerMsg> => decidedWith(pick)),
);
