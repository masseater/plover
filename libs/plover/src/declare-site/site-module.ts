import type { SiteConfig } from "@r_masseater/plover-model/app-definition";
import { Array as Arr, Effect, Record as Rec, Schema, pipe } from "effect";

/** @internal */
export const jsonOf = Schema.encodeEffect(Schema.fromJsonString(Schema.Unknown));

/** @hime5 plover.declare-site.text */
type Text = Effect.Effect<string, Schema.SchemaError>;

/** @internal */
export const siteModule = (site: SiteConfig): Text =>
  jsonOf(site).pipe(Effect.map((values) => `export const siteConfig = ${values};\n`));

const unionOf = (names: readonly string[]): Text =>
  Arr.match(names, {
    onEmpty: () => Effect.succeed("never"),
    onNonEmpty: (found) =>
      Effect.forEach(found, (name) => jsonOf(name), { concurrency: 1 }).pipe(
        Effect.map(Arr.join(" | ")),
      ),
  });

/** @internal */
export const siteTypes = ({ name, theme, visibility }: SiteConfig): Text =>
  Effect.all(
    {
      site: jsonOf(name),
      tones: unionOf(Rec.keys(theme.tones)),
      series: unionOf(Rec.keys(theme.series)),
      shown: jsonOf(visibility),
    },
    { concurrency: 1 },
  ).pipe(
    Effect.map(({ site, tones, series, shown }) =>
      pipe(
        [
          'import type { defineTheme } from "@r_masseater/plover/theme";',
          "",
          'declare module "@r_masseater/plover/register" {',
          "  interface Register {",
          "    readonly config: {",
          `      readonly name: ${site};`,
          `      readonly theme: ReturnType<typeof defineTheme<"light", ${tones}, ${series}>>;`,
          `      readonly visibility: ${shown};`,
          "    };",
          "  }",
          "}",
          "",
        ],
        Arr.join("\n"),
      ),
    ),
  );
