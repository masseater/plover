import { layer } from "@effect/vitest";
import { Array as Arr, Effect, Record as Rec, pipe } from "effect";
import { expect } from "vite-plus/test";

import { acted, lines, listed, pressed, reaches, searched } from "./operate.ts";
import { stageBrowser, staged, told } from "./stage-page.ts";

/** @hime5 dorvelin.stage.agent.test-options */
const TOGETHER = { concurrent: true, timeout: 60_000 };

/** @hime5 dorvelin.stage.agent.typed */
const TYPED = "typed by the agent";

/** @hime5 dorvelin.stage.agent.offers-tools */
const offersTools = Effect.gen(function* offersTools() {
  const page = yield* staged("select");
  const tools = yield* lines(page, "tools");

  expect(tools).toStrictEqual(["screen_list true", "screen_search true", "screen_act false"]);
});

/** @hime5 dorvelin.stage.agent.hides-marked */
const hidesMarked = Effect.gen(function* hidesMarked() {
  const page = yield* staged("marked");
  const { parts } = yield* listed(page);
  const shown = pipe(
    parts,
    Arr.map(({ name, value = "none" }) => [name, value]),
  );
  const { steps } = yield* acted(page, [{ part: "Internal note", value: "x" }]);

  expect([shown, steps]).toMatchObject([
    [
      ["Access key", "[redacted]"],
      ["Remove all", "none"],
      ["Star", false],
    ],
    [{ outcome: "not-found" }],
  ]);
});

/** @hime5 dorvelin.stage.agent.keeps-secrets */
const keepsSecrets = Effect.gen(function* keepsSecrets() {
  const page = yield* staged("password");
  const written = yield* acted(page, [{ part: "Password", value: TYPED }]);
  const checked = yield* acted(page, [{ part: "Password", expect: TYPED }]);
  const { parts } = yield* listed(page);

  expect([written.ok, checked.steps, parts]).toMatchObject([
    true,
    [{ outcome: "unmatched", reason: "the value is secret" }],
    [{ kind: "password-input", value: "[redacted]" }],
  ]);
});

/** @hime5 dorvelin.stage.agent.waits-for-person */
const waitsForPerson = Effect.gen(function* waitsForPerson() {
  const page = yield* staged("marked");
  const declined = yield* acted(page, [{ part: "Remove all" }]);
  const before = yield* Effect.promise(() => page.locator("output").textContent());
  yield* told(page, "answers", [true]);
  const confirmed = yield* acted(page, [{ part: "Remove all" }]);
  const after = yield* Effect.promise(() => page.locator("output").textContent());

  expect([declined.steps, before, confirmed.ok, after]).toMatchObject([
    [{ outcome: "needs-person", reason: "This cannot be undone" }],
    "",
    true,
    "removed",
  ]);
});

/** @hime5 dorvelin.stage.agent.reports-refusal */
const reportsRefusal = Effect.gen(function* reportsRefusal() {
  const page = yield* staged("marked");
  const { ok, steps } = yield* acted(page, [{ part: "Star", value: true }, { part: "Remove all" }]);

  expect([ok, steps]).toMatchObject([false, [{ outcome: "refused" }]]);
});

/** @hime5 dorvelin.stage.agent.obeys-permission */
const obeysPermission = Effect.gen(function* obeysPermission() {
  const page = yield* staged("calendar");
  const { steps } = yield* acted(page, [
    { part: "calendar-1", action: "month", value: "2027-01-01" },
  ]);

  expect(steps).toMatchObject([{ outcome: "denied" }]);
});

/** @hime5 dorvelin.stage.agent.opens-doors */
const opensDoors = Effect.gen(function* opensDoors() {
  const page = yield* staged("enclosed");
  const missing = yield* acted(page, [{ part: "Bluetooth", value: true }]);
  const before = yield* acted(page, [{ part: "Pages", expect: "general" }]);
  const found = yield* acted(page, [{ part: "Settings > Wi-Fi", value: true, expect: true }]);

  expect([missing.steps, before.ok, found.ok]).toMatchObject([
    [{ outcome: "not-found" }],
    true,
    true,
  ]);
});

/** @hime5 dorvelin.stage.agent.checks-midway */
const checksMidway = Effect.gen(function* checksMidway() {
  const page = yield* staged("checkboxGroup");
  const { steps } = yield* acted(page, [
    { part: "Monday", value: true },
    { part: "Open days", expect: ["mon"] },
    { part: "Open days", expect: ["tue"] },
    { part: "Tuesday", value: true },
  ]);

  expect(
    pipe(
      steps,
      Arr.map(({ outcome }) => outcome),
    ),
  ).toStrictEqual(["done", "matched", "unmatched"]);
});

/** @hime5 dorvelin.stage.agent.searches-options */
const searchesOptions = Effect.gen(function* searchesOptions() {
  const page = yield* staged("select");
  const { options } = yield* searched(page, { part: "Fruit", text: "pe" });
  const disabled = yield* acted(page, [{ part: "Fruit", value: ["plum"] }]);
  const unknown = yield* acted(page, [{ part: "Fruit", value: ["mango"] }]);

  expect([options, disabled.steps, unknown.steps]).toMatchObject([
    [{ value: "pear" }],
    [{ outcome: "invalid" }],
    [{ outcome: "invalid" }],
  ]);
});

/** @hime5 dorvelin.stage.agent.tells-who */
const tellsWho = Effect.gen(function* tellsWho() {
  const page = yield* staged("checkbox");
  yield* Effect.promise(() => page.locator("button").focus());
  yield* pressed(page, ["Space"]);
  yield* reaches(page, { part: "Terms", expect: true });
  yield* acted(page, [{ part: "Terms", value: false }]);
  const heard = yield* lines(page, "heard");

  expect(heard).toStrictEqual(["person checkbox Toggled", "agent checkbox Toggled"]);
});

/** @hime5 dorvelin.stage.agent.confirms-anywhere */
const confirmsAnywhere = Effect.gen(function* confirmsAnywhere() {
  const page = yield* staged("notices");
  yield* Effect.promise(() => page.locator("button", { hasText: "Remove" }).first().click());
  yield* Effect.promise(() => page.getByRole("alertdialog").waitFor());
  const answered = yield* acted(page, [{ part: "Remove the note?", value: true }]);
  yield* Effect.promise(() => page.getByText("remove true").waitFor());

  expect(answered.ok).toBe(true);
});

/** @hime5 dorvelin.stage.agent.follows-toasts */
const followsToasts = Effect.gen(function* followsToasts() {
  const page = yield* staged("notices");
  yield* Effect.promise(() => page.getByText("Save", { exact: true }).click());
  yield* Effect.promise(() => page.getByText("Saving", { exact: true }).waitFor());
  yield* Effect.promise(() => page.getByText("Saved", { exact: true }).waitFor());
  const undone = yield* acted(page, [{ part: "Notifications", action: "press", value: "save" }]);
  yield* Effect.promise(() => page.getByText("undone").waitFor());

  expect(undone.ok).toBe(true);
});

/** @hime5 dorvelin.stage.agent.laws */
const LAWS = {
  "offers its tools over WebMCP": offersTools,
  "leaves out hidden parts": hidesMarked,
  "never reads a secret back": keepsSecrets,
  "waits for a person where the app asks for one": waitsForPerson,
  "reports what the app refused and stops": reportsRefusal,
  "obeys the permissions of the app": obeysPermission,
  "opens tabs and dialogs to reach a part by name": opensDoors,
  "checks values between steps": checksMidway,
  "searches options and rejects closed ones": searchesOptions,
  "tells a person from an agent in the records": tellsWho,
  "answers a question asked from anywhere": confirmsAnywhere,
  "follows a toast through its promise": followsToasts,
} as const;

layer(stageBrowser, { excludeTestServices: true, timeout: TOGETHER.timeout })("agent", (it) => {
  it.effect.each(Rec.toEntries(LAWS))("%s", ([, law]) => law, TOGETHER);
});
