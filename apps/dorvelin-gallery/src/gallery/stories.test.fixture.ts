import type { AskedStep } from "./asks.test.fixture.ts";

/** @hime5 dorvelin-gallery.stories.step */
export type StoryStep =
  | { readonly does: "click"; readonly at: string }
  | { readonly does: "focus"; readonly at: string }
  | { readonly does: "hover"; readonly at: string }
  | { readonly does: "press"; readonly key: string }
  | { readonly does: "move"; readonly dx: number; readonly dy: number }
  | { readonly does: "down" }
  | { readonly does: "up" }
  | { readonly does: "wait"; readonly millis: number }
  | {
      readonly does: "fire";
      readonly at: string;
      readonly event: string;
      readonly init: Readonly<Record<string, unknown>>;
    };

/** @hime5 dorvelin-gallery.stories.story */
export interface Story {
  readonly scene: string;
  readonly steps?: readonly StoryStep[];
  readonly asks?: readonly AskedStep[];
  readonly outcomes?: readonly string[];
  readonly shows?: string;
  readonly still?: readonly string[];
}

/** @hime5 dorvelin-gallery.stories.square */
const SQUARE = "div[style*='height: 100px']";

/** @hime5 dorvelin-gallery.stories.stories */
export const STORIES: Readonly<Record<string, Story>> = {
  "the drawer tints the browser bar of the color scheme that is shown": {
    scene: "drawer",
    steps: [{ does: "click", at: "button" }],
    shows: "html:has(meta[media*=light][content='#101010'])",
  },
  "a second finger does not end the drag of the first": {
    scene: "movable",
    steps: [
      { does: "hover", at: "button" },
      { does: "down" },
      { does: "move", dx: 50, dy: 30 },
      { does: "fire", at: "button", event: "pointerup", init: { pointerId: 99, bubbles: true } },
      { does: "move", dx: 10, dy: 0 },
    ],
    shows: "[style*='left: 80px; top: 50px']",
  },
  "the end of a drag is not a click": {
    scene: "movable",
    steps: [
      { does: "hover", at: "button" },
      { does: "down" },
      { does: "move", dx: 50, dy: 30 },
      { does: "up" },
      { does: "click", at: "button" },
    ],
    shows: "output:text-is('1 clicks')",
  },
  "a second press does not leave a repeat running": {
    scene: "repeat",
    steps: [
      { does: "hover", at: "button" },
      { does: "down" },
      { does: "fire", at: "button", event: "pointerdown", init: { pointerId: 99, button: 0 } },
      { does: "up" },
      { does: "wait", millis: 100 },
    ],
    still: ["output"],
  },
  "a click long after a drag that ended elsewhere is not dropped": {
    scene: "movable",
    steps: [
      { does: "hover", at: "button" },
      { does: "down" },
      { does: "move", dx: 50, dy: 30 },
      { does: "fire", at: "body", event: "pointercancel", init: { pointerId: 1, bubbles: true } },
      { does: "wait", millis: 400 },
      { does: "fire", at: "button", event: "click", init: { bubbles: true } },
    ],
    shows: "output:text-is('1 clicks')",
  },
  "the click of a drag given up with Escape is dropped, however late the release": {
    scene: "movable",
    steps: [
      { does: "hover", at: "button" },
      { does: "down" },
      { does: "move", dx: 50, dy: 30 },
      { does: "press", key: "Escape" },
      { does: "wait", millis: 400 },
      { does: "up" },
      { does: "wait", millis: 100 },
    ],
    shows: "output:text-is('0 clicks')",
  },
  "only the click that ends a hold is dropped": {
    scene: "hold",
    steps: [
      { does: "hover", at: "button" },
      { does: "down" },
      { does: "wait", millis: 400 },
      { does: "up" },
      { does: "fire", at: "button", event: "click", init: { bubbles: true } },
    ],
    shows: "output:text-is('start held click')",
  },
  "a click long after a hold that ended elsewhere is not dropped": {
    scene: "hold",
    steps: [
      { does: "hover", at: "button" },
      { does: "down" },
      { does: "wait", millis: 400 },
      { does: "move", dx: 300, dy: 200 },
      { does: "up" },
      { does: "wait", millis: 400 },
      { does: "fire", at: "button", event: "click", init: { bubbles: true } },
    ],
    shows: "output:text-is('start held click')",
  },
  "the newest entry comes first again after sending": {
    scene: "recall",
    steps: [
      { does: "focus", at: "input" },
      { does: "press", key: "ArrowUp" },
      { does: "press", key: "Enter" },
      { does: "wait", millis: 200 },
      { does: "press", key: "ArrowUp" },
    ],
    shows: "output:text-is('second (second)')",
  },
  "the first child of a branch does not move into another branch": {
    scene: "treeDrag",
    steps: [
      { does: "focus", at: "[data-tree-row='two-a']" },
      { does: "press", key: "Alt+ArrowRight" },
      { does: "press", key: "Alt+ArrowUp" },
    ],
    shows: "[data-order='one(one-a) two-a two three']",
  },
  "a row moves into the row before it": {
    scene: "treeDrag",
    steps: [
      { does: "focus", at: "[data-tree-row=three]" },
      { does: "press", key: "Alt+ArrowRight" },
    ],
    shows: "[data-order='one(one-a) two(two-a three)']",
  },
  "the mark of a branch opens it and picks nothing": {
    scene: "tree",
    steps: [{ does: "click", at: "[role=treeitem] span:text-is('v')" }],
    shows: "main:has(span:text-is('>')):has(output:text-is('nothing'))",
  },
  "a locked tree neither closes a branch nor checks a row": {
    scene: "tree",
    steps: [
      { does: "click", at: "button:text-is('Lock')" },
      { does: "fire", at: "span:text-is('v')", event: "click", init: { bubbles: true } },
      { does: "fire", at: "span:text-is('[some]')", event: "click", init: { bubbles: true } },
      { does: "wait", millis: 100 },
    ],
    shows: "main:has(span:text-is('v')):has(span:text-is('[some]'))",
  },
  "a port does not link to itself": {
    scene: "connect",
    steps: [
      { does: "click", at: "[data-port=a]" },
      { does: "click", at: "[data-port=a]" },
    ],
    shows: "output:text-is('a nowhere')",
  },
  "a field that the app opens starts from the value of the app": {
    scene: "inlineEdit",
    steps: [
      { does: "click", at: "button:text-is('Rename')" },
      { does: "press", key: "Enter" },
    ],
    shows: "button:text-is('Renamed')",
  },
  "an edit that the app refused is kept when the person corrects it and leaves": {
    scene: "inlineEdit",
    steps: [
      { does: "click", at: "button:text-is('Title')" },
      { does: "press", key: "Delete" },
      { does: "press", key: "Enter" },
      { does: "press", key: "N" },
      { does: "press", key: "Tab" },
    ],
    shows: "button:text-is('N')",
  },
  "Escape of an input method does not drop the edit": {
    scene: "inlineEdit",
    steps: [
      { does: "click", at: "button:text-is('Title')" },
      {
        does: "fire",
        at: "input",
        event: "keydown",
        init: { key: "Escape", isComposing: true, bubbles: true },
      },
      { does: "press", key: "End" },
    ],
    shows: "input",
  },
  "a month is asked for in the time zone of the app": {
    scene: "rangeCalendar",
    asks: [{ part: "range-calendar-1", action: "month", value: "2027-02-01" }],
    outcomes: ["sent"],
    shows: "h2:has-text('February 2027')",
  },
  "the agent cannot set a day before the first": {
    scene: "datePicker",
    asks: [{ part: "Departure", value: "2026-11-01" }],
    outcomes: ["invalid"],
  },
  "a new value takes the place of a date left unfinished": {
    scene: "dateTime",
    steps: [
      { does: "focus", at: "[data-segment=month]" },
      { does: "press", key: "5" },
      { does: "press", key: "Tab" },
      { does: "press", key: "Tab" },
      { does: "press", key: "Tab" },
      { does: "press", key: "Tab" },
      { does: "press", key: "Tab" },
    ],
    asks: [{ part: "Starts", value: "2026-11-26T10:30:00.000Z" }],
    outcomes: ["done"],
    shows: "main:not(:has([data-invalid])):has([data-segment=minute][aria-valuenow='30'])",
  },
  "the agent cannot set a slider past its end": {
    scene: "slider",
    asks: [{ part: "Volume", value: 5 }],
    outcomes: ["invalid"],
  },
  "the agent cannot set a number past the largest": {
    scene: "numberField",
    asks: [{ part: "Guests", value: 50 }],
    outcomes: ["invalid"],
  },
  "the agent cannot zoom a picture past the most": {
    scene: "imageCropper",
    asks: [{ part: "Portrait", value: { zoom: 20 } }],
    outcomes: ["invalid"],
  },
  "the agent cannot give a crop another shape": {
    scene: "imageCropper",
    asks: [{ part: "Portrait", value: { box: { x: 0, y: 0, width: 1, height: 0.5 } } }],
    outcomes: ["invalid"],
  },
  "showing the whole picture again keeps the shape of the crop": {
    scene: "imageCropper",
    asks: [{ part: "Portrait", action: "reset" }],
    outcomes: ["sent"],
    shows: "[data-viewport-item][style*='width: 50%']",
  },
  "a picture is not settled while it is dragged": {
    scene: "imageCropper",
    steps: [
      { does: "hover", at: "[data-crop-view]" },
      { does: "move", dx: -130, dy: 0 },
      { does: "down" },
      { does: "move", dx: 20, dy: 0 },
    ],
    shows: "output:text-is('settled false')",
  },
  "a picture is settled once it is let go": {
    scene: "imageCropper",
    steps: [
      { does: "hover", at: "[data-crop-view]" },
      { does: "move", dx: -130, dy: 0 },
      { does: "down" },
      { does: "move", dx: 20, dy: 0 },
      { does: "up" },
    ],
    shows: "output:text-is('settled true')",
  },
  "a cancelled pull gives the color back": {
    scene: "colorPicker",
    steps: [
      { does: "hover", at: SQUARE },
      { does: "down" },
      { does: "move", dx: 40, dy: 20 },
      {
        does: "fire",
        at: SQUARE,
        event: "pointercancel",
        init: { pointerId: 1, bubbles: true },
      },
    ],
    shows: "output:text-is('#3366cc')",
  },
  "a locked color takes no typing": {
    scene: "colorPicker",
    steps: [
      { does: "click", at: "button:text-is('Lock')" },
      { does: "focus", at: "input[type=text]" },
      { does: "press", key: "Control+a" },
      { does: "press", key: "#" },
      { does: "press", key: "0" },
      { does: "press", key: "0" },
      { does: "press", key: "0" },
      { does: "press", key: "Enter" },
    ],
    shows: "output:text-is('#3366cc')",
  },
  "the arrows of a palette follow its groups": {
    scene: "commandPalette",
    steps: [
      { does: "focus", at: "input" },
      { does: "press", key: "ArrowDown" },
      { does: "press", key: "Enter" },
    ],
    shows: "output:text-is('quit')",
  },
  "the agent types a text that is also a label": {
    scene: "combobox",
    asks: [{ part: "Fruits", action: "type", value: "Pear" }],
    outcomes: ["done"],
    shows: "output:text-is('apple | Pear')",
  },
  "the agent adds a value without the spaces around it": {
    scene: "combobox",
    asks: [{ part: "Fruits", action: "create", value: " Quince " }],
    outcomes: ["done"],
    shows: "output:text-is('apple,Quince |')",
  },
  "the agent adds a value to a searched select": {
    scene: "searchSelect",
    asks: [{ part: "Owner", action: "create", value: "Cyd" }],
    outcomes: ["done"],
    shows: "button:text-is('Cyd')",
  },
  "a locked token input sends nothing": {
    scene: "tokenInput",
    steps: [
      { does: "click", at: "button:text-is('Lock')" },
      { does: "focus", at: "[role=textbox]" },
      { does: "press", key: "Enter" },
    ],
    shows: "[role=textbox]:has-text('Ada')",
  },
  "a toast settles when its work breaks": {
    scene: "notices",
    steps: [{ does: "click", at: "button:text-is('Break')" }],
    shows: "text=Something went wrong",
  },
  "short pages are loaded until the list is full": {
    scene: "loadMore",
    shows: "text=Line 4",
  },
  "the end stays in view while the content grows": {
    scene: "scrollArea",
    steps: [
      { does: "click", at: "button:text-is('Grow')" },
      { does: "wait", millis: 200 },
    ],
    asks: [{ part: "scroll-area-1", expect: { top: 900, left: 0 } }],
    outcomes: ["matched"],
  },
  "the slides turn by themselves once the focus has left them": {
    scene: "carousel",
    steps: [
      { does: "focus", at: "button:text-is('||')" },
      { does: "press", key: "Enter" },
      { does: "press", key: "Tab" },
      { does: "press", key: "Tab" },
      { does: "press", key: "Tab" },
      { does: "press", key: "Tab" },
    ],
    shows: "[data-shown]:text-is('Second')",
  },
  "the slides wait while the focus is on them": {
    scene: "carousel",
    steps: [
      { does: "focus", at: "button:text-is('||')" },
      { does: "press", key: "Enter" },
      { does: "hover", at: "button:text-is('||')" },
      { does: "move", dx: 0, dy: 400 },
      { does: "wait", millis: 100 },
    ],
    still: ["main"],
  },
};
