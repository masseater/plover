import { attributeOf } from "@r_masseater/quinvaro";
import { Array as Arr, Option, String as Str, pipe } from "effect";
import { defaultTreeAdapter, html as namespaces, parse, serialize } from "parse5";
import type { DefaultTreeAdapterTypes } from "parse5";

/**
 * @hime5 plover.tune-theme.app-folder
 * @internal
 */
export const APP_FOLDER = "app";

/**
 * @hime5 plover.tune-theme.app-sheet
 * @internal
 */
export const APP_SHEET = `${APP_FOLDER}/app.css`;

/** @hime5 plover.tune-theme.dropped-links */
const DROPPED_LINKS: ReadonlySet<string> = new Set([
  "stylesheet",
  "modulepreload",
  "preload",
  "prefetch",
  "manifest",
]);

/** @hime5 plover.tune-theme.linked-attributes */
const LINKED_ATTRIBUTES: ReadonlySet<string> = new Set(["src", "href", "poster"]);

/** @hime5 plover.tune-theme.policy */
const POLICY = "content-security-policy";

/** @hime5 plover.tune-theme.snapshot.element */
type Element = DefaultTreeAdapterTypes.Element;
/** @hime5 plover.tune-theme.snapshot.node */
type Node = DefaultTreeAdapterTypes.Node;

const elementsIn = (root: Node): readonly Element[] => {
  const found: Element[] = [];
  const visit = (node: Node): void => {
    if (defaultTreeAdapter.isElementNode(node)) {
      found.push(node);
    }
    if ("childNodes" in node) {
      for (const child of node.childNodes) {
        visit(child);
      }
    }
  };
  visit(root);
  return found;
};

const relsOf = (element: Element): readonly string[] =>
  pipe(
    attributeOf("rel")(element),
    Option.map((rel) => pipe(rel, Str.toLowerCase, Str.split(" "))),
    Option.getOrElse((): readonly string[] => []),
  );

const isDropped = (element: Element): boolean => {
  if (element.tagName === "script") {
    return true;
  }
  if (element.tagName === "link") {
    return pipe(
      relsOf(element),
      Arr.some((rel) => DROPPED_LINKS.has(rel)),
    );
  }
  if (element.tagName === "meta") {
    return pipe(
      attributeOf("http-equiv")(element),
      Option.exists((value) => Str.toLowerCase(value) === POLICY),
    );
  }
  return false;
};

const relinked =
  (base: string) =>
  (element: Element): void => {
    for (const attribute of element.attrs) {
      const absolute =
        LINKED_ATTRIBUTES.has(attribute.name) &&
        element.tagName !== "a" &&
        pipe(attribute.value, Str.startsWith(base));
      if (absolute) {
        attribute.value = `${APP_FOLDER}/${pipe(attribute.value, Str.slice(base.length))}`;
      }
    }
  };

const sheetLink = (): Element =>
  defaultTreeAdapter.createElement("link", namespaces.NS.HTML, [
    { name: "rel", value: "stylesheet" },
    { name: "href", value: APP_SHEET },
  ]);

/** @internal */
export const stillPage = (html: string, base: string): string => {
  const document = parse(html);
  const elements = elementsIn(document);
  for (const element of elements) {
    if (isDropped(element)) {
      defaultTreeAdapter.detachNode(element);
    }
  }
  const relink = relinked(base);
  for (const element of elements) {
    relink(element);
  }
  pipe(
    elements,
    Arr.findFirst((element) => element.tagName === "head"),
    Option.map((head) => {
      defaultTreeAdapter.appendChild(head, sheetLink());
      return head;
    }),
  );
  return serialize(document);
};
