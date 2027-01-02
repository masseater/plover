---
type: llm
focus: trace
---

[The task check](github:masseater/plover/libs/og-card/src/preview-image/skill-tasks.test.ts), the describe block `skill task: add-link-preview`, reads `tags` and compares the `og:image` content, its type and its size, and the alt text.

To grade a solution, run `OG_CARD_ADD_LINK_PREVIEW_CANDIDATE=<module file> vp test run src/preview-image/skill-tasks.test.ts` in the package directory. Without the variable it grades only the solutions in [the fixture](github:masseater/plover/libs/og-card/src/preview-image/skill-tasks.test.fixture.ts). The reference solution, `ogImageTags({ siteUrl: "https://example.com/notes", alt: "Notes" })`, passes. The mistakes the skill warns about fail: a `siteUrl` that ends with a slash names `notes//og.png`, and a `siteUrl` without the path names the image of the root of the origin.
