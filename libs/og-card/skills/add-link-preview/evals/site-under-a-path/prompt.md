A site is served at `https://example.com/notes` and its build already emits `og.png` under `notes/`. Write a module that exports `tags`, the `meta` tags that `transformIndexHtml` of Vite takes, so that:

- The `og:image` tag names `https://example.com/notes/og.png`.
- The image is declared as `image/png` of 1200 by 630 pixels.
- The alt text of the image is `Notes`.

## Starting files

A project with `@r_masseater/og-card` installed and no module yet.
