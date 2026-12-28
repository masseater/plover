# @r_masseater/og-card

Draws the link preview image of a site at build time. A [Vite+](https://viteplus.dev/) plugin renders a 1200 by 630 card with [satori](https://github.com/vercel/satori) and [resvg](https://github.com/thx/resvg-js) into `og.png`, and a helper builds the matching [Open Graph](https://ogp.me/) and Twitter tags.

```sh
vp add -D @r_masseater/og-card satori @resvg/resvg-js
```

`satori` and `@resvg/resvg-js` are optional peers that only the `/vite` and `/render` entries load, so a page that imports just `/head` does not need them. You need Node.js 26.13.1 or newer.

## Core Concepts

- **Card**: the 1200 by 630 preview image, drawn at build time.
- **Head tags**: the Open Graph and Twitter `meta` tags that point at the card.

## Draw the card

Add the plugin to the Vite config of the site. It emits `og.png` into the client build, in `directory` when you give one.

```ts
import { siteOgImage } from "@r_masseater/og-card/vite";
import { defineConfig } from "vite-plus";

export default defineConfig({
  plugins: [
    siteOgImage({
      name: "notes",
      description: "Short notes on things I build",
      host: "masseater.dev/notes",
      paper: "#faf6ee",
      ink: "#1c1a17",
      subtle: "#7a746a",
      face: "serif",
      ornament: "rule",
    }),
  ],
});
```

`face` is `sans` or `serif`, which choose the bundled Noto Sans JP or Noto Serif JP, and `ornament` is `rule`, `frame` or `bars`.

## Point the page at the card

`ogImageTags` returns the `meta` tags that name the image, its size and its alt text, in the form Vite's `transformIndexHtml` takes. `ogImageMeta` returns the same attributes without the wrapper.

```ts
import { ogImageTags } from "@r_masseater/og-card/head";

const tags = ogImageTags({ siteUrl: "https://masseater.dev/notes", alt: "notes" });
```

## Render your own element

`@r_masseater/og-card/render` exposes `renderPng`, `loadFonts` and the font files for a card of your own design. Build the card with `block` for a `div` and `picture` for an `img`, which give satori the plain element objects it reads, so the card needs no React.

```ts
import { block, loadFonts, picture, renderPng, sansFontFiles } from "@r_masseater/og-card/render";

const element = block(
  { display: "flex", width: "100%", height: "100%", backgroundColor: "#ffffff" },
  picture({ src: avatar, width: 64, height: 64, style: { borderRadius: 64 } }),
  block({ display: "flex", fontSize: 64 }, "Title"),
);
```

## Agent skills

The package ships the agent skill `add-link-preview`. Add `permissions: { "@r_masseater/og-card": { skills: true } }` to `pnpm-workspace.yaml` and `vp install` links it into the skill directories of your agents.

## License

[MIT](LICENSE)
