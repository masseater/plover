import { backgroundsOf } from "@r_masseater/plover-theme/define-theme";
import type { Theme } from "@r_masseater/plover-theme/define-theme";
import { Array as Arr, Record as Rec, String as Str, pipe } from "effect";

/** @hime5 plover.theme-color.head-end */
const HEAD_END = "</head>";

const always = ([, color]: readonly [string, string]): string =>
  `<meta name="theme-color" content="${color}" />`;

const inMode = ([mode, color]: readonly [string, string]): string =>
  `<meta name="theme-color" media="(prefers-color-scheme: ${mode})" content="${color}" />`;

/** @internal */
export const withThemeColor = (theme: Theme, template: string): string => {
  const colors = Rec.toEntries(backgroundsOf(theme));
  const tags = Arr.match(colors, {
    onEmpty: () => "",
    onNonEmpty: ([first, ...rest]) => {
      if (Arr.isReadonlyArrayEmpty(rest)) {
        return always(first);
      }
      return pipe(colors, Arr.map(inMode), Arr.join(""));
    },
  });
  return pipe(template, Str.replace(HEAD_END, `${tags}${HEAD_END}`));
};
