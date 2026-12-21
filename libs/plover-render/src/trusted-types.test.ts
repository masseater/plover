import { Option } from "effect";
import { expect, test } from "vite-plus/test";

import { jsonOnly } from "./trusted-types.ts";

/** @hime5 plover.trusted-types.test.data */
const DATA = '{"@context":"https://schema.org","@type":"WebPage"}';

const allowed = (input: string): Option.Option<string> => Option.fromNullOr(jsonOnly(input));

test("the page policy lets a script hold JSON data, such as JSON-LD the head updates, and refuses code", () => {
  expect({
    data: allowed(DATA),
    code: allowed("alert(document.cookie)"),
    array: allowed("[alert(1)]"),
  }).toStrictEqual({ data: Option.some(DATA), code: Option.none(), array: Option.none() });
});
