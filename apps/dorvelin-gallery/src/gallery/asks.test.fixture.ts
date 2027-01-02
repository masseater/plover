/**
 * @hime5 dorvelin-gallery.asks.asked-step
 * @internal
 */
export interface AskedStep {
  readonly part: string;
  readonly action?: string;
  readonly value?: unknown;
  readonly expect?: unknown;
}

/** @hime5 dorvelin-gallery.asks.typed */
export const TYPED = "typed by the agent";

/** @hime5 dorvelin-gallery.asks.left */
const LEFT = 30;

/** @hime5 dorvelin-gallery.asks.right */
const RIGHT = 70;

/** @hime5 dorvelin-gallery.asks.asks */
export const ASKS: Readonly<Record<string, readonly AskedStep[]>> = {
  accordion: [{ part: "accordion-1", action: "open", value: "tue", expect: ["tue"] }],
  alertDialog: [{ part: "Leave", value: true, expect: true }],
  autocomplete: [{ part: "Search", value: "pea", expect: "pea" }],
  button: [{ part: "Save" }],
  calendar: [
    {
      part: "calendar-1",
      value: ["2026-11-10", "2026-11-11"],
      expect: ["2026-11-10", "2026-11-11"],
    },
  ],
  carousel: [{ part: "Pictures", value: "Third", expect: "three" }],
  checkbox: [{ part: "Terms", value: true, expect: true }],
  checkboxGroup: [{ part: "Open days", value: ["mon", "tue"], expect: ["mon", "tue"] }],
  collapsible: [{ part: "Details", value: true, expect: true }],
  colorPicker: [{ part: "Ink", value: "#ff0000", expect: "#ff0000" }],
  combobox: [{ part: "Fruits", value: ["pear", "fig"], expect: ["pear", "fig"] }],
  commandPalette: [{ part: "Commands", value: "open" }],
  contextMenu: [{ part: "report.pdf", action: "pick", value: "Copy" }],
  dateField: [{ part: "Birthday", value: "2026-01-31", expect: "2026-01-31" }],
  datePicker: [{ part: "Departure", value: "2026-11-28", expect: "2026-11-28" }],
  dateRangePicker: [
    {
      part: "Stay",
      value: { start: "2026-12-01", end: "2026-12-04" },
      expect: { start: "2026-12-01", end: "2026-12-04" },
    },
  ],
  dateTime: [{ part: "Starts", value: "2026-11-26T10:30" }],
  dialog: [{ part: "Open", value: true, expect: true }],
  drawer: [{ part: "Filter", value: true, expect: true }],
  fileDrop: [
    {
      part: "Choose files",
      action: "add",
      value: [{ name: "b.txt", text: "hello", type: "text/plain" }],
      expect: ["b.txt"],
    },
  ],
  form: [{ part: "Contact", action: "submit" }, { part: "Send" }],
  imageCropper: [{ part: "Portrait", value: { zoom: 2 } }],
  inlineEdit: [{ part: "Title", value: "Plan", expect: "Plan" }],
  keptBoxes: [{ part: "Open days", value: ["mon", "tue"], expect: ["mon", "tue"] }],
  loadMore: [{ part: "load-more-1", action: "more" }],
  listbox: [{ part: "Colours", value: ["green", "cyan"], expect: ["green", "cyan"] }],
  lockedBoxes: [{ part: "Open days", value: ["Monday", "Tuesday"], expect: ["mon", "tue"] }],
  lockedSections: [{ part: "accordion-1", action: "open", value: "tue", expect: ["mon", "tue"] }],
  lockedToggles: [{ part: "Shown days", value: ["mon", "tue"], expect: ["mon", "tue"] }],
  lockedSelect: [{ part: "Fruit", value: ["Plum", "Pear"], expect: ["plum", "pear"] }],
  lockedTree: [{ part: "Files", value: ["sealed", "draft"], expect: ["sealed", "draft"] }],
  menu: [{ part: "Actions", action: "pick", value: "Copy" }],
  navigationLinks: [{ part: "Main", action: "follow", value: "#docs" }],
  navigationMenu: [{ part: "Site", value: "company", expect: "company" }],
  numberField: [{ part: "Guests", value: 5, expect: 5 }],
  otp: [{ part: "Code", value: "1fa2" }],
  pagination: [{ part: "Pagination", value: 8, expect: 8 }],
  password: [{ part: "Password", value: TYPED }],
  popover: [{ part: "Sharing", value: true, expect: true }],
  previewCard: [{ part: "preview-card-1", value: true, expect: true }],
  radioGroup: [{ part: "Day", value: "tue", expect: "tue" }],
  rangeCalendar: [
    {
      part: "range-calendar-1",
      value: { start: "2026-11-02", end: "2026-11-05" },
      expect: { start: "2026-11-02", end: "2026-11-05" },
    },
  ],
  refusedBoxes: [{ part: "Open days", value: ["Tuesday"], expect: ["tue"] }],
  rating: [{ part: "Stars", value: 4, expect: 4 }],
  resizable: [{ part: "Panes", value: [LEFT, RIGHT], expect: [LEFT, RIGHT] }],
  scrollArea: [{ part: "scroll-area-1", action: "scroll", value: { top: 0 } }],
  searchSelect: [{ part: "Owner", value: "Bob", expect: ["bob"] }],
  segmented: [{ part: "Span", value: "week", expect: "week" }],
  select: [{ part: "Fruit", value: ["Pear"], expect: ["pear"] }],
  slowSwitch: [{ part: "Backup", value: true, expect: true }],
  slider: [{ part: "Volume", value: 0.6, expect: 0.6 }],
  sortableGroup: [{ part: "sortable-group-1", value: { id: "a", list: "done", index: 0 } }],
  sortableList: [{ part: "sortable-list-1", value: { from: 0, to: 2 } }],
  stepper: [{ part: "Checkout", value: "address", expect: "address" }],
  switched: [{ part: "Alerts", value: true, expect: true }],
  tabs: [{ part: "Days", value: "tue", expect: "tue" }],
  textArea: [{ part: "Note", value: "Two\nlines", expect: "Two\nlines" }],
  textInput: [{ part: "Name", value: "Grace", expect: "Grace" }],
  timeField: [{ part: "Alarm", value: "07:45" }],
  timeline: [{ part: "Order", value: "sent" }],
  toggle: [{ part: "Bold", value: true, expect: true }],
  toggleGroup: [{ part: "Shown days", value: ["tue"], expect: ["tue"] }],
  tokenInput: [{ part: "Message", value: "Hello", expect: "Hello" }],
  toolbar: [{ part: "Edit", value: "paste" }],
  tooltip: [{ part: "Find", value: true, expect: true }],
  tree: [{ part: "Files", value: ["README.md"], expect: ["README.md"] }],
  triggerMenu: [
    { part: "token-input-1", value: "Hello ", expect: "Hello " },
    { part: "trigger-menu-1", action: "insert", value: { mark: "@", value: "bob" } },
    { part: "token-input-1", expect: "Hello bob " },
  ],
  virtualGrid: [{ part: "Sheet", value: { top: 500, left: 90 } }],
  virtualList: [{ part: "virtual-list-1", value: { top: 500 } }],
  waterfall: [{ part: "Trace", value: "b", expect: "b" }],
};

/** @hime5 dorvelin-gallery.asks.refused */
export const REFUSED: Readonly<Record<string, readonly AskedStep[]>> = {
  accordion: [
    { part: "accordion-1", action: "open", value: "sun" },
    { part: "accordion-1", action: "set", value: ["sun"] },
    { part: "accordion-1", action: "set", value: ["mon", "tue"] },
  ],
  checkboxGroup: [{ part: "Open days", value: ["sun"] }],
  imageCropper: [
    { part: "Portrait", value: { x: 0.9 } },
    { part: "Portrait", value: { turn: 200 } },
    { part: "Portrait", value: { box: { x: 0, y: 0, width: 0.01, height: 0.01 } } },
  ],
  keptBoxes: [
    { part: "Open days", value: [] },
    { part: "Open days", value: ["tue"] },
  ],
  lockedBoxes: [
    { part: "Open days", value: [] },
    { part: "Open days", value: ["tue"] },
    { part: "Open days", value: ["mon", "wed"] },
  ],
  lockedSections: [
    { part: "accordion-1", action: "close", value: "mon" },
    { part: "accordion-1", action: "set", value: ["tue"] },
    { part: "accordion-1", action: "open", value: "wed" },
  ],
  lockedToggles: [
    { part: "Shown days", value: [] },
    { part: "Shown days", value: ["tue"] },
    { part: "Shown days", value: ["mon", "wed"] },
  ],
  lockedSelect: [
    { part: "Fruit", value: [] },
    { part: "Fruit", value: ["apple"] },
  ],
  lockedTree: [
    { part: "Files", value: ["old"] },
    { part: "Files", value: ["draft"] },
  ],
  otp: [{ part: "Code", value: "12z4" }],
  slider: [
    { part: "Volume", value: [LEFT, RIGHT] },
    { part: "Volume", value: 0.55 },
  ],
  sortableGroup: [
    { part: "sortable-group-1", value: { id: "a", list: "gone", index: 0 } },
    { part: "sortable-group-1", value: { id: "a", list: "todo", index: 2 } },
    { part: "sortable-group-1", value: { id: "a", list: "done", index: 0.5 } },
  ],
  sortableList: [
    { part: "sortable-list-1", value: { from: 0, to: 3 } },
    { part: "sortable-list-1", value: { from: -1, to: 0 } },
  ],
  toggleGroup: [{ part: "Shown days", value: ["mon", "tue"] }],
};

/** @hime5 dorvelin-gallery.asks.unasked */
export const UNASKED = [
  "notices",
  "enclosed",
  "marked",
  "markedMenu",
  "markedMenuWhileOpen",
  "markedList",
  "meter",
  "progress",
  "toastProvider",
];

/** @hime5 dorvelin-gallery.opened-by */
export const OPENED = [
  ["alertDialog", "Leave", "set"],
  ["autocomplete", "autocomplete-1", "open"],
  ["combobox", "combobox-1", "open"],
  ["contextMenu", "report.pdf", "set"],
  ["datePicker", "date-picker-1", "open"],
  ["dateRangePicker", "Stay", "open"],
  ["dialog", "Open", "set"],
  ["drawer", "Filter", "set"],
  ["menu", "Actions", "set"],
  ["popover", "Sharing", "set"],
  ["previewCard", "preview-card-1", "set"],
  ["searchSelect", "Owner", "open"],
  ["select", "select-1", "open"],
  ["tooltip", "Find", "set"],
] as const;
