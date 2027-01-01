import { Array as Arr, Effect, pipe } from "effect";
import type { Page, Route } from "playwright-core";
import { expect, test } from "vite-plus/test";

import { launchedBrowser } from "#/serve-built-app/index.ts";

import { formsIn } from "./command-oracle.ts";
import type { Service } from "./service-calls.ts";

/** @hime5 plover.harness.command-oracle.test.add */
const ADD: Service = {
  key: "Add",
  method: "POST",
  shape: "effect",
  access: "owner",
  notice: "told",
  args: {
    type: "object",
    properties: { title: { type: "string", minLength: 1, maxLength: 20 } },
    required: ["title"],
  },
  dataClasses: [],
  invalidates: [],
};

const drawn = (script: string): string => `
<main>
  <ul id="list"><li>first</li></ul>
  <form data-command="Add" novalidate><input name="title" required><button>Add</button></form>
</main>
<script>
  const form = document.querySelector("form");
  const field = form.elements.title;
  const list = document.querySelector("#list");
  const toast = (type, text) => {
    const card = document.createElement("div");
    card.dataset.slot = "toast-root";
    if (type) card.dataset.type = type;
    card.textContent = text;
    const close = document.createElement("button");
    close.dataset.slot = "toast-close";
    close.onclick = () => card.remove();
    card.append(close);
    document.body.append(card);
  };
  form.onsubmit = async (event) => { event.preventDefault(); ${script} };
</script>`;

/** @hime5 plover.harness.command-oracle.test.sound */
const SOUND = `
  if (field.value === "") return field.setAttribute("aria-invalid", "true");
  field.removeAttribute("aria-invalid");
  const item = document.createElement("li");
  item.textContent = field.value;
  list.append(item);
  const answer = await fetch("/_api/Add", { method: "POST", body: field.value });
  if (answer.ok) return toast("", "Added");
  item.remove();
  toast("error", "Failed " + "0af7651916cd43dd8448eb211c80319c");`;

/** @hime5 plover.harness.command-oracle.test.careless */
const CARELESS = `
  const item = document.createElement("li");
  item.textContent = "x" + field.value;
  list.append(item);
  const answer = await fetch("/_api/Add", { method: "POST", body: field.value });
  if (!answer.ok) toast("error", "Failed");`;

/** @hime5 plover.harness.command-oracle.test.patient */
const PATIENT = 120_000;

const answered =
  (script: string) =>
  (route: Route): Promise<void> => {
    if (route.request().method() === "POST") {
      return route.fulfill({ status: 200, body: "{}" });
    }
    return route.fulfill({ contentType: "text/html", body: drawn(script) });
  };

const served = (page: Page, script: string): Effect.Effect<void> =>
  Effect.promise(() => page.route("**/*", answered(script))).pipe(
    Effect.andThen(Effect.promise(() => page.goto("http://localhost/"))),
  );

const brokenBy = (script: string): Promise<readonly string[]> =>
  Effect.gen(function* broken() {
    const browser = yield* launchedBrowser;
    const page = yield* Effect.promise(() => browser.newPage());
    yield* served(page, script);
    const findings = yield* formsIn({ page, label: "/", base: "/" }, [ADD]);
    return pipe(
      findings,
      Arr.map(({ invariantId, problem }) => `${invariantId} ${problem}`),
    );
  }).pipe(Effect.scoped, Effect.runPromise);

test(
  "a form that checks its fields and tells how its command ended breaks nothing",
  { timeout: PATIENT },
  () => expect(brokenBy(SOUND)).resolves.toStrictEqual([]),
);

test(
  "a form that sends empty fields, keeps what failed and hides the end of its command is reported",
  { timeout: PATIENT },
  () =>
    expect(brokenBy(CARELESS)).resolves.toStrictEqual([
      "plover:oracle/command-input Add on / accepts an empty required field",
      "plover:oracle/command-failure Add on / tells its failure without a trace id",
      "plover:oracle/command-failure Add on / leaves on the screen what it showed before it failed",
      "plover:oracle/command-success Add on / succeeds without showing its success notice",
    ]),
);
