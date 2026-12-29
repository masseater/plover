import { SeverityNumber, logs } from "@opentelemetry/api";
import type { Attributes } from "@opentelemetry/api";
import { HashMap, Layer, Match, Option, Schema, String as Str, pipe } from "effect";
import { MessageLog, Query, Renderer } from "effect/ui";

/** @hime5 plover.diagnostics.scope */
const SCOPE = "plover";

/** @hime5 plover.diagnostics.update-budget */
const UPDATE_BUDGET = "4 millis";

/** @hime5 plover.diagnostics.frame-budget */
const FRAME_BUDGET = "16 millis";

const withoutKey = (path: string): string => {
  if (!Str.endsWith("]")(path)) {
    return path;
  }
  return pipe(
    Str.lastIndexOf("[")(path),
    Option.match({ onNone: () => path, onSome: (open) => Str.takeLeft(open)(path) }),
  );
};

/** @hime5 plover.diagnostics.problem-attributes */
const ProblemAttributes = Schema.Struct({
  "plover.query.problem": Schema.String,
  "plover.query.message": Schema.String,
  "plover.query.name": Schema.optional(Schema.String),
  "plover.query.log_key": Schema.optional(Schema.String),
}).pipe(
  Schema.encodeKeys({
    "plover.query.problem": "_tag",
    "plover.query.message": "message",
    "plover.query.name": "query",
    "plover.query.log_key": "logKey",
  }),
);

const decodeProblem = Schema.decodeUnknownOption(ProblemAttributes);

/** @hime5 plover.diagnostics.lifecycle */
type Lifecycle = MessageLog.Mounted | MessageLog.Unmounted;

/** @hime5 plover.diagnostics.seen */
type Seen = Readonly<{
  mounted: Option.Option<MessageLog.Mounted>;
  unmounted: Option.Option<MessageLog.Unmounted>;
}>;

/** @hime5 plover.diagnostics.nothing-seen */
const NOTHING_SEEN: Seen = { mounted: Option.none(), unmounted: Option.none() };

/** @hime5 plover.diagnostics.watch */
type Watch = Readonly<{ fact: number; seen: HashMap.HashMap<string, Seen> }>;

/** @hime5 plover.diagnostics.observed */
type Observed = Readonly<{ watch: Watch; again: Option.Option<MessageLog.Mounted> }>;

const warn = (eventName: string, attributes: Attributes): void => {
  logs.getLogger(SCOPE).emit({ eventName, severityNumber: SeverityNumber.WARN, attributes });
};

const problemAttributes = (problem: Query.Problem.Any): Attributes =>
  pipe(
    decodeProblem(problem),
    Option.getOrElse((): Attributes => ({ "plover.query.message": problem.message })),
  );

const componentOf = Match.type<Renderer.SlowPhase>().pipe(
  Match.discriminator("phase")("flush", (): Attributes => ({})),
  Match.orElse(({ path, component }): Attributes => ({
    "plover.component.path": path,
    "plover.component.name": component,
  })),
);

const slowAttributes = (slow: Renderer.SlowPhase): Attributes => ({
  "plover.render.phase": slow.phase,
  "plover.render.duration_ms": slow.duration,
  "plover.render.budget_ms": slow.budget,
  ...componentOf(slow),
});

const lifecycleOf = Match.type<MessageLog.Entry>().pipe(
  Match.tag("Mounted", "Unmounted", (entry) => Option.some<Lifecycle>(entry)),
  Match.orElse(() => Option.none<Lifecycle>()),
);

const seeing = (seen: Seen): ((lifecycle: Lifecycle) => Seen) =>
  Match.type<Lifecycle>().pipe(
    Match.tagsExhaustive({
      Mounted: (mounted): Seen => ({ ...seen, mounted: Option.some(mounted) }),
      Unmounted: (unmounted): Seen => ({ ...seen, unmounted: Option.some(unmounted) }),
    }),
  );

const remounted = (seen: Seen): Option.Option<MessageLog.Mounted> =>
  pipe(
    Option.all(seen),
    Option.filter(({ mounted, unmounted }) => mounted.component === unmounted.component),
    Option.map(({ mounted }) => mounted),
  );

const observe = (watch: Option.Option<Watch>, lifecycle: Lifecycle, fact: number): Observed => {
  const seen = pipe(
    watch,
    Option.filter((previous) => previous.fact === fact),
    Option.map((previous) => previous.seen),
    Option.getOrElse(() => HashMap.empty<string, Seen>()),
  );
  const slot = withoutKey(lifecycle.path);
  const before = pipe(
    HashMap.get(seen, slot),
    Option.getOrElse(() => NOTHING_SEEN),
  );
  const now = seeing(before)(lifecycle);
  return { watch: { fact, seen: HashMap.set(seen, slot, now) }, again: remounted(now) };
};

const remountLog = (onRemount: (mounted: MessageLog.Mounted) => void): MessageLog.MessageLog => {
  const state = { watch: Option.none<Watch>() };
  return {
    enabled: true,
    record: (entry): void => {
      const lifecycle = lifecycleOf(entry);
      const fact = pipe(
        lifecycle,
        Option.flatMap(({ causedBy }) => Option.fromNullishOr(causedBy)),
      );
      if (Option.isNone(lifecycle) || Option.isNone(fact)) {
        return;
      }
      const observed = observe(state.watch, lifecycle.value, fact.value);
      state.watch = Option.some(observed.watch);
      if (Option.isSome(observed.again)) {
        onRemount(observed.again.value);
      }
    },
  };
};

/** @internal */
export const diagnostics = (
  emit: (eventName: string, attributes: Attributes) => void,
): Layer.Layer<never> =>
  Layer.mergeAll(
    Layer.succeed(Query.Problems)((problem) => {
      emit("plover.query.problem", problemAttributes(problem));
    }),
    Renderer.slowPhases({
      update: UPDATE_BUDGET,
      view: FRAME_BUDGET,
      flush: FRAME_BUDGET,
      onSlow: (slow) => {
        emit("plover.render.slow", slowAttributes(slow));
      },
    }),
    Layer.succeed(MessageLog.MessageLog)(
      remountLog((mounted) => {
        emit("plover.component.remounted", {
          "plover.component.path": mounted.path,
          "plover.component.name": mounted.component.definition.name,
        });
      }),
    ),
  );

/**
 * @hime5 plover.diagnostics.diagnostics-layer
 * @internal
 */
export const diagnosticsLayer: Layer.Layer<never> = diagnostics(warn);
