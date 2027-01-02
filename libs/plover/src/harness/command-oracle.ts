import { NOTICE_KIND } from "@r_masseater/plover-model/app-graph";
import type { AppGraphOf } from "@r_masseater/plover-model/app-graph";
import { apiPath, rpcPath } from "@r_masseater/plover-model/framework-paths";
import type { Path } from "@r_masseater/plover-model/framework-paths";
import { SERVICE_SHAPE } from "@r_masseater/plover-model/remote-service";
import { Array as Arr, Duration, Effect, Option, Predicate, Record as Rec, pipe } from "effect";
import type { Browser, BrowserContext, Locator, Page } from "playwright-core";

import { diagnosticOf } from "#/build-error/index.ts";
import type { Check, Diagnostic } from "#/build-error/index.ts";

import { contextFor, done, opened as openedIn, urlOf } from "./browse-screen.ts";
import type { Run } from "./browse-screen.ts";
import { jsonSamplesOf } from "./json-samples.ts";
import type { Service } from "./service-calls.ts";

/** @hime5 plover.harness.command-oracle.input-check */
const INPUT_CHECK: Check = {
  invariantId: "plover:oracle/command-input",
  contract:
    "A form whose required fields are empty marks them invalid and does not send its command",
  fix: "Draw the form with CommandForm, which checks each field with the command's own schema",
};

/** @hime5 plover.harness.command-oracle.failure-check */
const FAILURE_CHECK: Check = {
  invariantId: "plover:oracle/command-failure",
  contract:
    "A command that fails tells the person once, with the trace id, and the screen shows again what it showed before",
  fix: "Leave the failure to the command's notice, and change the screen only through optimistic",
};

/** @hime5 plover.harness.command-oracle.success-check */
const SUCCESS_CHECK: Check = {
  invariantId: "plover:oracle/command-success",
  contract: "A command that declares a success notice shows it once the Worker has done it",
  fix: 'notice: { success: () => messages.text("saved") }',
};

/** @hime5 plover.harness.command-oracle.form */
const FORM = "form[data-command]";

/** @hime5 plover.harness.command-oracle.command-mark */
const COMMAND_MARK = "data-command";

/** @hime5 plover.harness.command-oracle.submit */
const SUBMIT = 'button:is([type="submit"], :not([type])), input[type="submit"]';

/** @hime5 plover.harness.command-oracle.required */
const REQUIRED = ':is(input:not([type="hidden"]), textarea)[required]';

/** @hime5 plover.harness.command-oracle.invalid */
const INVALID = '[aria-invalid="true"]';

/** @hime5 plover.harness.command-oracle.toast */
const TOAST = '[data-slot="toast-root"]';

/** @hime5 plover.harness.command-oracle.failed-toast */
const FAILED_TOAST = `${TOAST}[data-type="error"]`;

/** @hime5 plover.harness.command-oracle.trace-id */
const TRACE_ID = /[0-9a-f]{32}/u;

/** @hime5 plover.harness.command-oracle.patience */
const PATIENCE = { timeout: 5000 };

/** @hime5 plover.harness.command-oracle.look-every */
const LOOK_EVERY = 100;

/** @hime5 plover.harness.command-oracle.most-looks */
const MOST_LOOKS = 50;

/** @hime5 plover.harness.command-oracle.samples */
const SAMPLES = 8;

/** @hime5 plover.harness.command-oracle.internal */
const INTERNAL = 500;

/** @hime5 plover.harness.command-oracle.once */
const ONCE = 1;

/** @hime5 plover.harness.command-oracle.sequential */
const SEQUENTIAL = { concurrency: 1 } as const;

/** @hime5 plover.harness.command-oracle.failed-body */
const FAILED_BODY = '{"type":"about:blank","title":"Internal Server Error","status":500}';

/** @hime5 plover.harness.command-oracle.read-rest */
const READ_REST = `(() => {
  const main = (document.querySelector("main") ?? document.body).cloneNode(true);
  for (const form of main.querySelectorAll("form")) form.remove();
  return main.textContent;
})()`;

/**
 * @hime5 plover.harness.command-oracle.opened-page
 * @internal
 */
export interface OpenedPage {
  readonly page: Page;
  readonly label: string;
  readonly base: Path;
}

/** @hime5 plover.harness.command-oracle.drawn-form */
interface DrawnForm extends OpenedPage {
  readonly form: Locator;
  readonly service: Service;
}

const settled = (wait: () => Promise<unknown>): Effect.Effect<boolean> =>
  Effect.tryPromise({ try: wait, catch: () => "not within the wait" }).pipe(Effect.isSuccess);

const asked = <Value>(ask: () => Promise<Value>): Effect.Effect<Value> => Effect.promise(ask);

const isCallOf =
  ({ base, service }: DrawnForm) =>
  ({ pathname }: URL): boolean =>
    pathname === `${apiPath(base)}${service.key}` ||
    (service.shape === SERVICE_SHAPE.stream && pathname === rpcPath(base));

/** @hime5 plover.harness.command-oracle.refusal */
const REFUSAL = {
  status: INTERNAL,
  contentType: "application/problem+json",
  body: FAILED_BODY,
};

const submitted = ({ form }: DrawnForm): Effect.Effect<boolean> =>
  settled(() => form.locator(SUBMIT).first().click(PATIENCE));

const found =
  ({ label, service }: DrawnForm, check: Check) =>
  (problem: string): Diagnostic =>
    diagnosticOf(check, service.key)(`${service.key} on ${label} ${problem}`);

const inputFindings = Effect.fnUntraced(function* inputFindings(
  drawn: DrawnForm,
): Effect.fn.Return<readonly Diagnostic[]> {
  const fields = yield* asked(() => drawn.form.locator(REQUIRED).all());
  if (Arr.isReadonlyArrayEmpty(fields)) {
    return [];
  }
  yield* Effect.forEach(fields, (field) => asked(() => field.fill("")), SEQUENTIAL);
  yield* submitted(drawn);
  const isMarked = yield* settled(() => drawn.form.locator(INVALID).first().waitFor(PATIENCE));
  if (isMarked) {
    return [];
  }
  return [found(drawn, INPUT_CHECK)("accepts an empty required field")];
});

const filledWith = ({
  form,
}: DrawnForm): ((input: readonly [string, unknown]) => Effect.Effect<void>) =>
  Effect.fnUntraced(function* filled([name, value]: readonly [
    string,
    unknown,
  ]): Effect.fn.Return<void> {
    const field = form.locator(`[name="${name}"]`).first();
    const isDrawn = yield* asked(() => field.count());
    if (isDrawn < ONCE || (!Predicate.isString(value) && !Predicate.isNumber(value))) {
      return;
    }
    const choices = yield* asked(() => form.locator(`select[name="${name}"]`).count());
    if (choices >= ONCE) {
      yield* asked(() => field.selectOption(String(value)));
      return;
    }
    yield* asked(() => field.fill(String(value)));
  });

const isSentWith = (drawn: DrawnForm): ((sample: unknown) => Effect.Effect<boolean>) =>
  Effect.fnUntraced(function* sent(sample: unknown): Effect.fn.Return<boolean> {
    const args = Option.liftPredicate(sample, Predicate.isReadonlyObject);
    yield* Effect.forEach(
      pipe(args, Option.map(Rec.toEntries), Option.getOrElse(Arr.empty)),
      filledWith(drawn),
      SEQUENTIAL,
    );
    const isCall = isCallOf(drawn);
    const called = drawn.page.waitForRequest((request) => isCall(new URL(request.url())), PATIENCE);
    const [isSent] = yield* Effect.all([settled(() => called), submitted(drawn)], {
      concurrency: "unbounded",
    });
    return isSent;
  });

const restOf = (page: Page): Effect.Effect<string> =>
  asked((): Promise<string> => page.evaluate(READ_REST));

const showsAgain = (page: Page, before: string): Effect.Effect<boolean> =>
  restOf(page).pipe(
    Effect.map((rest) => rest === before),
    Effect.delay(Duration.millis(LOOK_EVERY)),
    Effect.repeat({ until: (isSame) => isSame, times: MOST_LOOKS }),
  );

const failureFindings = Effect.fnUntraced(function* failureFindings(
  drawn: DrawnForm,
  before: string,
): Effect.fn.Return<readonly Diagnostic[]> {
  const { page } = drawn;
  const toasts = page.locator(FAILED_TOAST);
  const report = found(drawn, FAILURE_CHECK);
  const isTold = yield* settled(() => toasts.first().waitFor(PATIENCE));
  if (!isTold) {
    return [report("fails without telling the person")];
  }
  const words = yield* asked(() => toasts.allInnerTexts());
  const count = words.length.toString();
  const isRestored = yield* showsAgain(page, before);
  return Arr.getSomes([
    Option.liftPredicate(report(`tells its failure ${count} times`), () => words.length !== ONCE),
    Option.liftPredicate(
      report("tells its failure without a trace id"),
      () =>
        !pipe(
          words,
          Arr.every((text) => TRACE_ID.test(text)),
        ),
    ),
    Option.liftPredicate(
      report("leaves on the screen what it showed before it failed"),
      () => !isRestored,
    ),
  ]);
});

const closed = (close: Locator): Effect.Effect<boolean> => settled(() => close.click(PATIENCE));

const closedToasts = (page: Page): Effect.Effect<void> =>
  asked(() => page.locator('[data-slot="toast-close"]').all()).pipe(
    Effect.flatMap((closes) => Effect.forEach(closes, closed, SEQUENTIAL)),
    Effect.asVoid,
  );

const isDoneAgain = (drawn: DrawnForm): Effect.Effect<boolean> =>
  Effect.suspend(() => {
    const isCall = isCallOf(drawn);
    const answered = drawn.page.waitForResponse((response) => isCall(new URL(response.url())));
    const answer = Effect.tryPromise({ try: () => answered, catch: () => "no answer" });
    return submitted(drawn).pipe(
      Effect.andThen(answer),
      Effect.map((response) => response.ok()),
      Effect.orElseSucceed(() => false),
    );
  });

const successFindings = Effect.fnUntraced(function* successFindings(
  drawn: DrawnForm,
): Effect.fn.Return<readonly Diagnostic[]> {
  const { page, service } = drawn;
  yield* closedToasts(page);
  const isDone = yield* isDoneAgain(drawn);
  if (!isDone || service.notice !== NOTICE_KIND.told) {
    return [];
  }
  const notice = page.locator(`${TOAST}:not([data-type="error"])`);
  const isTold = yield* settled(() => notice.first().waitFor(PATIENCE));
  if (isTold) {
    return [];
  }
  return [found(drawn, SUCCESS_CHECK)("succeeds without showing its success notice")];
});

const sentWhileDown = Effect.fnUntraced(function* sentWhileDown(
  drawn: DrawnForm,
): Effect.fn.Return<Option.Option<readonly Diagnostic[]>> {
  const { page, service } = drawn;
  const isCall = isCallOf(drawn);
  const before = yield* restOf(page);
  const samples = yield* jsonSamplesOf(service.args ?? {}, SAMPLES);
  yield* asked(() => page.route(isCall, (route) => route.fulfill(REFUSAL)));
  const accepted = yield* Effect.findFirst(samples, isSentWith(drawn));
  const findings = yield* Option.match(accepted, {
    onNone: () => Effect.succeedNone,
    onSome: () => failureFindings(drawn, before).pipe(Effect.asSome),
  });
  yield* asked(() => page.unroute(isCall));
  return findings;
});

const sentFindings = Effect.fnUntraced(function* sentFindings(
  drawn: DrawnForm,
): Effect.fn.Return<readonly Diagnostic[]> {
  const failures = yield* sentWhileDown(drawn);
  if (Option.isSome(failures)) {
    const successes = yield* successFindings(drawn);
    return [...failures.value, ...successes];
  }
  yield* Effect.logWarning(
    `The form of ${drawn.service.key} on ${drawn.label} sent none of the generated arguments, so its notices and its rollback were not checked.`,
  );
  return [];
});

const formFindings = Effect.fnUntraced(function* formFindings(
  drawn: DrawnForm,
): Effect.fn.Return<readonly Diagnostic[]> {
  const inputs = yield* inputFindings(drawn);
  const sent = yield* sentFindings(drawn);
  return [...inputs, ...sent];
});

/** @internal */
export const formsIn = Effect.fnUntraced(function* formsIn(
  opened: OpenedPage,
  services: readonly Service[],
): Effect.fn.Return<readonly Diagnostic[]> {
  const forms = yield* asked(() => opened.page.locator(FORM).all());
  const drawn = yield* Effect.forEach(
    forms,
    (form) =>
      asked(() => form.getAttribute(COMMAND_MARK)).pipe(
        Effect.map((key) =>
          pipe(
            services,
            Arr.findFirst((service) => service.key === key),
            Option.map((service) => ({ ...opened, form, service })),
          ),
        ),
      ),
    SEQUENTIAL,
  );
  const findings = yield* Effect.forEach(Arr.getSomes(drawn), formFindings, SEQUENTIAL);
  return Arr.flatten(findings);
});

type App = AppGraphOf["apps"][number];

const pageFindings =
  (context: BrowserContext, run: Run, services: readonly Service[]) =>
  (app: App): ((path: string) => Effect.Effect<readonly Diagnostic[]>) =>
    Effect.fnUntraced(function* ran(path: string): Effect.fn.Return<readonly Diagnostic[]> {
      const { page } = yield* openedIn(context);
      const url = urlOf(new URL(run.base, run.origin), { path, lang: app.defaultLocale });
      yield* asked(() => page.goto(url, { waitUntil: "domcontentloaded" }));
      yield* done(page).pipe(Effect.ignore);
      const findings = yield* formsIn({ page, label: path, base: run.base }, services);
      yield* asked(() => page.close());
      return findings;
    });

/** @internal */
export const commandFindings =
  (browser: Browser, run: Run, services: readonly Service[]) =>
  ([app, paths]: readonly [App, readonly string[]]): Effect.Effect<readonly Diagnostic[]> => {
    const scheme = pipe(
      Arr.head(app.colorSchemes),
      Option.getOrElse(() => "light" as const),
    );
    return Effect.acquireUseRelease(
      contextFor(browser, run, scheme),
      (context) =>
        Effect.forEach(paths, pageFindings(context, run, services)(app), SEQUENTIAL).pipe(
          Effect.map(Arr.flatten),
        ),
      (context) => asked(() => context.close()),
    );
  };
