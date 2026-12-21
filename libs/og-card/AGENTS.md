# @r_masseater/og-card

This workspace draws the link preview image of the owner's sites at build time and is published to npm so that sites in other repositories can use it.

- `@r_masseater/cloudflare-site` takes it as an optional peer at the exact version its `peerDependencies` lists.
- The Noto fonts are read through `import.meta.resolve`, so they stay `dependencies`.
