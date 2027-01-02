import { Array as Arr, Option, Predicate, Record as Rec, pipe } from "effect";
import type { IconNode } from "lucide";

import { SVG_ATTRIBUTES } from "#/draw-icon/index.ts";
import { flagged, styled, trait } from "#/mark-element/index.ts";
import type { Attributed, Size } from "#/mark-element/index.ts";
import type { ReplacedTag } from "#/raw-elements/index.ts";
import { headingSizeOf, headingTagOf, newTab } from "#/text/index.ts";
import type { ButtonSize, ButtonVariant, HeadingLevel, LinkTarget } from "#/text/index.ts";

/**
 * @hime5 plover.design-system.dom.plain-tag
 * @stability experimental
 */
export type PlainTag = Exclude<keyof HTMLElementTagNameMap, ReplacedTag>;

/** @hime5 plover.design-system.dom.settable */
interface Settable {
  readonly setAttribute: (name: string, value: string) => void;
  readonly replaceChildren: (...nodes: readonly (Node | string)[]) => void;
}

/** @stability experimental */
export interface DomElement<Target> extends Attributed<DomElement<Target>> {
  readonly node: Target;
  readonly children: (...children: readonly (Node | string)[]) => Target;
}

const wrap = <Target extends Settable>(node: Target): DomElement<Target> => {
  const element: DomElement<Target> = {
    node,
    attrs: (attributes) => {
      for (const [name, value] of Rec.toEntries(attributes)) {
        if (Predicate.isNotUndefined(value)) {
          node.setAttribute(name, value);
        }
      }
      return element;
    },
    children: (...children) => {
      node.replaceChildren(...children);
      return node;
    },
  };
  return element;
};

/** @hime5 plover.design-system.dom.svg-namespace */
const SVG_NAMESPACE = "http://www.w3.org/2000/svg";

/** @hime5 plover.design-system.dom.made */
const MADE = {
  element: <Tag extends keyof HTMLElementTagNameMap>(tag: Tag): HTMLElementTagNameMap[Tag] =>
    document.createElement(tag),
  drawing: (tag: string): SVGElement => document.createElementNS(SVG_NAMESPACE, tag),
};

const created = <Tag extends keyof HTMLElementTagNameMap>(
  tag: Tag,
): DomElement<HTMLElementTagNameMap[Tag]> => wrap(MADE.element(tag));

/** @stability experimental */
export const dom = <Tag extends PlainTag>(tag: Tag): DomElement<HTMLElementTagNameMap[Tag]> =>
  created(tag);

/** @stability experimental */
export const DomButton = (
  options: Readonly<{
    label?: string | undefined;
    variant?: ButtonVariant | undefined;
    size?: ButtonSize | undefined;
    round?: boolean | undefined;
  }> = {},
): DomElement<HTMLButtonElement> =>
  styled(created("button"), "button", {
    type: "button",
    "aria-label": options.label,
    "data-variant": options.variant,
    "data-size": options.size,
    "data-round": flagged(options.round),
  });

/** @stability experimental */
export type ToggleSize = Extract<Size, "xs" | "sm">;

/** @stability experimental */
export const DomToggle = (
  options: Readonly<{
    label?: string | undefined;
    size?: ToggleSize | undefined;
    tone?: string | undefined;
  }> = {},
): DomElement<HTMLButtonElement> =>
  styled(created("button"), "toggle", {
    type: "button",
    "aria-label": options.label,
    "aria-pressed": "false",
    "data-size": options.size,
    "data-tone": options.tone,
  });

/** @stability experimental */
export const pressToggle = <Target extends Element>(node: Target, pressed: boolean): Target => {
  node.setAttribute("aria-pressed", String(pressed));
  node.toggleAttribute("data-pressed", pressed);
  return node;
};

/** @stability experimental */
export const DomHeading = (
  options: Readonly<{ level: HeadingLevel; size?: Size | undefined }>,
): DomElement<HTMLHeadingElement> =>
  styled(created(headingTagOf(options.level)), "heading", {
    "data-size": options.size ?? headingSizeOf(options.level),
  });

/** @hime5 plover.design-system.dom.download */
type Download = Readonly<{ href: string; download: string; external?: false | undefined }>;

/** @stability experimental */
export const DomLink = (
  options: (LinkTarget | Download) & Readonly<{ quiet?: boolean | undefined }>,
): DomElement<HTMLAnchorElement> =>
  trait(created("a"), {
    "data-link": "",
    href: options.href,
    "data-link-quiet": flagged(options.quiet),
    ...newTab(options.external),
    ...("download" in options && { download: options.download }),
  });

/** @stability experimental */
export const DomDisclosure = (): DomElement<HTMLDetailsElement> =>
  styled(created("details"), "disclosure");

/** @stability experimental */
export const DomDisclosureSummary = (): DomElement<HTMLElement> =>
  styled(created("summary"), "disclosure-summary");

/**
 * @hime5 plover.design-system.dom.dom-progress
 * @stability experimental
 */
export interface DomProgressBar {
  readonly node: HTMLDivElement;
  readonly show: (share: Option.Option<number>) => void;
}

/** @hime5 plover.design-system.dom.percent */
const PERCENT = 100;

/** @stability experimental */
export const DomProgress = (
  options: Readonly<{ label: string; thin?: boolean }>,
): DomProgressBar => {
  const indicator = styled(created("div"), "progress-indicator").node;
  const node = styled(created("div"), "progress-track", {
    role: "progressbar",
    "aria-label": options.label,
    "aria-valuemin": "0",
    "aria-valuemax": String(PERCENT),
    "data-thin": flagged(options.thin),
  }).children(indicator);
  return {
    node,
    show: (share): void => {
      node.toggleAttribute("hidden", Option.isNone(share));
      if (Option.isSome(share)) {
        const percent = Math.round(share.value * PERCENT);
        node.setAttribute("aria-valuenow", String(percent));
        indicator.style.inlineSize = `${String(percent)}%`;
      }
    },
  };
};

const svgOf = (
  tag: string,
  attributes: Readonly<Record<string, string | number | undefined>>,
): SVGElement =>
  wrap(MADE.drawing(tag)).attrs(
    pipe(
      attributes,
      Rec.map((value) =>
        pipe(Option.fromUndefinedOr(value), Option.map(String), Option.getOrUndefined),
      ),
    ),
  ).node;

/** @stability experimental */
export const DomIcon = (
  node: IconNode,
  options: Readonly<{ size?: Extract<Size, "sm" | "md" | "lg"> }> = {},
): SVGElement =>
  wrap(MADE.drawing("svg"))
    .attrs({ ...SVG_ATTRIBUTES, "data-size": options.size })
    .children(
      ...pipe(
        node,
        Arr.map(([tag, attributes]) => svgOf(tag, attributes)),
      ),
    );

/**
 * @hime5 plover.design-system.dom.box
 * @stability experimental
 */
export interface Box {
  readonly inlineSize?: number | undefined;
  readonly blockSize?: number | undefined;
  readonly insetInlineStart?: number | undefined;
  readonly shiftInline?: number | undefined;
}

/** @hime5 plover.design-system.dom.pixel-decimals */
const PIXEL_DECIMALS = 2;

const pixels = (value: number): string => `${value.toFixed(PIXEL_DECIMALS)}px`;

/** @stability experimental */
export const place = <Target extends HTMLElement | SVGElement>(node: Target, box: Box): Target => {
  const { style } = node;
  if (Predicate.isNotUndefined(box.inlineSize)) {
    style.inlineSize = pixels(box.inlineSize);
  }
  if (Predicate.isNotUndefined(box.blockSize)) {
    style.blockSize = pixels(box.blockSize);
  }
  if (Predicate.isNotUndefined(box.insetInlineStart)) {
    style.insetInlineStart = pixels(box.insetInlineStart);
  }
  if (Predicate.isNotUndefined(box.shiftInline)) {
    style.transform = `translateX(${pixels(box.shiftInline)})`;
  }
  return node;
};

/** @stability experimental */
export const paintSeries = <Target extends HTMLElement | SVGElement>(
  node: Target,
  color: string,
): Target => {
  node.style.setProperty("--series", color);
  return node;
};
