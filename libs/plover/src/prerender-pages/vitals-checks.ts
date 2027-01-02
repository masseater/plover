import { attributeOf } from "@r_masseater/quinvaro";
import { Array as Arr, Option, String as Str, pipe } from "effect";
import type { DefaultTreeAdapterTypes } from "parse5";

import { hasAttribute, outerHtmlOf } from "./html-ast.ts";

/** @hime5 plover.vitals-checks.framed */
const FRAMED: ReadonlySet<string> = new Set(["video", "iframe"]);

/** @hime5 plover.vitals-checks.aspect-ratio */
const ASPECT_RATIO = "aspect-ratio";

const ancestorsOf = (element: DefaultTreeAdapterTypes.Element): readonly string[] => {
  const names: string[] = [];
  let parent: DefaultTreeAdapterTypes.ParentNode | null = element.parentNode;
  while (parent !== null && "tagName" in parent) {
    names.push(parent.tagName);
    parent = parent.parentNode;
  }
  return names;
};

const sized = (element: DefaultTreeAdapterTypes.Element): boolean =>
  (hasAttribute(element, "width") && hasAttribute(element, "height")) ||
  pipe(attributeOf("style")(element), Option.exists(Str.includes(ASPECT_RATIO)));

const unsizedFrame = (element: DefaultTreeAdapterTypes.Element): boolean =>
  FRAMED.has(element.tagName) && !sized(element);

const unsizedDrawing = (element: DefaultTreeAdapterTypes.Element): boolean =>
  element.tagName === "svg" &&
  !Arr.contains(ancestorsOf(element), "svg") &&
  !sized(element) &&
  !hasAttribute(element, "viewBox");

const leadImage = (
  elements: readonly DefaultTreeAdapterTypes.Element[],
): Option.Option<DefaultTreeAdapterTypes.Element> =>
  pipe(
    elements,
    Arr.findFirst(
      (element) => element.tagName === "img" && Arr.contains(ancestorsOf(element), "main"),
    ),
  );

const slowLead = (element: DefaultTreeAdapterTypes.Element): boolean =>
  Option.contains(attributeOf("loading")(element), "lazy") ||
  !Option.contains(attributeOf("fetchpriority")(element), "high");

/** @internal */
export const vitalsProblems = (
  page: string,
  elements: readonly DefaultTreeAdapterTypes.Element[],
): readonly string[] => [
  ...pipe(
    elements,
    Arr.filter((element) => unsizedFrame(element) || unsizedDrawing(element)),
    Arr.map(
      (element) =>
        `${page} has ${outerHtmlOf(element)} without its size, so the page shifts when it loads. Give it width and height, an aspect-ratio, or an svg a viewBox.`,
    ),
  ),
  ...pipe(
    leadImage(elements),
    Option.filter(slowLead),
    Option.map(
      (element) =>
        `${page} shows ${outerHtmlOf(element)} first in <main> without fetchpriority="high", which delays the largest paint. Give the first Image of the page priority: "high".`,
    ),
    Option.toArray,
  ),
];
