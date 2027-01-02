import { Array as Arr, Option, Predicate, pipe } from "effect";

/**
 * @hime5 dorvelin.describe-part.option
 * @stability experimental
 */
export interface AgentOption {
  readonly value: string;
  readonly label?: string | undefined;
  readonly disabled?: boolean | undefined;
  readonly group?: string | undefined;
}

/**
 * @hime5 dorvelin.describe-part.face
 * @stability experimental
 */
export interface AgentFace {
  readonly value?: unknown;
  readonly text?: string | undefined;
  readonly options?: readonly AgentOption[] | undefined;
  readonly open?: boolean | undefined;
  readonly disabled?: boolean | undefined;
  readonly readOnly?: boolean | undefined;
  readonly required?: boolean | undefined;
  readonly busy?: boolean | undefined;
  readonly mixed?: boolean | undefined;
  readonly secret?: boolean | undefined;
  readonly min?: number | string | undefined;
  readonly max?: number | string | undefined;
  readonly step?: number | undefined;
  readonly more?: boolean | undefined;
}

/**
 * @hime5 dorvelin.describe-part.action
 * @stability experimental
 */
export interface AgentAction {
  readonly name: string;
  readonly about: string;
  readonly takes: Readonly<Record<string, unknown>> | undefined;
  readonly sets: boolean;
  readonly writes: boolean;
}

/**
 * @hime5 dorvelin.describe-part.door
 * @stability experimental
 */
export interface AgentDoor {
  readonly label: string;
  readonly open: AgentAsk;
  readonly close: AgentAsk;
}

/**
 * @hime5 dorvelin.describe-part.ask
 * @stability experimental
 */
export interface AgentAsk {
  readonly action: string;
  readonly value?: unknown;
}

/**
 * @hime5 dorvelin.describe-part.description
 * @internal
 */
export interface Description {
  readonly kind: string;
  readonly owner: object;
  readonly face: AgentFace;
  readonly actions: readonly AgentAction[];
  readonly doors: readonly AgentDoor[];
}

/**
 * @hime5 dorvelin.describe-part.reply
 * @internal
 */
export type Reply =
  | { readonly tag: "described"; readonly description: Description }
  | { readonly tag: "sent"; readonly event: string }
  | { readonly tag: "unheard" }
  | { readonly tag: "invalid"; readonly reason: string };

/**
 * @hime5 dorvelin.describe-part.asked
 * @internal
 */
export interface Asked {
  readonly ask: Option.Option<AgentAsk>;
  readonly element: Element;
  readonly answer: (reply: Reply) => void;
}

/**
 * @hime5 dorvelin.describe-part.change
 * @stability experimental
 */
export interface AgentChange {
  readonly by: "agent" | "person";
  readonly kind: string;
  readonly event: string;
}

/**
 * @hime5 dorvelin.describe-part.exchange
 * @internal
 */
export interface Exchange {
  readonly kinds: Set<string>;
  readonly offered: (kind: string) => void;
  readonly listeners: Set<(change: AgentChange) => void>;
  readonly tell: (change: AgentChange) => void;
  readonly performed: <Value>(act: () => Value) => Value;
  asked: Option.Option<Asked>;
  performing: boolean;
}

/** @hime5 dorvelin.describe-part.exchange-key */
const EXCHANGE_KEY = Symbol.for("@r_masseater/dorvelin/exchange");

/** @hime5 dorvelin.describe-part.home */
const HOME: object = globalThis;

const isExchange: Predicate.Refinement<unknown, Exchange> = (value): value is Exchange =>
  Predicate.hasProperty(value, "performed");

/**
 * @hime5 dorvelin.describe-part.shared-exchange
 * @internal
 */
export const EXCHANGE: Exchange = pipe(
  Option.liftPredicate(HOME, Predicate.hasProperty(EXCHANGE_KEY)),
  Option.map((home) => home[EXCHANGE_KEY]),
  Option.filter(isExchange),
  Option.getOrElse((): Exchange => ({
    kinds: new Set<string>(),
    offered(kind): void {
      this.kinds.add(kind);
    },
    listeners: new Set<(change: AgentChange) => void>(),
    asked: Option.none(),
    performing: false,
    tell(change): void {
      for (const listener of this.listeners) {
        listener(change);
      }
    },
    performed<Value>(act: () => Value): Value {
      this.performing = true;
      try {
        return act();
      } finally {
        this.performing = false;
      }
    },
  })),
  (shared) => {
    Object.defineProperty(HOME, EXCHANGE_KEY, { value: shared, configurable: true });
    return shared;
  },
);

/** @internal */
export const markerOf = (kind: string): string => `data-agent-${kind}`;

/** @internal */
export const eventOf = (kind: string): string => `agent-${kind}`;

/**
 * @hime5 dorvelin.describe-part.option-attribute
 * @internal
 */
export const OPTION_ATTRIBUTE = "data-agent-option";

/**
 * @hime5 dorvelin.describe-part.item-attribute
 * @internal
 */
export const ITEM_ATTRIBUTE = "data-agent-item";

/** @internal */
export const itemsIn = (element: ParentNode, part: string): readonly Element[] =>
  Arr.fromIterable(element.querySelectorAll(`[${ITEM_ATTRIBUTE}="${part}"]`));

/** @internal */
export const itemNamed = (
  element: ParentNode,
  part: string,
  value: string,
): Option.Option<HTMLElement> =>
  pipe(
    itemsIn(element, part),
    Arr.filter((item) => item instanceof HTMLElement),
    Arr.findFirst((item) => item.getAttribute(OPTION_ATTRIBUTE) === value),
  );

/** @internal */
export const actor = (): AgentChange["by"] => {
  if (EXCHANGE.performing) {
    return "agent";
  }
  return "person";
};

/** @internal */
export const heardBy = (listener: (change: AgentChange) => void): (() => void) => {
  const { listeners } = EXCHANGE;
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
