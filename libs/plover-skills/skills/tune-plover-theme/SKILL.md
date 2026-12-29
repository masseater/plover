---
name: tune-plover-theme
description: >
  Use when the owner of a plover app wants to decide its look by moving controls on a screen instead of
  editing theme.ts by hand: building the theme tuner from the app with buildThemeTuner, handing it over
  as an Artifact, and writing the values they decided back into theme.ts.
---

# tune-plover-theme

This skill exists to let the owner of a plover app pick its colors, corner radius, density, heading weight and fonts while watching the app repaint, and to let an AI write what they picked into `src/theme.ts` without guessing.

`buildThemeTuner` from `@r_masseater/plover/harness` builds the app, serves it in Miniflare, takes its pages without their scripts, and writes a tuner to `dist/theme-tuner/`. The tuner starts from the app's current theme. It shows the parts of the design system, the app's own pages and a list of the tone colors, in light, dark or both side by side, and repaints them as the owner moves a control.

## Build the tuner

Run it in the app's directory:

```sh
node --input-type=module -e 'import { buildThemeTuner } from "@r_masseater/plover/harness"; console.log(await buildThemeTuner(process.cwd()));'
```

It prints the path of `dist/theme-tuner/index.html`. To look at it before handing it over, serve that folder over HTTP: the previews are iframes of its other files, so opening the file directly does not work.

## Hand it over as an Artifact

Publish every file under `dist/theme-tuner/` with the Artifact tools, keeping each file's path below that folder, and leave out `app/_headers`. Then declare the capabilities `{ "db": {}, "comments": {} }`. With them, the decide button saves the pick to the collection `picks` and sends it to Claude as a comment. Without them, the tuner shows the pick as JSON for the owner to paste into the chat.

Rebuild and publish again after a change to the app's pages or `src/theme.ts`, because the tuner holds a copy of both.

## Read the pick

The pick arrives as a comment, as a document in `picks` (read it with `db_list` on the collection `picks`) or as pasted JSON. Its fields:

| Field               | Meaning                                                                                                                                                                                                                                   |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `primaryHue`        | The `primaryHue` of `palettesFromSeed`                                                                                                                                                                                                    |
| `neutralHue`        | The `neutralHue` of `palettesFromSeed`; leave it out when it equals `primaryHue`                                                                                                                                                          |
| `radius`            | `radius` of `defineTheme`                                                                                                                                                                                                                 |
| `density`           | `density` of `defineTheme`                                                                                                                                                                                                                |
| `headingWeight`     | `headingWeight` of `defineTheme`                                                                                                                                                                                                          |
| `fonts`             | `body` and `display` of `fonts`; `system` means the system font stack                                                                                                                                                                     |
| `colorsBesidesSeed` | Every color that differs from the palettes the seed makes, whether the app had it before or the owner changed it: `mode`, `name`, the OKLCH `color` and, for a tone, its `side`. A `color` of `null` means that the tone has no such side |

## Write it into theme.ts

Keep the seed and lay those colors over the palettes it makes, so that a later change of hue still moves every other color:

```ts no-check
import { defineTheme, palettesFromSeed } from "@r_masseater/plover/theme";

const seeded = palettesFromSeed({ primaryHue: 160, neutralHue: 250 });

export const theme = defineTheme({
  colorScheme: "light dark",
  light: {
    ...seeded.light,
    primary: { ...seeded.light.primary, surface: { lightness: 0.42, chroma: 0.14, hue: 160 } },
  },
  dark: seeded.dark,
  radius: "lg",
  density: "compact",
  headingWeight: "bold",
  fonts: { body: "noto-sans-jp", display: "noto-sans-jp" },
});
```

With an empty `colorsBesidesSeed`, spread `...palettesFromSeed({ ... })` as before. Then run the app's build, whose contrast check rejects colors that the tuner let through.
