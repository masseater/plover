import { Option } from "effect";
import { expect, test } from "vite-plus/test";

import { jsonOnly } from "./trusted-types.ts";

/** @hime5 plover.trusted-types.test.page-json-ld */
const PAGE_JSON_LD = '{"@context":"https://schema.org","@type":"WebPage"}';

test("the page policy lets a script hold JSON data, such as JSON-LD the head updates, and refuses code", () => {
  expect({
    data: jsonOnly(PAGE_JSON_LD),
    code: jsonOnly("alert(document.cookie)"),
    array: jsonOnly("[alert(1)]"),
  }).toStrictEqual({ data: Option.some(PAGE_JSON_LD), code: Option.none(), array: Option.none() });
});
