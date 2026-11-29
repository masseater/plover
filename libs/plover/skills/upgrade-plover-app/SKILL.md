---
name: upgrade-plover-app
description: >
  Use when plover changes in a way that breaks an app, when an app fails to build after a plover
  update, or when every app that uses plover must move to a new version together: the list of
  breaking changes with the edit each one needs, and how to add an entry in the same change that
  breaks the API.
metadata:
  purpose: >
    Let an AI move any plover app to the current plover in one pass, and make the author of a
    breaking change leave the migration beside it.
  type: lifecycle
  library: "@masseater.dev/plover"
  library_version: "0.0.0"
requires:
  - discover-plover
sources:
  - "masseater/masseater.dev:libs/plover/src/app/**"
---

# upgrade-plover-app

The owner is the only user and maintainer of plover, and every app that uses it is the owner's. plover therefore breaks its API whenever that is the better design, with no alias, no deprecation period and no compatibility layer. Every app moves to the new version together, in the same change when it can.

## Move an app

Read [the list of changes](references/changes.md) from the newest entry back to the version the app was written against. Each entry names what changed, shows the old and the new form, and says how to find the old form in an app.

The build is the check. A changed name or shape of a public entry fails the build or the type check, and a removed plugin option fails at the plugin. After the edits, run the build and the type check, then the app's own end-to-end test. A green build alone proves nothing about the Worker, so run the test too.

## Find every app that uses plover

Search the workspaces for the dependency on `@masseater.dev/plover`. Move all of them in the change that breaks the API, or open one change for each app and stack them, so main never holds an app that cannot build.

## Record a breaking change

The author of a breaking change adds an entry to the list in the same change, at the top. An entry has four parts: what changed, the old form, the new form and a way to find the old form with a search. Keep each part to a few lines, and write the new form so that an AI can apply it without reading plover's source.

Do not add a shim that keeps the old form working. A shim is a second source of truth, and every app is the owner's, so the shim has no one to serve.

## Common mistakes

### HIGH: Leaving an old name working

Delete it. The apps move now, and an alias hides the apps that were missed.

### HIGH: Breaking the API without an entry

The next AI that opens an app finds a build error with no explanation. Write the entry in the same change.
