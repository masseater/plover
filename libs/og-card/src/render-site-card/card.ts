import { Array as Arr, pipe } from "effect";
import { createElement } from "react";
import type { ReactNode } from "react";

import { OG_IMAGE } from "#/config/index.ts";
import { BOLD, JAPANESE, LATIN, REGULAR, SERIF_JAPANESE, SERIF_LATIN } from "#/fonts.ts";

/** @hime5 og-card.card.face */
export type Face = "sans" | "serif";

/** @hime5 og-card.card.ornament */
export type Ornament = "rule" | "frame" | "bars";

/** @hime5 og-card.card.site-card */
export type SiteCard = Readonly<{
  name: string;
  description: string;
  host: string;
  paper: string;
  ink: string;
  subtle: string;
  face: Face;
  ornament: Ornament;
}>;

/** @hime5 og-card.card.padding */
const PADDING = 80;

/** @hime5 og-card.card.frame-inset */
const FRAME_INSET = 36;

/** @hime5 og-card.card.frame-width */
const FRAME_WIDTH = 6;

/** @hime5 og-card.card.frame-span */
const FRAME_SPAN = FRAME_INSET + FRAME_INSET;

/** @hime5 og-card.card.name-size */
const NAME_SIZE = 144;

/** @hime5 og-card.card.description-size */
const DESCRIPTION_SIZE = 44;

/** @hime5 og-card.card.host-size */
const HOST_SIZE = 28;

/** @hime5 og-card.card.bars */
const BARS = 44;

/** @hime5 og-card.card.swell-rate */
const SWELL_RATE = 0.47;

/** @hime5 og-card.card.carrier-rate */
const CARRIER_RATE = 0.13;

/** @hime5 og-card.card.carrier-phase */
const CARRIER_PHASE = 0.6;

/** @hime5 og-card.card.bar-width */
const BAR_WIDTH = 14;

/** @hime5 og-card.card.bar-gap */
const BAR_GAP = 12;

/** @hime5 og-card.card.bar-max */
const BAR_MAX = 132;

/** @hime5 og-card.card.bar-min */
const BAR_MIN = 12;

/** @hime5 og-card.card.rule-thick */
const RULE_THICK = 4;

/** @hime5 og-card.card.rule-thin */
const RULE_THIN = 1;

/** @hime5 og-card.card.rule-gap */
const RULE_GAP = 6;

/** @hime5 og-card.card.families */
const families = {
  sans: `${LATIN}, ${JAPANESE}`,
  serif: `${SERIF_LATIN}, ${SERIF_JAPANESE}`,
} as const satisfies Record<Face, string>;

const text = (content: string, style: Readonly<Record<string, string | number>>): ReactNode =>
  createElement("div", { style: { display: "flex", ...style } }, content);

const barHeight = (index: number): number => {
  const swell =
    Math.abs(Math.sin(index * SWELL_RATE)) *
    Math.abs(Math.cos(index * CARRIER_RATE + CARRIER_PHASE));
  return Math.round(BAR_MIN + swell * (BAR_MAX - BAR_MIN));
};

const bars = ({ ink }: SiteCard): ReactNode =>
  createElement(
    "div",
    {
      style: {
        display: "flex",
        alignItems: "center",
        gap: BAR_GAP,
        height: BAR_MAX,
      },
    },
    ...pipe(
      Arr.makeBy(BARS, (index) => index),
      Arr.map((index) =>
        createElement("div", {
          key: index,
          style: {
            width: BAR_WIDTH,
            height: barHeight(index),
            borderRadius: BAR_WIDTH,
            backgroundColor: ink,
          },
        }),
      ),
    ),
  );

const rule = ({ ink }: SiteCard): ReactNode =>
  createElement(
    "div",
    { style: { display: "flex", flexDirection: "column", gap: RULE_GAP } },
    createElement("div", { style: { display: "flex", height: RULE_THICK, backgroundColor: ink } }),
    createElement("div", { style: { display: "flex", height: RULE_THIN, backgroundColor: ink } }),
  );

const frame = ({ ink }: SiteCard): ReactNode =>
  createElement("div", {
    style: {
      position: "absolute",
      top: FRAME_INSET,
      left: FRAME_INSET,
      width: OG_IMAGE.width - FRAME_SPAN,
      height: OG_IMAGE.height - FRAME_SPAN,
      border: `${FRAME_WIDTH}px solid ${ink}`,
    },
  });

/** @hime5 og-card.card.ornaments */
const ornaments = { bars, rule, frame } as const satisfies Record<
  Ornament,
  (card: SiteCard) => ReactNode
>;

const heading = ({ name, description, ink, subtle }: SiteCard): ReactNode =>
  createElement(
    "div",
    {
      style: {
        display: "flex",
        flexDirection: "column",
        flexGrow: 1,
        justifyContent: "center",
        gap: 28,
      },
    },
    text(name, { fontSize: NAME_SIZE, fontWeight: BOLD, lineHeight: 1.05, color: ink }),
    text(description, {
      fontSize: DESCRIPTION_SIZE,
      fontWeight: REGULAR,
      lineHeight: 1.4,
      color: subtle,
    }),
  );

export const siteCardElement = (card: SiteCard): ReactNode =>
  createElement(
    "div",
    {
      style: {
        position: "relative",
        boxSizing: "border-box",
        display: "flex",
        flexDirection: "column",
        width: OG_IMAGE.width,
        height: OG_IMAGE.height,
        padding: PADDING,
        backgroundColor: card.paper,
        color: card.ink,
        fontFamily: families[card.face],
      },
    },
    text(card.host, {
      fontSize: HOST_SIZE,
      fontWeight: BOLD,
      letterSpacing: "0.12em",
      color: card.subtle,
    }),
    heading(card),
    ornaments[card.ornament](card),
  );
