import { Array as Arr, Number as Num, Option, String as Str, pipe } from "effect";

/**
 * @hime5 plover.platform-limits.mib
 * @internal
 */
export const MIB = 1_048_576;

/** @hime5 plover.platform-limits.asset-files */
const ASSET_FILES = 100_000;

/** @hime5 plover.platform-limits.asset-mib */
const ASSET_MIB = 25;

/** @hime5 plover.platform-limits.worker-mib */
const WORKER_MIB = 64;

/** @hime5 plover.platform-limits.header-rules */
const HEADER_RULES = 100;

/** @hime5 plover.platform-limits.line-characters */
const LINE_CHARACTERS = 2000;

/** @hime5 plover.platform-limits.detach */
const DETACH = "! ";

/** @hime5 plover.platform-limits.next */
const NEXT = 1;

/** @hime5 plover.platform-limits.decimals */
const DECIMALS = 1;

/** @hime5 plover.platform-limits.comment */
const COMMENT = "#";

/** @hime5 plover.platform-limits.name-end */
const NAME_END = ":";

/** @hime5 plover.platform-limits.joined */
const JOINED = [
  "cache-control",
  "content-type",
  "content-security-policy",
  "strict-transport-security",
];

/** @hime5 plover.platform-limits.wildcard */
const WILDCARD = "*";

/** @hime5 plover.platform-limits.module-extensions */
const MODULE_EXTENSIONS = [".js", ".mjs", ".wasm"];

/** @hime5 plover.platform-limits.placeholder */
const PLACEHOLDER = /:[a-z]\w*/giu;

/** @hime5 plover.platform-limits.token */
const TOKEN = /(?<token>\*|:[a-z]\w*)/iu;

/** @hime5 plover.platform-limits.parameter */
const PARAMETER = /^:[a-z]\w*$/iu;

/**
 * @hime5 plover.platform-limits.asset
 * @internal
 */
export interface Asset {
  readonly path: string;
  readonly bytes: number;
}

/**
 * @hime5 plover.platform-limits.build-output
 * @internal
 */
export interface BuildOutput {
  readonly assets: readonly Asset[];
  readonly headers: string;
  readonly worker: readonly Asset[];
}

/** @hime5 plover.platform-limits.rule */
interface Rule {
  readonly pattern: string;
  readonly set: readonly string[];
  readonly detached: readonly string[];
}

/** @hime5 plover.platform-limits.line */
interface Line {
  readonly text: string;
  readonly number: number;
}

const isWorkerModule = (path: string): boolean =>
  pipe(
    MODULE_EXTENSIONS,
    Arr.some((extension) => Str.endsWith(extension)(path)),
  );

const mib = (bytes: number): string => `${(bytes / MIB).toFixed(DECIMALS)} MiB`;

const assetProblems = (assets: readonly Asset[]): readonly string[] => {
  const large = pipe(
    assets,
    Arr.filter((asset) => asset.bytes > ASSET_MIB * MIB),
    Arr.map(
      (asset) =>
        `${asset.path} is ${mib(asset.bytes)}, over the ${ASSET_MIB} MiB limit for one static asset. Put it in R2.`,
    ),
  );
  if (assets.length > ASSET_FILES) {
    return [
      `The build has ${assets.length} static assets, over the limit of ${ASSET_FILES}.`,
      ...large,
    ];
  }
  return large;
};

const workerBytesOf = (files: readonly Asset[]): number =>
  pipe(
    files,
    Arr.filter((file) => isWorkerModule(file.path)),
    Arr.map((file) => file.bytes),
    Num.sumAll,
  );

const workerProblems = (bytes: number): readonly string[] => {
  if (bytes > WORKER_MIB * MIB) {
    return [
      `The Worker is ${mib(bytes)}, over the ${WORKER_MIB} MiB limit. Move data to R2, KV or static assets.`,
    ];
  }
  return [];
};

const linesOf = (headers: string): readonly Line[] =>
  pipe(
    Str.split(headers, "\n"),
    Arr.map((text, index) => ({ text, number: index + NEXT })),
  );

const isContent = (line: Line): boolean => {
  const trimmed = Str.trim(line.text);
  return trimmed !== "" && !Str.startsWith(COMMENT)(trimmed);
};

const isIndented = (line: Line): boolean => Str.trimStart(line.text) !== line.text;

const nameOf = (text: string): string =>
  pipe(Str.split(text, NAME_END), Arr.headNonEmpty, Str.trim, Str.toLowerCase);

const withHeader = (rule: Rule, text: string): Rule => {
  if (Str.startsWith(DETACH)(text)) {
    return { ...rule, detached: [...rule.detached, nameOf(Str.slice(DETACH.length)(text))] };
  }
  return { ...rule, set: [...rule.set, nameOf(text)] };
};

const added = (rules: readonly Rule[], line: Line): readonly Rule[] => {
  const text = Str.trim(line.text);
  if (!isIndented(line)) {
    return [...rules, { pattern: text, set: [], detached: [] }];
  }
  return Option.match(Arr.last(rules), {
    onNone: () => rules,
    onSome: (rule) => [...Arr.dropRight(rules, NEXT), withHeader(rule, text)],
  });
};

const sourceOf = (part: string): string => {
  if (part === WILDCARD) {
    return ".*";
  }
  if (PARAMETER.test(part)) {
    return "[^/]+";
  }
  return RegExp.escape(part);
};

const regexOf = (pattern: string): RegExp => {
  const source = pipe(pattern, Str.split(TOKEN), Arr.map(sourceOf), Arr.join(""));
  return new RegExp(`^${source}$`, "u");
};

const sampleOf = (pattern: string): string =>
  pipe(pattern, Str.replaceAll(WILDCARD, "x"), Str.replaceAll(PLACEHOLDER, "x"));

const overlaps = (left: string, right: string): boolean =>
  regexOf(left).test(sampleOf(right)) || regexOf(right).test(sampleOf(left));

const joinedIn =
  (rules: readonly Rule[]) =>
  (rule: Rule, index: number): readonly string[] =>
    pipe(
      rule.set,
      Arr.filter((name) => Arr.contains(JOINED, name) && !Arr.contains(rule.detached, name)),
      Arr.filter((name) =>
        pipe(
          Arr.take(rules, index),
          Arr.some(
            (earlier) => Arr.contains(earlier.set, name) && overlaps(earlier.pattern, rule.pattern),
          ),
        ),
      ),
      Arr.map(
        (name) =>
          `_headers sets ${name} for ${rule.pattern} after an earlier rule that also matches it. Cloudflare joins the two values; add "! ${name}" before the new value.`,
      ),
    );

const headerProblems = (headers: string): readonly string[] => {
  const lines = pipe(linesOf(headers), Arr.filter(isContent));
  const rules = Arr.reduce(lines, Arr.empty<Rule>(), added);
  const long = pipe(
    lines,
    Arr.filter((line) => line.text.length > LINE_CHARACTERS),
    Arr.map((line) => `_headers line ${line.number} is over ${LINE_CHARACTERS} characters.`),
  );
  const many = Arr.filter(
    [`_headers has ${rules.length} rules, over the limit of ${HEADER_RULES}.`],
    () => rules.length > HEADER_RULES,
  );
  return [...many, ...long, ...pipe(rules, Arr.flatMap(joinedIn(rules)))];
};

/** @internal */
export const limitProblems = (output: BuildOutput): readonly string[] => [
  ...assetProblems(output.assets),
  ...workerProblems(workerBytesOf(output.worker)),
  ...headerProblems(output.headers),
];
