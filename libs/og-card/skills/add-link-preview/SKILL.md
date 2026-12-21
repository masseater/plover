---
name: add-link-preview
description: >
  Use when a site built with Vite+ needs the image that chat apps and social networks show for its
  link, drawn at build time with @r_masseater/og-card. Covers the siteOgImage plugin that emits
  og.png, the ogImageTags that point the page at it, the optional peers, and the rule that the
  site URL has no trailing slash and includes the path the site is served from.
---

# add-link-preview

This skill exists to let an AI give a static site a link preview image that is drawn from the site's own name and description at build time, with the page tags that point at it, so that nobody draws or uploads an image by hand.

## Setup

```sh
vp add -D @r_masseater/og-card satori @resvg/resvg-js react
```

`satori`, `@resvg/resvg-js` and `react` are optional peers that only the `/vite` and `/render` entries load. A page that imports only `/head` needs none of them.

## Core patterns

### Draw the card in the build

Add `siteOgImage` to the `plugins` of the `vite.config.ts` of the site. It emits `og.png` into the client build, in `directory` when the site is served from a path.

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
      directory: "notes",
    }),
  ],
});
```

### Point the page at the card

`ogImageTags` returns `meta` tags in the form that the `transformIndexHtml` hook of Vite takes. Give it the URL of the site, with its path, and the alt text of the image.

```ts
import { ogImageTags } from "@r_masseater/og-card/head";

export const tags = ogImageTags({ siteUrl: "https://masseater.dev/notes", alt: "notes" });
```

The tags name `https://masseater.dev/notes/og.png`, the file that the plugin emits, at the size 1200 by 630.

## Common mistakes

### HIGH: Ending siteUrl with a slash

`siteUrl` is joined with `/og.png`, so `https://masseater.dev/notes/` names `https://masseater.dev/notes//og.png`, which the site does not serve, and the preview stays empty.

### HIGH: Leaving the path of the site out of siteUrl

A site served at `https://masseater.dev/notes` that gives `https://masseater.dev` names `https://masseater.dev/og.png`, the image of another site, while the plugin emitted the card under `notes/`. Give `siteUrl` the same path as `directory`.

### MEDIUM: Importing the render entries without the peers

`/vite` and `/render` load `satori`, `@resvg/resvg-js` and `react`. Without them the build fails at the first import, so install the three together with the package.
