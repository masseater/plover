# Breaking changes

Newest first. Each entry names what changed, the old form, the new form and how to find the old form in an app.

## The generated file moved to `src/app/generated/plover.ts`

The build writes the generated module to `src/app/generated/plover.ts` instead of `src/app/plover.gen.ts`. It imports the app's files through `#/` and is formatted with oxfmt, so lint and formatting skip it through the `generated` folder.

Old form: `src/app/plover.gen.ts`, imported as `./plover.gen.ts`.

New form: `src/app/generated/plover.ts`, imported as `#/app/generated/plover.ts`.

Delete the old file, run `vp build` once to write the new one, and update every import of the old path. Tool settings that name the old path, such as a fallow `alwaysUsed` entry, change with it.

Find it: search for `plover.gen`.

## `pageHead` takes the title as an `Option`

`pageHead` and `pageTitleOf` of `@masseater.dev/effect-ui` take `title: Option.Option<string>`. `Option.none()` shows only the site name.

Old form:

```ts no-check
pageHead({ site, title: "Songs", description, path, type: "website", extra: [] });
```

New form:

```ts no-check
pageHead({ site, title: Option.some("Songs"), description, path, type: "website", extra: [] });
```

Find it: search for `pageHead(` and `pageTitleOf(`.

## `serve` became `server`

The Worker entry takes `pages` and `layer`, and `pages` is optional. The old `serve` function is gone.

Old form:

```ts no-check
export const worker = serve({ app: TodosPage, routes: TodoRoute, layer: TodoStore.layer });
```

New form:

```ts no-check
export const worker = server({
  pages: { root: TodosPage, routes: TodoRoute },
  layer: TodoStore.layer,
});
```

An app without pages leaves `pages` out, and then needs neither `index.html` nor `entry.client.ts`.

Find it: search for `serve(` imported from `@masseater.dev/plover/worker`.
