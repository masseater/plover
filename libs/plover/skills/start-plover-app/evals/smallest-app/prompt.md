An empty directory holds only a `package.json` with the app's name. Write the files of a plover app with one page, so that `vp build` builds it into a Worker and writes `src/generated/plover.ts`.

- The home page at `/` shows one heading.
- The 404 page at any other address shows its own heading.
- The app is private, so it needs no OGP image or sitemap.

## Starting files

A Vite+ project with `@r_masseater/plover`, `effect` and `vite-plus` installed and no source files yet.
