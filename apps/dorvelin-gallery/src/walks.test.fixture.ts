import { Record as Rec } from "effect";

/** @hime5 dorvelin-gallery.walks.walk */
export interface Walk {
  readonly focus: string;
  readonly keys: readonly string[];
  readonly part: string;
  readonly expect: unknown;
}

/** @hime5 dorvelin-gallery.walks.panes */
const PANES = { left: 35, right: 65 };

/** @hime5 dorvelin-gallery.walks.walks */
export const WALKS: Readonly<Record<string, Walk>> = {
  accordion: { focus: "button", keys: ["Tab", "Enter"], part: "accordion-1", expect: ["tue"] },
  alertDialog: { focus: "button", keys: ["Enter"], part: "Leave", expect: true },
  autocomplete: { focus: "input", keys: ["p", "e"], part: "Search", expect: "pe" },
  calendar: {
    focus: "td button[tabindex='0']",
    keys: ["ArrowRight", "Enter"],
    part: "calendar-1",
    expect: ["2026-11-26", "2026-11-27"],
  },
  carousel: { focus: "button >> nth=1", keys: ["Enter"], part: "Pictures", expect: "two" },
  checkbox: { focus: "button", keys: ["Space"], part: "Terms", expect: true },
  checkboxGroup: { focus: "button", keys: ["Space"], part: "Open days", expect: ["mon"] },
  collapsible: { focus: "button", keys: ["Enter"], part: "Details", expect: true },
  colorPicker: {
    focus: "input[type=text]",
    keys: ["Control+a", "#", "f", "f", "0", "0", "0", "0", "Enter"],
    part: "Ink",
    expect: "#ff0000",
  },
  combobox: {
    focus: "input",
    keys: ["p", "e", "ArrowDown", "Enter"],
    part: "Fruits",
    expect: ["apple", "pear"],
  },
  dateField: {
    focus: "input",
    keys: ["3", "1", "/", "0", "1", "/", "2", "0", "2", "6", "Enter"],
    part: "Birthday",
    expect: "2026-01-31",
  },
  datePicker: {
    focus: "button",
    keys: ["Enter", "ArrowRight", "Enter"],
    part: "Departure",
    expect: "2026-11-27",
  },
  dateRangePicker: {
    focus: "button",
    keys: ["Enter", "Enter", "ArrowRight", "ArrowRight", "Enter"],
    part: "Stay",
    expect: { start: "2026-11-26", end: "2026-11-28" },
  },
  dialog: { focus: "button", keys: ["Enter"], part: "dialog-1", expect: true },
  drawer: { focus: "button", keys: ["Enter"], part: "drawer-1", expect: true },
  listbox: {
    focus: "[role=listbox]",
    keys: ["ArrowDown", "Space"],
    part: "Colours",
    expect: ["red", "green"],
  },
  navigationMenu: {
    focus: "button",
    keys: ["ArrowRight", "Enter"],
    part: "Site",
    expect: "company",
  },
  numberField: { focus: "input", keys: ["ArrowUp"], part: "Guests", expect: 4 },
  pagination: { focus: "text=Next", keys: ["Enter"], part: "Pagination", expect: 7 },
  popover: { focus: "button", keys: ["Enter"], part: "popover-1", expect: true },
  radioGroup: { focus: "[role=radio]", keys: ["ArrowDown"], part: "Day", expect: "tue" },
  rangeCalendar: {
    focus: "td button[tabindex='0']",
    keys: ["Enter", "ArrowRight", "ArrowRight", "Enter"],
    part: "range-calendar-1",
    expect: { start: "2026-11-26", end: "2026-11-28" },
  },
  rating: { focus: "[role=slider],[role=radio],input", keys: ["End"], part: "Stars", expect: 5 },
  resizable: {
    focus: "[role=separator]",
    keys: ["ArrowLeft"],
    part: "Panes",
    expect: Rec.values(PANES),
  },
  searchSelect: {
    focus: "button",
    keys: ["Enter", "b", "o", "Enter"],
    part: "Owner",
    expect: ["bob"],
  },
  segmented: { focus: "[role=radio]", keys: ["ArrowRight"], part: "Span", expect: "week" },
  select: {
    focus: "button",
    keys: ["Enter", "ArrowDown", "Enter"],
    part: "Fruit",
    expect: ["apple", "pear"],
  },
  slider: { focus: "[role=slider],input", keys: ["ArrowRight"], part: "Volume", expect: 0.5 },
  sortableList: {
    focus: "button",
    keys: ["Space", "ArrowDown", "Space"],
    part: "sortable-list-1",
    expect: ["two", "one", "three"],
  },
  stepper: { focus: "text=Address", keys: ["Enter"], part: "Checkout", expect: "address" },
  switched: { focus: "[role=switch]", keys: ["Space"], part: "Alerts", expect: true },
  tabs: { focus: "[role=tab]", keys: ["ArrowRight", "Enter"], part: "Days", expect: "tue" },
  textArea: { focus: "textarea", keys: ["Control+End", "!"], part: "Note", expect: "One line!" },
  textInput: { focus: "input", keys: ["End", "!"], part: "Name", expect: "Ada!" },
  timeField: {
    focus: "input",
    keys: ["0", "7", ":", "4", "5", "Enter"],
    part: "Alarm",
    expect: "07:45",
  },
  toggle: { focus: "button", keys: ["Space"], part: "Bold", expect: true },
  toggleGroup: {
    focus: "button",
    keys: ["ArrowRight", "Space"],
    part: "Shown days",
    expect: ["tue"],
  },
  tokenInput: {
    focus: "[role=textbox]",
    keys: ["Control+a", "Y", "o"],
    part: "Message",
    expect: "Yo",
  },
  tree: {
    focus: "[role=tree]",
    keys: ["End", "Space"],
    part: "Files",
    expect: ["src/index.ts", "far"],
  },
  triggerMenu: {
    focus: "[role=textbox]",
    keys: ["@", "b", "Enter"],
    part: "token-input-1",
    expect: "bob ",
  },
  waterfall: {
    focus: "[role=tree]",
    keys: ["ArrowRight", "ArrowDown", "Enter"],
    part: "Trace",
    expect: "b",
  },
};
