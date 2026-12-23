---
name: let-agent-operate-screen
description: >
  Use when an AI agent must read and operate the live page of an app whose controls come from
  @r_masseater/dorvelin or Plover, through a chat panel of the app or WebMCP, or when controls must
  be kept from it. Covers makeAgent with allow and confirm, agentTools for a model's tool calls,
  registerWebMcp, the agentMarks that hide, redact or ask a person first, and describePart for a
  control of the app's own.
---

# let-agent-operate-screen

This skill exists to let an AI connect an agent to the live page of an app, so that the agent works through the same events as a person, only where the app allows it, without reading secrets. An app built with Plover imports the same names and passes the effect of `registerWebMcp` to `pages()` as `agent`, which runs it once the page is live.

## Core patterns

### Make the agent and offer its tools

`agentTools` returns three tools with a JSON schema each: `screen_list`, `screen_search` and `screen_act`. Give them to a model, or register them with the browser through `registerWebMcp`.

```ts
import { agentTools, makeAgent, registerWebMcp } from "@r_masseater/dorvelin/agent";
import { Effect } from "effect";

export const agent = makeAgent({
  allow: ({ part, action }) => Effect.succeed(!(part.name === "Invoices" && action === "set")),
  confirm: ({ confirm = "Go on?" }) => Effect.sync(() => globalThis.confirm(confirm)),
});

export const tools = agentTools(agent);

export const offered = registerWebMcp(agent);
```

`registerWebMcp` needs a `Scope` and takes the tools back when it closes.

### Mark what needs care

Put the marks on an element. They hold for everything inside it.

```ts
import { agentMarks } from "@r_masseater/dorvelin/agent";

export const danger = agentMarks({ confirm: "This deletes the project" });
export const apiKey = agentMarks({ secret: true });
export const staffOnly = agentMarks({ hidden: true });
```

Apply them with `html.div.attrs(danger)`.

### Read the outcome of each step

`act` stops at the first step that fails and reports each one. `done` means that the part took the value, `adjusted` that it took another one, such as the nearest step, `sent` that the action has no value to compare, `refused` that the app kept the old value, `denied` that `allow` said no, `needs-person` that nobody confirmed, `invalid` that the part cannot take the value, and `not-found` or `ambiguous` that the name fits none or several parts.

### Describe a control of your own

`describePart` wraps a component with the values it shows and the events that change them. A part from dorvelin needs no description.

## Common mistakes

### HIGH: Counting on allow alone for a secret

`allow` stops operations, not reading. A value that the agent must not see needs `agentMarks({ secret: true })` or `hidden`. Only password, card and one-time code fields are secret by themselves.

### HIGH: Leaving out confirm

Without `confirm` in `makeAgent`, a control marked with `agentMarks({ confirm })` cannot be operated by the agent at all. Pass a function that asks the person.

### MEDIUM: Treating the page check as access control

The agent acts as the signed-in person in the browser. Check permissions on the server as you do for a click.
