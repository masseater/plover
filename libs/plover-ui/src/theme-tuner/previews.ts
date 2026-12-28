import { verbatim } from "@r_masseater/plover-model/i18n/index.ts";
import type { LocalizedText } from "@r_masseater/plover-model/i18n/index.ts";
import { MODES } from "@r_masseater/plover-theme/index.ts";
import type { Mode } from "@r_masseater/plover-theme/index.ts";
import { Array as Arr, Option, pipe } from "effect";
import type { View } from "effect/ui";

import { Frame, Grid, Stack, Tabs } from "#/design-system/index.ts";

import { listed } from "./controls.ts";
import type { Choice, TunerHtml } from "./controls.ts";
import { tunerMessages } from "./messages.ts";
import { TunedFrame } from "./tuned-frame.ts";
import { PREVIEW_TABS, TunerMessage } from "./tuner-message.ts";
import type { TunerLooking, TunerMsg } from "./tuner-message.ts";

const { text } = tunerMessages;

/** @hime5 plover.theme-tuner.specimen-file */
const SPECIMEN_FILE = "specimen.html";

/** @hime5 plover.theme-tuner.swatches-file */
const SWATCHES_FILE = "swatches.html";

const previewLabel = (value: (typeof PREVIEW_TABS)[number]): LocalizedText => text(value);

/** @hime5 plover.theme-tuner.preview-items */
const PREVIEW_ITEMS = pipe(
  PREVIEW_TABS,
  Arr.map((value) => ({ value })),
);

/** @hime5 plover.theme-tuner.preview-page */
export interface PreviewPage {
  readonly name: string;
  readonly file: string;
}

/** @hime5 plover.theme-tuner.preview-options */
interface PreviewOptions {
  readonly looking: TunerLooking;
  readonly css: string;
  readonly pages: readonly PreviewPage[];
}

const framed = (
  html: TunerHtml,
  file: string,
  options: PreviewOptions,
): readonly View.Content<TunerMsg>[] => {
  const shown = (scheme: Mode): View.Content<TunerMsg> =>
    Frame(html.iframe, { ratio: "page" })
      .key(`${file}:${scheme}`)
      .attrs({ src: file, title: `${file} ${scheme}` })
      .onMount(TunedFrame({ css: options.css, scheme }));
  if (options.looking.scheme === "both") {
    return [Grid(html.div, { columns: 2, gap: "sm" }).children(...pipe(MODES, Arr.map(shown)))];
  }
  return [shown(options.looking.scheme)];
};

const pageChoices = (pages: readonly PreviewPage[]): readonly Choice<string>[] =>
  pipe(
    pages,
    Arr.map(({ name, file }) => ({ value: file, label: verbatim(name) })),
  );

const shownPage = (options: PreviewOptions): string =>
  pipe(
    options.pages,
    Arr.findFirst(({ file }) => file === options.looking.page),
    Option.orElse(() => Arr.head(options.pages)),
    Option.match({ onNone: () => SPECIMEN_FILE, onSome: ({ file }) => file }),
  );

const pagesPanel = (html: TunerHtml, options: PreviewOptions): View.Content<TunerMsg> => {
  const file = shownPage(options);
  const picker = listed(html, {
    key: "page",
    label: text("page"),
    value: file,
    choices: pageChoices(options.pages),
    picked: (page) => TunerMessage.Looked({ patch: { page } }),
  });
  return Stack(html.div, { gap: "sm" }).children(picker, ...framed(html, file, options));
};

const previewTabOf = (value: string): (typeof PREVIEW_TABS)[number] =>
  pipe(
    PREVIEW_TABS,
    Arr.findFirst((tab) => tab === value),
    Option.getOrElse(() => Arr.headNonEmpty(PREVIEW_TABS)),
  );

const panelOf = (
  html: TunerHtml,
  tab: (typeof PREVIEW_TABS)[number],
  options: PreviewOptions,
): readonly View.Content<TunerMsg>[] => {
  const [, pages, swatches] = PREVIEW_TABS;
  if (tab !== options.looking.preview) {
    return [];
  }
  if (tab === pages) {
    return [pagesPanel(html, options)];
  }
  if (tab === swatches) {
    return framed(html, SWATCHES_FILE, options);
  }
  return framed(html, SPECIMEN_FILE, options);
};

const tabs = (html: TunerHtml, options: PreviewOptions): View.Content<TunerMsg> =>
  Tabs(html, {
    key: "previews",
    props: { value: options.looking.preview, tabs: PREVIEW_ITEMS },
    onEmit: {
      Selected: ({ value }) => TunerMessage.Looked({ patch: { preview: previewTabOf(value) } }),
    },
    view: ({ root, list, tab, panel }) => {
      const heads = pipe(
        PREVIEW_TABS,
        Arr.map((value) => tab({ element: html.button.children(previewLabel(value)), value })),
      );
      const panels = pipe(
        PREVIEW_TABS,
        Arr.map((value) =>
          panel({ element: html.div.children(...panelOf(html, value, options)), value }),
        ),
      );
      const row = list(html.div.attr("aria-label", text("preview")).children(heads));
      return root(Stack(html.div, { gap: "sm" }).children(row, panels));
    },
  });

/** @internal */
export const previews = (html: TunerHtml, options: PreviewOptions): View.Content<TunerMsg> =>
  html.section.attr("aria-label", text("preview")).children(tabs(html, options));
