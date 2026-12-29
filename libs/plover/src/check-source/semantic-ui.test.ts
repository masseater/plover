import { Array as Arr, Effect } from "effect";
import { expect, test } from "vite-plus/test";

import { semanticGate } from "./semantic-ui.ts";
import { findingsIn } from "./source-gate.ts";

/** @hime5 plover.semantic-ui.test.operations */
const OPERATIONS = 4;

const invariantsOf = (code: string): Promise<readonly string[]> =>
  findingsIn(semanticGate, "/app/src/page.ts", code).pipe(
    Effect.map(Arr.map(({ invariantId }) => invariantId)),
    Effect.runPromise,
  );

test("a click, a press or a key handler on an element that is not a control fails the build", () =>
  expect(
    invariantsOf(`
      html.div.on("click", Clicked());
      html.span.attr("role", "button").on("pointerdown", Pressed());
      html.li.key(id).on("keydown", Typed());
      html.section.children(child).on("dblclick", Opened());
    `),
  ).resolves.toStrictEqual(Arr.replicate("plover/semantic-ui/operation", OPERATIONS)));

test("controls, hover and parts of the design system keep their handlers", () =>
  expect(
    invariantsOf(`
      html.input.on("keydown", Typed());
      html.textarea.on("keyup", Typed());
      html.div.on("pointerenter", Hovered());
      Button(html, { onPress: Clicked() }).on("click", Clicked());
      node.addEventListener("click", clicked);
    `),
  ).resolves.toStrictEqual([]));
