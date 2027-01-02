import { Result, Array as Arr, Option, Record as Rec, String as Str, pipe } from "effect";

/** @hime5 workers-otel.headers-file.max-header-rules */
const MAX_RULES = 100;

/** @hime5 workers-otel.headers-file.max-header-line-length */
const MAX_LINE_LENGTH = 2000;

/** @hime5 workers-otel.headers-file.preview-length */
const PREVIEW_LENGTH = 60;

export const headerLines = (headers: Readonly<Record<string, string>>): readonly string[] =>
  pipe(
    Rec.toEntries(headers),
    Arr.map(([name, value]) => `  ${name}: ${value}`),
  );

/** @internal */
export const detachLines = (headers: Readonly<Record<string, string>>): readonly string[] =>
  pipe(
    Rec.keys(headers),
    Arr.map((name) => `  ! ${name}`),
  );

const refusalOf = (
  rules: readonly (readonly string[])[],
  lines: readonly string[],
): Option.Option<string> =>
  pipe(
    `_headers は ${MAX_RULES} 個までのルールしか持てない: ${rules.length}`,
    Option.liftPredicate(() => rules.length > MAX_RULES),
    Option.orElse(() =>
      pipe(
        Arr.findFirst(lines, (line) => line.length > MAX_LINE_LENGTH),
        Option.map(Str.takeLeft(PREVIEW_LENGTH)),
        Option.map(
          (preview) =>
            `_headers は 1 行 ${MAX_LINE_LENGTH} 文字までしか持てない（超えた行は Cloudflare に捨てられ、ヘッダーが付かない）: ${preview}…`,
        ),
      ),
    ),
  );

export const renderHeadersFile = (rules: readonly (readonly string[])[]): string => {
  const lines = Arr.flatten(rules);
  const text = pipe(lines, Arr.append(""), Arr.join("\n"));
  return pipe(
    Result.fromOption(refusalOf(rules, lines), () => text),
    Result.flip,
    Result.getOrThrowWith((reason) => new RangeError(reason)),
  );
};
