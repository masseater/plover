# Point a site's page at its link preview image

A site is served at `https://example.com/notes` and its build already emits `og.png` under `notes/`. Write a module that exports `tags`, the `meta` tags that `transformIndexHtml` of Vite takes, so that:

- The `og:image` tag names `https://example.com/notes/og.png`.
- The image is declared as `image/png` of 1200 by 630 pixels.
- The alt text of the image is `Notes`.

## Starting files

A project with `@r_masseater/og-card` installed and no module yet.

## Check

[The task check](../../../src/skill-tasks.test.ts), the describe block `skill task: add-link-preview`, reads `tags` and compares the `og:image` content, its type and its size, and the alt text.

To grade a solution, run `OG_CARD_ADD_LINK_PREVIEW_CANDIDATE=<module file> vp test run src/skill-tasks.test.ts` in the package directory. Without the variable it grades only the solutions in [the fixture](../../../src/skill-tasks.test.fixture.ts). The reference solution, `ogImageTags({ siteUrl: "https://example.com/notes", alt: "Notes" })`, passes. The mistakes the skill warns about fail: a `siteUrl` that ends with a slash names `notes//og.png`, and a `siteUrl` without the path names the image of the root of the origin.
