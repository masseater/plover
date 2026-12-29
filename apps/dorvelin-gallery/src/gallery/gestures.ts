import {
  TrackArea,
  TrackCells,
  TrackConnect,
  TrackLasso,
  TrackMove,
  TrackSpans,
  TrackSwipeActions,
  TrackTreeDrag,
  TrackViewport,
  cellMark,
  cellsEvents,
  editedSpan,
  inViewport,
  isInRange,
  isSettled,
  movedBox,
  movedInTree,
  resizedBox,
} from "@r_masseater/dorvelin/behaviors";
import type {
  boxSchema,
  cellRangeSchema,
  dragSchema,
  linkSchema,
  phaseSchema,
  swipeSideSchema,
} from "@r_masseater/dorvelin/behaviors";
import { Array as Arr, Option, Predicate, pipe } from "effect";
import { Mount } from "effect/ui";

import { said, stateless } from "#/flag.ts";
import { HUNDRED, ONE, TWO, ZERO } from "#/numbers.ts";
import { scene } from "#/scene.ts";

/** @hime5 dorvelin-gallery.canvas */
const CANVAS = { position: "relative", width: "400px", height: "200px" };

/** @hime5 dorvelin-gallery.start-box */
const START = { x: 20, y: 20, width: 80, height: 40 };

const placedBox = (): ReturnType<typeof boxSchema>["Type"] => START;

/** @hime5 dorvelin-gallery.board */
const BOARD = { within: { x: 0, y: 0, width: 400, height: 200 } } as const;

const pixels = (value: number): string => `${value}px`;

/** @hime5 dorvelin-gallery.moving */
interface Moving {
  readonly box: ReturnType<typeof boxSchema>["Type"];
  readonly from: ReturnType<typeof boxSchema>["Type"];
}

const placedAt = (box: ReturnType<typeof boxSchema>["Type"]): Readonly<Record<string, string>> => ({
  position: "absolute",
  left: pixels(box.x),
  top: pixels(box.y),
  width: pixels(box.width),
  height: pixels(box.height),
});

const boxAfter = (
  box: ReturnType<typeof boxSchema>["Type"],
  phase: ReturnType<typeof phaseSchema>["Type"],
): Partial<Moving> => {
  if (isSettled(phase)) {
    return { box, from: box };
  }
  return { box };
};

const trackedBox = <Msg>(
  after: (drag: ReturnType<typeof dragSchema>["Type"]) => ReturnType<typeof boxSchema>["Type"],
  set: (patch: Partial<Moving>) => Msg,
): Mount.Issued<Msg, never, HTMLElement, ReturnType<typeof dragSchema>["Type"]> =>
  pipe(
    TrackMove({ step: 10 }),
    Mount.map((drag) => set(boxAfter(after(drag), drag.phase))),
  );

/** @hime5 dorvelin-gallery.movable */
const movable = scene({
  init: { box: placedBox(), from: placedBox(), clicks: 0 },
  view: (html, { box, from, clicks }, set) => {
    const tracked = trackedBox((drag) => movedBox(from, drag, BOARD), set);
    const card = html.button
      .attr("aria-label", "Card")
      .style(placedAt(box))
      .on("click", set({ clicks: clicks + ONE }))
      .onMount(tracked);
    return html.div.style(CANVAS).children(card, html.output.children(`${clicks} clicks`));
  },
});

/** @hime5 dorvelin-gallery.resizable-box */
const resizableBox = scene({
  init: { box: placedBox(), from: placedBox() },
  view: (html, { box, from }, set) => {
    const tracked = trackedBox(
      ({ dx, dy }) => resizedBox(from, { edge: "bottom-right", dx, dy }, BOARD),
      set,
    );
    const grip = html.button
      .attr("aria-label", "Resize from the bottom right")
      .style({ position: "absolute", right: "0px", bottom: "0px" })
      .onMount(tracked);
    const card = html.div.attr("data-box", "").style(placedAt(box));
    return html.div.style(CANVAS).children(card.children(grip));
  },
});

/** @hime5 dorvelin-gallery.area */
const area = scene({
  init: { x: 0.5, y: 0.5 },
  view: (html, { x, y }, set) => {
    const tracked = pipe(
      TrackArea({ x, y }),
      Mount.map((point) => set({ x: point.x, y: point.y })),
    );
    const pad = html.div
      .attrs({ role: "group", tabindex: "0", "aria-label": `Pad ${x} ${y}` })
      .style({ width: "200px", height: "100px" })
      .onMount(tracked);
    return html.div.children(pad);
  },
});

/** @hime5 dorvelin-gallery.viewport */
const viewport = scene({
  init: { camera: { x: 0, y: 0, zoom: 1 } },
  view: (html, { camera }, set) => {
    const place = inViewport(camera, { x: 40, y: 40 });
    const note = html.div
      .style({ transform: `translate(${camera.x}px, ${camera.y}px) scale(${camera.zoom})` })
      .children("Note");
    const tracked = pipe(
      TrackViewport({ ...camera, minZoom: 0.5, maxZoom: 4 }),
      Mount.map((next) => set({ camera: next })),
    );
    return html.div
      .attrs({ role: "group", tabindex: "0", "aria-label": "Canvas" })
      .attr("data-camera", `${camera.x} ${camera.y} ${camera.zoom} ${place.x}`)
      .style({ ...CANVAS, overflow: "hidden" })
      .onMount(tracked)
      .children(note);
  },
});

const noLink = (): ReturnType<typeof linkSchema>["Type"] | null => stateless();

/** @hime5 dorvelin-gallery.connect */
const connect = scene({
  init: { link: noLink(), made: "" },
  view: (html, { link, made }, set) => {
    const ports = pipe(
      ["a", "b"],
      Arr.map((id) => html.button.attrs({ "data-port": id }).children(`Port ${id}`)),
    );
    const tracked = pipe(
      TrackConnect({}),
      Mount.map((next) => {
        if (isSettled(next.phase)) {
          return set({ link: noLink(), made: `${next.from} ${next.to ?? "nowhere"}` });
        }
        return set({ link: next });
      }),
    );
    return html.div
      .style(CANVAS)
      .attr("data-linking", String(Predicate.isNotNull(link)))
      .onMount(tracked)
      .children(...ports, html.output.children(made));
  },
});

const percent = (part: number): string => `${Math.round(part * HUNDRED)}%`;

/** @hime5 dorvelin-gallery.spans */
const spans = scene({
  init: { span: { start: 0.2, end: 0.5 }, from: { start: 0.2, end: 0.5 } },
  view: (html, { span, from }, set) => {
    const grips = pipe(
      ["start", "end"],
      Arr.map((grip) =>
        html.button.attrs({ "data-span": "clip", "data-span-grip": grip, "aria-label": grip }),
      ),
    );
    const clip = html.div
      .attrs({ "data-span": "clip", role: "group", tabindex: "0", "aria-label": "Clip" })
      .style({ marginLeft: percent(span.start), width: percent(span.end - span.start) })
      .children(...grips);
    const tracked = pipe(
      TrackSpans({ step: 0.1 }),
      Mount.map((pull) => {
        const next = editedSpan(from, pull, { step: 0.1, shortest: 0.1 });
        if (isSettled(pull.phase)) {
          return set({ span: next, from: next });
        }
        return set({ span: next });
      }),
    );
    return html.div
      .style(CANVAS)
      .attr("data-value", `${percent(span.start)} ${percent(span.end)}`)
      .onMount(tracked)
      .children(clip);
  },
});

/** @hime5 dorvelin-gallery.lasso */
const lasso = scene({
  init: { picked: "" },
  view: (html, { picked }, set) => {
    const items = pipe(
      ["a", "b", "c"],
      Arr.map((id) =>
        html.span
          .attr("data-lasso-item", id)
          .style({ display: "inline-block", margin: "30px" })
          .children(id),
      ),
    );
    const tracked = pipe(
      TrackLasso(),
      Mount.map((told) => set({ picked: pipe(told.picked, Arr.join(" ")) })),
    );
    return html.div
      .attrs({ role: "group", tabindex: "0", "aria-label": "Shapes" })
      .attr("data-picked", picked)
      .style(CANVAS)
      .onMount(tracked)
      .children(...items);
  },
});

const noRange = (): ReturnType<typeof cellRangeSchema>["Type"] | null => stateless();

/** @hime5 dorvelin-gallery.cells */
const cells = scene({
  init: { range: noRange(), copied: "" },
  view: (html, { range, copied }, set) => {
    const rows = pipe(
      Arr.range(ZERO, TWO),
      Arr.map((row) => {
        const drawn = pipe(
          Arr.range(ZERO, TWO),
          Arr.map((column) =>
            html.td
              .attrs({
                role: "gridcell",
                "data-cell": cellMark({ row, column }),
                "aria-selected": said(isInRange(range, { row, column })),
              })
              .children(`${row}-${column}`),
          ),
        );
        return html.tr.children(...drawn);
      }),
    );
    const tracked = pipe(
      TrackCells({ rows: 3, columns: 3, range }),
      Mount.map((told) =>
        cellsEvents().match(told, {
          Selected: (selected) => set({ range: selected.range }),
          Copied: ({ text }) => set({ copied: text }),
        }),
      ),
    );
    const grid = html.table
      .attrs({ role: "grid", tabindex: "0", "aria-label": "Cells", "aria-multiselectable": "true" })
      .onMount(tracked)
      .children(html.tbody.children(...rows));
    return html.div.children(grid, html.output.children(copied));
  },
});

/** @hime5 dorvelin-gallery.page */
interface Page {
  readonly value: string;
  readonly children?: readonly Page[] | undefined;
}

const pages = (): readonly Page[] => [
  { value: "one", children: [{ value: "one-a" }] },
  { value: "two", children: [{ value: "two-a" }] },
  { value: "three" },
];

const drawnPages = (tree: readonly Page[]): string =>
  pipe(
    tree,
    Arr.map(({ value, children = [] }) =>
      pipe(
        Option.liftPredicate(children, Arr.isReadonlyArrayNonEmpty),
        Option.match({
          onNone: () => value,
          onSome: (inner) => `${value}(${drawnPages(inner)})`,
        }),
      ),
    ),
    Arr.join(" "),
  );

/** @hime5 dorvelin-gallery.leveled-page */
interface LeveledPage {
  readonly value: string;
  readonly level: number;
}

const leveled = (tree: readonly Page[], level: number): readonly LeveledPage[] =>
  pipe(
    tree,
    Arr.flatMap(({ value, children = [] }) => [
      { value, level },
      ...leveled(children, level + ONE),
    ]),
  );

/** @hime5 dorvelin-gallery.tree-drag */
const treeDrag = scene({
  init: { tree: pages() },
  view: (html, { tree }, set) => {
    const rows = pipe(
      leveled(tree, ONE),
      Arr.map(({ value, level }) =>
        html.button
          .key(value)
          .attrs({ "data-tree-row": value, role: "treeitem", "aria-level": String(level) })
          .style({ display: "block", height: "30px" })
          .children(value),
      ),
    );
    const tracked = pipe(
      TrackTreeDrag({}),
      Mount.map((move) => {
        if (move.phase === "end") {
          return set({ tree: movedInTree(tree, move) });
        }
        return set({});
      }),
    );
    return html.div
      .attrs({ "data-order": drawnPages(tree), role: "tree", "aria-label": "Pages" })
      .onMount(tracked)
      .children(...rows);
  },
});

const noSide = (): ReturnType<typeof swipeSideSchema>["Type"] | null => stateless();

/** @hime5 dorvelin-gallery.swipe */
const swipe = scene({
  init: { offset: 0, opened: noSide() },
  view: (html, { offset, opened }, set) => {
    const actions = html.button.attr("data-swipe-side", "trailing").children("Delete");
    const row = html.div
      .attr("data-opened", opened ?? "")
      .style({ width: "300px", height: "40px", transform: `translateX(${offset}px)` })
      .children("Message");
    const tracked = pipe(
      TrackSwipeActions({ opened, trailingSize: 80 }),
      Mount.map((told) => set({ offset: told.offset, opened: told.opened })),
    );
    return html.div
      .style({ width: "300px", overflow: "hidden" })
      .onMount(tracked)
      .children(row, actions);
  },
});

/** @hime5 dorvelin-gallery.gestures */
export const GESTURES = {
  movable,
  resizableBox,
  area,
  viewport,
  connect,
  spans,
  lasso,
  cells,
  treeDrag,
  swipe,
} as const;
