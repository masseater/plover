# @r_masseater/dorvelin

Unstyled UI parts for [Effect UI](https://effect.website) apps that a person and an AI agent operate in the same way. They merge `effect/ui/kit` with the features of [Vercel's UI SDK](https://github.com/vercel-labs/ui), add behaviors for parts of your own, and come with a bridge through which an agent reads and operates the live page.

```sh
vp add @r_masseater/dorvelin
```

`effect` is the only peer dependency. You need no theme, build plugin or framework. No code of the UI SDK is copied.

## Core Concepts

- **Part**: a control without a look of its own, such as `Select` or `Tree`. Your component keeps its state and draws its elements.
- **Request**: the event with which a part asks for a change. Your component accepts it by storing the new state, or refuses it by keeping the old one.
- **Behavior**: one gesture or keyboard pattern alone, such as moving or a lasso, for a part you build yourself.
- **Agent**: the reader and operator of the page that an AI works through. Its changes reach your component as the same requests.
- **Mark**: an attribute that hides an element from the agent, hides its value, or asks a person first.

## Use a part

The parts work like those of `effect/ui/kit`. Your component keeps the state, passes it in as props and decides what to do with the event that a part emits. A part returns no look of its own, so each element is yours to style.

Import as many parts as you like from the one entry. A production build keeps the parts your pages use, with the pieces of `effect/ui/kit` they are built from, and drops the others.

```ts
import { Select, valuesIn } from "@r_masseater/dorvelin";
import { Array as Arr, Effect, Layer, Schema, pipe } from "effect";
import { UiSchema } from "effect/ui";
import { BrowserHost, Html } from "effect/ui/html";
import { SelectEvents } from "effect/ui/kit";

const FRUITS = [
  { value: "apple", label: "Apple" },
  { value: "pear", label: "Pear" },
];

const Message = UiSchema.TaggedEnum({ Told: { event: SelectEvents } });

const Basket = Html.component({
  name: "Basket",
  model: Schema.Struct({ open: Schema.Boolean, fruits: Schema.Array(Schema.String) }),
  message: Message,
}).make({
  init: () => ({ open: false, fruits: [] }),
  update: {
    Told: ({ model }, { event }) =>
      SelectEvents.matchOrElse(
        event,
        {
          RequestedOpen: () => ({ ...model, open: true }),
          RequestedClose: () => ({ ...model, open: false }),
          Picked: ({ value }) => ({ ...model, fruits: valuesIn(value) }),
        },
        () => model,
      ),
  },
  view: (html, { open, fruits }) =>
    Select(html, {
      props: { items: FRUITS, value: fruits, open, multiple: true, selectAll: "All fruits" },
      onEmit: (event) => Message.Told({ event }),
      view: (parts) => {
        const options = pipe(
          parts.items,
          Arr.map(({ value, label }) => parts.item({ element: html.div.children(label), value })),
        );
        const popup = parts.popup(html.div.children(parts.list(html.div.children(...options))));
        return html.div.children(
          parts.label(html.div.children("Fruits")),
          parts.trigger(html.button.children("Choose")),
          parts.positioner(html.div.children(popup)),
        );
      },
    }),
});

Effect.runFork(Layer.launch(BrowserHost.mount(Basket, {}, document.body)));
```

## What it adds

| Kind                | Parts                                                                                            |
| ------------------- | ------------------------------------------------------------------------------------------------ |
| Choosing            | `Tree`, `Listbox`, `CommandPalette`, `SearchSelect`, `SegmentedControl`, `Rating`, `ColorPicker` |
| Writing             | `TokenInput`, `TriggerMenu`, `TextInput`, `PasswordInput`, `DateTimeField`, `ImageCropper`       |
| Layout and progress | `Resizable`, `Carousel`, `Stepper`, `Pagination`, `Timeline`, `Waterfall`                        |
| Dates               | `Calendar` for several days, `RangeCalendar`, `DateRangePicker`                                  |
| Talking to the user | confirm dialogs from anywhere, toasts that follow a promise, `Button` with a pending state       |

The kit parts keep their names, props and events, so import `SelectEvents`, `DialogEvents` and the others from `effect/ui/kit`. The events and schemas that this package adds come from functions, such as `treeEvents()` and `cropSchema()`. The kit parts take more: `selectAll` and `max` on `Select` and `Combobox`, `create` and `busy` on `Combobox`, `sheet` for small screens, `pending` on `Dialog` and on menu items, `shortcut` on `Menu` and `Tooltip`, `stickToEnd` on `ScrollArea` and so on. `LoadMore` adds more options at the end of any list. What the kit already does without a change, such as `Avatar`, `Field`, `Fieldset`, `Separator` and `Menubar`, stays in `effect/ui/kit`.

## Entries

| Entry                             | What it holds                                                                                                                                                           |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@r_masseater/dorvelin`           | the parts                                                                                                                                                               |
| `@r_masseater/dorvelin/behaviors` | move, resize, pan and zoom, lasso, cell ranges, line drawing, spans, tree dragging, swipe actions, hold, repeat, grid and spatial focus and more, for parts of your own |
| `@r_masseater/dorvelin/motion`    | spring and inertia math                                                                                                                                                 |
| `@r_masseater/dorvelin/color`     | color conversion, gamut mapping, contrast and parsing                                                                                                                   |
| `@r_masseater/dorvelin/agent`     | the bridge for AI agents                                                                                                                                                |

## Let an agent operate the page

`makeAgent` lists the parts on the screen, searches their options and operates them. An agent's change goes to your component as the same event that a click causes, so your code may refuse it, and the agent is told so.

```ts
import { agentMarks, makeAgent, registerWebMcp } from "@r_masseater/dorvelin/agent";
import { Effect } from "effect";

const agent = makeAgent({
  allow: ({ part }) => Effect.succeed(part.kind !== "file-drop"),
  confirm: ({ part }) => Effect.sync(() => globalThis.confirm(`Let the agent use ${part.name}?`)),
});

const chosen = agent.act({
  steps: [
    { part: "Settings > Wi-Fi", value: true, expect: true },
    { part: "Fruits", value: ["Pear"] },
  ],
});

const offered = registerWebMcp(agent);

const marks = agentMarks({ confirm: "This deletes the project" });
```

- `Settings > Wi-Fi` names a part inside another one. Closed tabs, menus and dialogs on the way are opened.
- `agentMarks` returns attributes for an element: `hidden` keeps everything inside from the agent, `secret` hides the values, and `confirm` asks a person first. Password, card and one-time code fields are secret without a mark.
- `agent.changes` streams each change with who made it, a person or the agent.
- `registerWebMcp` offers the same three tools to agents in the browser over [WebMCP](https://github.com/webmachinelearning/webmcp).

Nothing runs until your app calls `makeAgent`, so a page without an agent exposes nothing. `describePart` gives a part you wrote yourself the same reach.

## Agent skills

The package ships the agent skills `use-dorvelin-parts` and `let-agent-operate-screen`. Add `permissions: { "@r_masseater/dorvelin": { skills: true } }` to `pnpm-workspace.yaml` and `vp install` links them into the skill directories of your agents.

## License

[MIT](LICENSE)
