import { layer } from "@effect/vitest";
import { Array as Arr, Effect, Record as Rec, pipe } from "effect";
import { expect } from "vite-plus/test";

import { SCENES } from "./gallery.ts";
import { BEHAVIORS } from "./gallery/behaviors.ts";
import { acted } from "./operate.ts";
import type { AskedStep } from "./operate.ts";
import { stageBrowser, staged } from "./stage-page.ts";

/** @hime5 dorvelin.stage.agent-parts.typed */
const TYPED = "typed by the agent";

/** @hime5 dorvelin.stage.agent-parts.test-options */
const TOGETHER = { concurrent: true, timeout: 60_000 };

const setTo = (part: string, value: unknown): readonly AskedStep[] => [
  { part, value, expect: value },
];

/** @hime5 dorvelin.stage.agent-parts.ratio */
const PANES = { left: 30, right: 70 };

/** @hime5 dorvelin.stage.agent-parts.asks */
const ASKS: Readonly<Record<string, readonly AskedStep[]>> = {
  accordion: [{ part: "accordion-1", action: "open", value: "tue", expect: ["tue"] }],
  alertDialog: setTo("Leave", true),
  autocomplete: setTo("Search", "pea"),
  button: [{ part: "Save" }],
  calendar: setTo("calendar-1", ["2026-11-10", "2026-11-11"]),
  carousel: [{ part: "Pictures", value: "Third", expect: "three" }],
  checkbox: setTo("Terms", true),
  checkboxGroup: setTo("Open days", ["mon", "tue"]),
  collapsible: setTo("Details", true),
  colorPicker: setTo("Ink", "#ff0000"),
  combobox: setTo("Fruits", ["pear", "fig"]),
  commandPalette: [{ part: "Commands", value: "open" }],
  contextMenu: [{ part: "report.pdf", action: "pick", value: "Copy" }],
  dateField: setTo("Birthday", "2026-01-31"),
  datePicker: setTo("Departure", "2026-11-28"),
  dateRangePicker: setTo("Stay", { start: "2026-12-01", end: "2026-12-04" }),
  dateTime: [{ part: "Starts", value: "2026-11-26T10:30" }],
  dialog: setTo("Open", true),
  drawer: setTo("Filter", true),
  fileDrop: [
    {
      part: "Choose files",
      action: "add",
      value: [{ name: "b.txt", text: "hello", type: "text/plain" }],
      expect: ["b.txt"],
    },
  ],
  form: [{ part: "Contact", action: "submit" }],
  imageCropper: [{ part: "Portrait", value: { zoom: 2 } }],
  inlineEdit: setTo("Title", "Plan"),
  listbox: setTo("Colours", ["green", "cyan"]),
  menu: [{ part: "Actions", action: "pick", value: "Copy" }],
  navigationLinks: [{ part: "Main", action: "follow", value: "#docs" }],
  navigationMenu: setTo("Site", "company"),
  numberField: [{ part: "Guests", value: 5, expect: 5 }],
  otp: [{ part: "Code", value: "1fa2" }],
  pagination: [{ part: "Pagination", value: 8, expect: 8 }],
  password: [{ part: "Password", value: TYPED }],
  popover: setTo("Sharing", true),
  previewCard: setTo("preview-card-1", true),
  radioGroup: setTo("Day", "tue"),
  rangeCalendar: setTo("range-calendar-1", { start: "2026-11-02", end: "2026-11-05" }),
  rating: [{ part: "Stars", value: 4, expect: 4 }],
  resizable: setTo("Panes", Rec.values(PANES)),
  scrollArea: [{ part: "scroll-area-1", action: "scroll", value: { top: 0 } }],
  searchSelect: [{ part: "Owner", value: "Bob", expect: ["bob"] }],
  segmented: setTo("Span", "week"),
  select: [{ part: "Fruit", value: ["Pear"], expect: ["pear"] }],
  slider: [{ part: "Volume", value: 0.6, expect: 0.6 }],
  sortableGroup: [{ part: "sortable-group-1", value: { id: "a", list: "done", index: 0 } }],
  sortableList: [{ part: "sortable-list-1", value: { from: 0, to: 2 } }],
  stepper: setTo("Checkout", "address"),
  switched: setTo("Alerts", true),
  tabs: setTo("Days", "tue"),
  textArea: setTo("Note", "Two\nlines"),
  textInput: setTo("Name", "Grace"),
  timeField: [{ part: "Alarm", value: "07:45" }],
  timeline: [{ part: "Order", value: "sent" }],
  toggle: setTo("Bold", true),
  toggleGroup: setTo("Shown days", ["tue"]),
  tokenInput: setTo("Message", "Hello"),
  toolbar: [{ part: "Edit", value: "paste" }],
  tooltip: setTo("Find", true),
  tree: setTo("Files", ["README.md"]),
  triggerMenu: [{ part: "token-input-1", value: "Hello", expect: "Hello" }],
  virtualGrid: [{ part: "Sheet", value: { top: 500, left: 90 } }],
  virtualList: [{ part: "virtual-list-1", value: { top: 500 } }],
  waterfall: setTo("Trace", "b"),
};

/** @hime5 dorvelin.stage.agent-parts.unasked */
const UNASKED = ["notices", "enclosed", "marked", "meter", "progress", "toastProvider"];

layer(stageBrowser, { excludeTestServices: true, timeout: TOGETHER.timeout })("agent", (it) => {
  it.effect("asks every part with an action", () =>
    Effect.gen(function* covers() {
      const behaviors = Rec.keys(BEHAVIORS);
      const asked = [...Rec.keys(ASKS), ...UNASKED, ...behaviors];

      yield* Effect.sync(() => {
        expect(pipe(Rec.keys(SCENES), Arr.difference(asked))).toStrictEqual([]);
      });
    }),
  );

  it.effect.each(Rec.toEntries(ASKS))(
    "operates %s",
    ([scene, steps]) =>
      Effect.gen(function* operates() {
        const page = yield* staged(scene);
        const result = yield* acted(page, steps);

        expect(result).toMatchObject({ ok: true });
      }),
    TOGETHER,
  );
});
