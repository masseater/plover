# Breaking changes

Newest first. Each entry names what changed, the old form, the new form and how to find the old form in an app.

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
