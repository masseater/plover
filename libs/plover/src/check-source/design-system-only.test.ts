import { Array as Arr, Effect, FileSystem, Path } from "effect";
import type { PlatformError } from "effect";
import { expect, test } from "vite-plus/test";

import { nodeServices } from "#/node-services.ts";

import { designGate, paintsItself } from "./design-system-only.ts";
import { handWrittenSheets } from "./hand-written-sheets.ts";
import { findingsIn } from "./source-gate.ts";

/** @hime5 plover.design-system-only.test.counts */
const COUNT = {
  imports: 3,
  loads: 5,
  elements: 8,
  looks: 4,
  sheets: 2,
  domLooks: 5,
  created: 2,
} as const;

const invariantsOf = (code: string): Promise<readonly string[]> =>
  findingsIn(designGate, "/app/src/page.ts", code).pipe(
    Effect.map(Arr.map(({ invariantId }) => invariantId)),
    Effect.runPromise,
  );

test("importing the kit, the old UI package or a class helper directly fails the build", () =>
  expect(
    invariantsOf(`
      import { Dialog } from "effect/ui/kit";
      import { buttonVariants } from "@r_masseater/react-ui/button-variants";
      import { cva } from "class-variance-authority";
    `),
  ).resolves.toStrictEqual(Arr.replicate("plover/design-system-only/import", COUNT.imports)));

test("a part of dorvelin or the kit fails the build however it is loaded", () =>
  expect(
    invariantsOf(`
      import { Tree as Files } from "@r_masseater/dorvelin";
      import * as kit from "effect/ui/kit";
      export { Rating } from "@r_masseater/dorvelin";
      export * from "@r_masseater/dorvelin";
      const parts = import("effect/ui/kit");
    `),
  ).resolves.toStrictEqual(Arr.replicate("plover/design-system-only/import", COUNT.loads)));

test("events, helpers, behaviors and the agent of dorvelin and the kit pass", () =>
  expect(
    invariantsOf(`
      import { Toaster, SelectEvents, makeComboboxFilter } from "effect/ui/kit";
      import { Confirmer, treeEvents, treeFromPaths } from "@r_masseater/dorvelin";
      import { TrackHold } from "@r_masseater/dorvelin/behaviors";
      import { makeAgent, registerWebMcp } from "@r_masseater/dorvelin/agent";
    `),
  ).resolves.toStrictEqual([]));

test("bare controls, headings, tables and links fail the build", () =>
  expect(
    invariantsOf(`
      html.main.children(
        html.button.children(label),
        html.input.attr("type", "search"),
        html.h1.children(title),
        html.table.children(html.tr.children(html.td.children(cell))),
        html.a.attr("href", "/"),
      );
    `),
  ).resolves.toStrictEqual(Arr.replicate("plover/design-system-only/raw-element", COUNT.elements)));

test("a class, a style or a class attribute written by the app fails the build", () =>
  expect(
    invariantsOf(`
      html.div.class("flex gap-2");
      html.div.style({ color: "red" });
      html.div.attr("class", "card");
      html.div.attrs({ style: "color: red" });
    `),
  ).resolves.toStrictEqual(Arr.replicate("plover/design-system-only/look", COUNT.looks)));

test("a class, a class list, an inline style or a class attribute set on a DOM node fails the build", () =>
  expect(
    invariantsOf(`
      node.className = "card";
      node.classList.add("card");
      node.style.height = "4px";
      node.style.setProperty("--x", "1");
      node.setAttribute("style", "color: red");
    `),
  ).resolves.toStrictEqual(Arr.replicate("plover/design-system-only/dom-look", COUNT.domLooks)));

test("a control or heading created with createElement fails the build", () =>
  expect(
    invariantsOf(`
      document.createElement("button");
      document.createElement("h2");
      document.createElement("canvas");
      document.createElement(tag);
    `),
  ).resolves.toStrictEqual(Arr.replicate("plover/design-system-only/raw-element", COUNT.created)));

test("parts of the design system, layout elements and elements handed to a kit part pass", () =>
  expect(
    invariantsOf(`
      import { Button, Dialog, Heading, Stack } from "@r_masseater/plover/ui";
      Stack(html.section, { gap: "md" }).children(
        Heading(html, { level: 1 }).children(title),
        Button(html, { onPress: Clicked() }).children(label),
        html.p.attr("id", "count").children(count),
        Dialog(html, { view: (dialog) => dialog.trigger(html.button).children(open) }),
        Toggles(html, {
          view: (group) => group.item({ element: html.button.key("a"), value: "a" }).children(open),
        }),
      );
    `),
  ).resolves.toStrictEqual([]));

test("importing a style sheet from the app or a workspace library fails the build", () =>
  expect(
    invariantsOf(`
      import "./styles.css";
      import "@r_masseater/sloppedia/styles.css?inline";
    `),
  ).resolves.toStrictEqual(Arr.replicate("plover/design-system-only/style-sheet", COUNT.sheets)));

test("a hand-written style sheet under src is found unless it belongs to an act", () =>
  Effect.gen(function* written() {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const root = yield* fs.makeTempDirectoryScoped();
    yield* fs.makeDirectory(path.join(root, "src", "ui"), { recursive: true });
    yield* fs.writeFileString(path.join(root, "src", "ui", "card.css"), ".card {}");
    yield* fs.writeFileString(path.join(root, "src", "ui", "intro.css"), ".intro {}");
    yield* fs.writeFileString(path.join(root, "src", "ui", "intro.act.ts"), "");
    yield* fs.writeFileString(path.join(root, "src", "app.ts"), "");
    return yield* handWrittenSheets(root);
  }).pipe(Effect.scoped, Effect.provide(nodeServices), Effect.runPromise, (found) =>
    expect(found).resolves.toStrictEqual(["src/ui/card.css"]),
  ));

const widgetFile = (
  manifest: string,
): Effect.Effect<boolean, PlatformError.PlatformError, FileSystem.FileSystem | Path.Path> =>
  Effect.gen(function* widget() {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const root = yield* fs.makeTempDirectoryScoped();
    yield* fs.makeDirectory(path.join(root, "src"), { recursive: true });
    yield* fs.writeFileString(path.join(root, "package.json"), manifest);
    yield* fs.writeFileString(path.join(root, "src", "mount.ts"), "");
    return yield* paintsItself(path.join(root, "src", "mount.ts"));
  }).pipe(Effect.scoped);

test("only a workspace that declares itself a widget may import its own style sheet", () =>
  Effect.gen(function* painted() {
    const manifests = [
      '{ "plover": { "widget": true } }',
      '{ "name": "app" }',
      '{ "plover": { "widget": false } }',
    ];
    const widgets = yield* Effect.forEach(manifests, widgetFile, { concurrency: 1 });

    expect(widgets).toStrictEqual([true, false, false]);
  }).pipe(Effect.provide(nodeServices), Effect.runPromise));
