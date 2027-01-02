import { Effect } from "effect";
import { Story } from "effect/ui/testing";
import { expect, test } from "vite-plus/test";

import { EXAMPLES } from "#/inspect/inspection/index.ts";
import { Opened, OpenFile } from "#/inspect/open-file/index.ts";

import { INITIAL, InspectMessage } from "./inspect-model.ts";
import { InspectPageNoDeps } from "./inspect-page.ts";

/** @hime5 injection-bisect-demo.inspect-page.test.file */
const FILE = new File(["csv"], "mail.csv");

/** @hime5 injection-bisect-demo.inspect-page.test.read */
const READ = Opened.Read({
  name: FILE.name,
  text: "from the file",
  format: "csv",
  unreadable: [{ name: "image.png", reason: "not text" }],
});

/** @hime5 injection-bisect-demo.inspect.inspect-page-test.chosen */
const chosen = Story.make(InspectPageNoDeps, {}).pipe(
  Effect.map((steps) => steps.send(InspectMessage.ChoseFiles({ files: [FILE] }))),
);

test("editing the text of a file forgets which parts of the file could not be read", () =>
  Effect.gen(function* edited() {
    const steps = yield* chosen;
    steps.resolve(OpenFile, READ).send(InspectMessage.EditedText({ text: "typed" }));

    expect(steps.model).toStrictEqual({ ...INITIAL, text: "typed", format: "csv" });
  }).pipe(Effect.scoped, Effect.runPromise));

test("a file that finishes opening after the text was edited does not replace the text", () =>
  Effect.gen(function* late() {
    const steps = yield* chosen;
    steps.send(InspectMessage.EditedText({ text: "typed" })).resolve(OpenFile, READ);

    expect(steps.model).toStrictEqual({ ...INITIAL, text: "typed" });
  }).pipe(Effect.scoped, Effect.runPromise));

test("an example picked after a file is read as any format again", () =>
  Effect.gen(function* picked() {
    const steps = yield* chosen;
    const [{ name }] = EXAMPLES;
    steps.resolve(OpenFile, READ).send(InspectMessage.PickedExample({ name }));

    expect(steps.model).toStrictEqual(INITIAL);
  }).pipe(Effect.scoped, Effect.runPromise));
