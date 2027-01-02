/** @hime5 dorvelin-gallery.gestures.pull */
export interface Pull {
  readonly from: string;
  readonly dx: number;
  readonly dy: number;
  readonly turned?: boolean;
  readonly rests?: number;
  readonly shows: string;
}

/** @hime5 dorvelin-gallery.gestures.pulls */
export const PULLS: Readonly<Record<string, Pull>> = {
  area: { from: "[role=group]", dx: 50, dy: 25, shows: "[aria-label='Pad 0.75 0.75']" },
  cells: {
    from: "[role=gridcell] >> nth=0",
    dx: 30,
    dy: 20,
    shows: "[data-cell='1,1'][aria-selected]",
  },
  connect: { from: "[data-port=a]", dx: 60, dy: 0, shows: "output:text-is('a b')" },
  hold: { from: "button", dx: 0, dy: 0, rests: 400, shows: "output:has-text('held')" },
  lasso: { from: "[role=group]", dx: -190, dy: -90, shows: "[data-picked~=a]" },
  movable: { from: "button", dx: 50, dy: 30, shows: "[style*='left: 70px; top: 50px']" },
  repeat: {
    from: "button",
    dx: 0,
    dy: 0,
    rests: 400,
    shows: "output:text-matches('^([4-9]|[1-9][0-9]+)$')",
  },
  resizableBox: { from: "button", dx: 20, dy: 10, shows: "[style*='width: 100px; height: 50px']" },
  sharedTooltip: { from: "#replace", dx: 0, dy: 0, shows: "#replace[data-popup-open]" },
  spans: { from: "[data-span-grip=end]", dx: 80, dy: 0, shows: "[data-value='20% 70%']" },
  swipe: { from: "text=Message", dx: -90, dy: 0, shows: "[data-opened=trailing]" },
  treeDrag: {
    from: "text=three",
    dx: 0,
    dy: -130,
    shows: "[data-order='three one(one-a) two(two-a)']",
  },
  viewport: { from: "[role=group]", dx: 20, dy: 10, shows: "[data-camera='20 10 1 20']" },
  wheelPicker: {
    from: "[role=spinbutton]",
    dx: 0,
    dy: -60,
    turned: true,
    shows: "[aria-valuenow='3']",
  },
};

/** @hime5 dorvelin-gallery.gestures.press */
export interface Press {
  readonly focus: string;
  readonly keys: readonly string[];
  readonly shows: string;
}

/** @hime5 dorvelin-gallery.gestures.presses */
export const PRESSES: Readonly<Record<string, Press>> = {
  area: { focus: "[role=group]", keys: ["ArrowRight"], shows: "[aria-label='Pad 0.51 0.5']" },
  cells: {
    focus: "[role=grid]",
    keys: ["ArrowRight", "Shift+ArrowDown", "Control+c"],
    shows: "output:text('1-0')",
  },
  end: { focus: "[role=group]", keys: ["End"], shows: "output:text-is('near true')" },
  gridFocus: {
    focus: "button",
    keys: ["ArrowDown", "ArrowRight"],
    shows: "button:text-is('e'):focus",
  },
  keepFocus: { focus: "button", keys: ["Enter"], shows: "button:text-is('Remove b'):focus" },
  lasso: { focus: "[role=group]", keys: ["Control+a"], shows: "[data-picked='a b c']" },
  movable: { focus: "button", keys: ["ArrowRight"], shows: "[style*='left: 30px']" },
  preview: { focus: "button >> nth=1", keys: ["Enter"], shows: "[data-value^=blue]" },
  recall: { focus: "input", keys: ["ArrowUp"], shows: "output:has-text('second')" },
  resizableBox: { focus: "button", keys: ["ArrowDown"], shows: "[style*='height: 50px']" },
  spans: { focus: "[data-span-grip=end]", keys: ["ArrowRight"], shows: "[data-value='20% 60%']" },
  spatialFocus: {
    focus: "button",
    keys: ["ArrowRight", "ArrowDown"],
    shows: "button:text-is('e'):focus",
  },
  viewport: {
    focus: "[role=group]",
    keys: ["+"],
    shows: "[data-camera]:not([data-camera='0 0 1 40'])",
  },
  wheelPicker: { focus: "[role=spinbutton]", keys: ["ArrowDown"], shows: "[aria-valuenow='2']" },
};
